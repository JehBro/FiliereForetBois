// Mettre une coupe en vente : la partager en lots, annoncer un volume, demander le chantier.
// Les propriétaires bots et le joueur passent par le même chemin.

import type { Centimes } from '../argent/argent';
import { versM3 } from '../foret/grandeurs';
import type { EtatDeLaForet } from '../foret/module-croissance';
import { nombreDeLots } from '../marche/lots-d-une-coupe';
import type { ContexteDePas } from '../ordonnanceur/ordonnanceur';
import { lireNombre, lireTable, valeurDeLaTable, type Parametres } from '../parametres';
import { volumeAnnonce } from '../recolte/estimation';
import { joursDeFile } from './chantiers';
import { boisDeLaCoupe, composer, composerLesChablis, gainDeQualite, partEgale, peutPasserEnSeance, volumeTotal, type Coupe } from './coupes';
import type { LotSurPied } from './marche-du-bois';
import type { Monde } from './monde';
import { tirage, uniformePour } from './ordres';

export interface VenteDeCoupe {
  unite: number;
  vendeur: string;
  coupe: Coupe;
  // Quand une partie des lots a déjà été vendue.
  partRestante: number;
  // Sans rien à scier, elle se vend de gré à gré malgré tout.
  enSeance: boolean;
  // D-0336 P1 : part des lots que le propriétaire fait couper lui-même, pour les vendre au bord de la route.
  partFaconnee?: number;
  // Prix en dessous duquel le joueur ne vend pas, pour toute la coupe.
  prixMinimum?: Centimes;
  sansAutorisation?: true;
  // Par le gestionnaire du joueur (U-0111).
  parLeGestionnaire?: true;
  // Rang de la scierie du joueur qui la reçoit, sans vente (U-0155).
  livreeA?: number;
}

export function creerMiseEnVente(monde: () => Monde, p: Parametres) {
  // Rend le nombre de lots mis en vente.
  return function mettreEnVente({ unite: rang, vendeur, coupe, partRestante, enSeance: voulueEnSeance, partFaconnee = 0, prixMinimum, sansAutorisation, parLeGestionnaire, livreeA }: VenteDeCoupe, contexte: ContexteDePas): number {
    const unite = contexte.lire<EtatDeLaForet>('croissance').unites[rang];
    const { terrain, desserte } = monde().unites[rang];
    const { repartDeZero } = coupe;
    // Une coupe finale emporte tout ce qui est encore debout ; une éclaircie, seulement sa part.
    const prelevement = repartDeZero ? coupe.prelevement : coupe.prelevement.map((v) => Math.round(v * partRestante));
    const volumeM3 = versM3(volumeTotal(boisDeLaCoupe({ ...coupe, prelevement }, unite, monde())));
    const nombre = nombreDeLots(volumeM3, lireNombre(p, 'volume_max_lot_m3'));
    const gain = coupe.eclaircie === undefined ? 0 : gainDeQualite(coupe.eclaircie.mode, p);
    const parLot = partEgale(prelevement, nombre);
    const composants = coupe.chablis ? composerLesChablis(unite, monde(), 1 / nombre, contexte.jourDeJeu + joursDeFile(contexte.lire, p)) : composer(parLot, unite, monde());
    if (composants.length === 0) return 0;
    const enSeance = voulueEnSeance && peutPasserEnSeance(composants);
    const erreur = valeurDeLaTable(lireTable(p, 'erreur_estimation'), 'defaut', 'erreur_estimation');
    const annonce = Math.max(1, volumeAnnonce(volumeTotal(composants), erreur, tirage(contexte)));
    const coutM3 = monde().recolte.coutAbattageDebardageM3(terrain, uniformePour(contexte, `chantier:${rang}`), desserte);
    const lot: Omit<LotSurPied, 'id' | 'creeLe' | 'enVenteDepuis' | 'seancesPassees'> = {
      unite: rang,
      vendeur,
      partDeLaCoupe: partRestante / nombre,
      prelevement: parLot,
      repartDeZero,
      ...(coupe.eclaircie === undefined || (vendeur !== monde().joueur && livreeA === undefined) ? {} : { eclaircie: coupe.eclaircie }),
      ...(gain === 0 ? {} : { gainDeQualite: (gain * partRestante) / nombre }),
      ...(coupe.chablis ? { chablis: true } : {}),
      composants,
      volumeAnnonce: annonce,
      exploitationM3: Math.round(coutM3 * 100), // constante : centimes dans un euro
      enSeance,
      enGreAGre: !enSeance && livreeA === undefined,
      ...(sansAutorisation === undefined ? {} : { sansAutorisation }),
      ...(parLeGestionnaire === undefined ? {} : { parLeGestionnaire }),
      ...(livreeA === undefined ? {} : { livreeA }),
      ...(prixMinimum === undefined ? {} : { prixMinimum: Math.ceil(prixMinimum / nombre) }),
    };
    for (let i = 0; i < nombre; i++) {
      const faconne = partFaconnee > 0 && uniformePour(contexte, `faconne:${rang}:${i}`) < partFaconnee;
      contexte.ordonner('marche', { type: 'creer_lot', lot: faconne ? { ...lot, enSeance: false, enGreAGre: false, faconne: true } : lot });
    }
    return nombre;
  };
}
