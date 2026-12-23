// Quand un propriétaire coupe, et comment il met son bois en vente.
//
// D-0184 (I-0061 §8) : A1 et A2 décident, puis l'unité est tirée au sort ; A3, A4 et les
// forêts publiques suivent un plan. D-0289 P5 : les taux du fichier donnent l'écart entre
// propriétaires ; le niveau est calé sur la récolte de référence du bassin.

import { volumeAuCableMisEnVente } from '../bots/chantiers-etf';
import { probabiliteMensuelleDeBase } from '../bots/coupes';
import { depuisM3, versM3, type Volume } from '../foret/grandeurs';
import type { EtatDeLaForet } from '../foret/module-croissance';
import { nombreDeLots } from '../marche/lots-d-une-coupe';
import type { ContexteDePas } from '../ordonnanceur/ordonnanceur';
import { lireNombre, lireTable, valeurDeLaTable, type Parametres } from '../parametres';
import { volumeAnnonce } from '../recolte/estimation';
import { composer, coupePossible, partEgale, volumeDeLaCoupePossible, volumeTotal } from './coupes';
import type { EtatDuMarche, LotSurPied } from './marche-du-bois';
import { capaciteAnnuelleM3, type Monde } from './monde';
import { tirage, uniformePour } from './ordres';
import type { Proprietaire } from './unites-du-monde';

const MOIS_PAR_AN = 12; // constante : calendrier

export function creerCoupesDesProprietaires(monde: () => Monde, p: Parametres) {
  // D-0301 P5 : ce qui est trop escarpé n'est jamais mis en vente ; D-0300 P3 : au câble,
  // rien ne se vend sans équipe.
  const equipesAuCable = () => monde().equipes.filter((e) => e.chaine === 'cable').length;
  const vendable = (rang: number) => {
    const { exploitable, terrain } = monde().unites[rang];
    return exploitable && (terrain !== 'cable' || equipesAuCable() > 0);
  };

  const decideLuiMeme = ({ archetype }: Proprietaire) => archetype === 'A1' || archetype === 'A2';

  // Chance de base, chaque mois, qu'il coupe : pour toute la forêt s'il décide lui-même,
  // pour chaque unité s'il suit un plan.
  function chanceDuMois(proprietaire: Proprietaire): number {
    const { archetype } = proprietaire;
    return decideLuiMeme(proprietaire)
      ? probabiliteMensuelleDeBase(valeurDeLaTable(lireTable(p, 'taux_5_ans'), archetype, 'taux_5_ans'))
      : probabiliteMensuelleDeBase(valeurDeLaTable(monde().valeurs.rythmeCoupeUnites, archetype, 'rythme_coupe_unites_5_ans'));
  }

  // Multiplicateur des chances de base, recalculé chaque année : l'offre attendue vaut
  // alors la récolte de référence et sa marge.
  function rythmeDeLAnnee(contexte: ContexteDePas): number {
    const { unites } = contexte.lire<EtatDeLaForet>('croissance');
    let offreAttendueM3 = 0;
    for (const proprietaire of monde().proprietaires) {
      const rangs = proprietaire.unites.filter(vendable);
      if (rangs.length === 0) continue;
      const chanceParUnite = chanceDuMois(proprietaire) / (decideLuiMeme(proprietaire) ? rangs.length : 1);
      for (const rang of rangs) {
        offreAttendueM3 += versM3(volumeDeLaCoupePossible(unites[rang], monde(), p)) * chanceParUnite * MOIS_PAR_AN;
      }
    }
    if (offreAttendueM3 === 0) return 1;
    return (monde().recolteDeReferenceM3 * (1 + lireNombre(p, 'marge_offre_coupes'))) / offreAttendueM3;
  }

  function unitesACouper(proprietaire: Proprietaire, rythme: number, contexte: ContexteDePas): number[] {
    const { id } = proprietaire;
    const unites = proprietaire.unites.filter(vendable);
    if (unites.length === 0) return [];
    const chance = chanceDuMois(proprietaire) * rythme;
    if (decideLuiMeme(proprietaire)) {
      if (uniformePour(contexte, `coupe:${id}`) >= chance) return [];
      return [unites[contexte.tirerEntierPourObjet(`unite:${id}`, 0, unites.length - 1)]];
    }
    return unites.filter((u) => uniformePour(contexte, `coupe:${id}:${u}`) < chance);
  }

  // partRestante : pour une coupe dont une partie des lots a déjà été vendue.
  function mettreEnVente(rang: number, partRestante: number, contexte: ContexteDePas): void {
    const unite = contexte.lire<EtatDeLaForet>('croissance').unites[rang];
    const { proprietaire, terrain, desserte } = monde().unites[rang];
    const coupe = coupePossible(unite, monde(), p);
    if (coupe === null) return;
    const { repartDeZero } = coupe;
    // Une coupe finale emporte tout ce qui est encore debout ; une éclaircie, seulement sa part.
    const prelevement = repartDeZero ? coupe.prelevement : coupe.prelevement.map((v) => Math.round(v * partRestante));
    const volumeM3 = versM3(volumeTotal(composer(prelevement, unite, monde())));
    const nombre = nombreDeLots(volumeM3, lireNombre(p, 'volume_max_lot_m3'));
    const parLot = partEgale(prelevement, nombre);
    const composants = composer(parLot, unite, monde());
    if (composants.length === 0) return;
    const erreur = valeurDeLaTable(lireTable(p, 'erreur_estimation'), 'defaut', 'erreur_estimation');
    const annonce = Math.max(1, volumeAnnonce(volumeTotal(composants), erreur, tirage(contexte)));
    const coutM3 = monde().recolte.coutAbattageDebardageM3(terrain, uniformePour(contexte, `chantier:${rang}`), desserte);
    const enSeance = uniformePour(contexte, `canal:${rang}`) < monde().ventes.partVendueEnSeance(proprietaire.archetype);
    const lot: Omit<LotSurPied, 'id' | 'enVenteDepuis' | 'seancesPassees'> = {
      unite: rang,
      vendeur: proprietaire.id,
      partDeLaCoupe: partRestante / nombre,
      prelevement: parLot,
      repartDeZero,
      composants,
      volumeAnnonce: annonce,
      exploitationM3: Math.round(coutM3 * 100), // constante : centimes dans un euro
      enSeance,
      enGreAGre: !enSeance,
    };
    for (let i = 0; i < nombre; i++) contexte.ordonner('marche', { type: 'creer_lot', lot });
  }

  // Chaque premier du mois : les lots retirés dont le délai est passé reviennent, puis
  // chacun décide de ses nouvelles coupes.
  // vendueAuCable : ce qui a été mis en vente au câble depuis le début de l'année ; rend le total.
  function deciderLesCoupes(rythme: number, vendueAuCable: Volume, contexte: ContexteDePas): Volume {
    let auCable = vendueAuCable;
    const { unites } = contexte.lire<EtatDeLaForet>('croissance');
    const resteDuCable = (): Volume => depuisM3(volumeAuCableMisEnVente(Infinity, capaciteAnnuelleM3('cable', p), equipesAuCable())) - auCable;
    const { lots, retires } = contexte.lire<EtatDuMarche>('marche');
    for (const { unite, partDeLaCoupe, retourLe } of retires) if (retourLe <= contexte.jourDeJeu) mettreEnVente(unite, partDeLaCoupe, contexte);
    const occupees = new Set([...lots, ...retires].map((l) => l.unite));
    for (const proprietaire of monde().proprietaires) {
      for (const rang of unitesACouper(proprietaire, rythme, contexte)) {
        if (occupees.has(rang)) continue;
        if (monde().unites[rang].terrain === 'cable') {
          const volume = volumeDeLaCoupePossible(unites[rang], monde(), p);
          if (volume > resteDuCable()) continue;
          auCable += volume;
        }
        mettreEnVente(rang, 1, contexte);
      }
    }
    return auCable;
  }

  return { rythmeDeLAnnee, deciderLesCoupes };
}
