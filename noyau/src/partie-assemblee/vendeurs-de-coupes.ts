// Ce que pense le vendeur d'une coupe de gré à gré, face à un bot ou au joueur (I-0061 §2, §6).

import type { Centimes } from '../argent/argent';
import { a1AccepteLaSollicitation } from '../bots/coupes';
import { limiteBorneeParLePlancher, limiteProprietaire, urgenceBesoinDArgent, urgenceProprietaire, urgenceTresorerie } from '../bots/limites';
import { espoir, repondre, type Position, type Reponse } from '../bots/moule';
import { versM3 } from '../foret/grandeurs';
import type { ContexteDePas } from '../ordonnanceur/ordonnanceur';
import { lireNombre, type Parametres } from '../parametres';
import type { EtatDesBots } from './bots';
import { estimer, volumeTotal } from './coupes';
import { creerBoisMenace } from './bois-menace';
import { partAttendue, prixDemande, type EtatDuMarche, type LotSurPied } from './marche-du-bois';
import type { Monde } from './monde';
import { caractere, tresorerie } from './ordres';

export type VueDUnVendeur = Pick<ContexteDePas, 'lire' | 'graine' | 'jourDeJeu'>;

export function creerVendeursDeCoupes(monde: () => Monde, p: Parametres) {
  const nombre = (nom: string) => lireNombre(p, nom);
  const boisMenace = creerBoisMenace(monde, p);

  const estimationM3 = (lot: LotSurPied, indices: Record<string, Centimes>) => estimer(lot, indices, monde()) / versM3(volumeTotal(lot.composants));

  // D-0184 (B15) : un propriétaire dont la trésorerie passe sous le seuil d'alerte est
  // pressé de vendre ; des arbres au sol ou morts, qui se dégradent, le pressent au maximum.
  function urgence(lot: LotSurPied, { lire, jourDeJeu }: VueDUnVendeur): number {
    const seuil = monde().chargesMensuelles[lot.vendeur] * nombre('plancher_tresorerie_bot_mois');
    const besoins = [seuil > 0 ? urgenceTresorerie(tresorerie({ lire }, monde(), lot.vendeur), seuil) : 0];
    // D-0293 P6 : un besoin personnel, jusqu'à sa prochaine vente.
    const debut = lire<EtatDesBots>('bots').besoinsDArgent[lot.vendeur];
    if (debut !== undefined) besoins.push(urgenceBesoinDArgent(jourDeJeu, debut, prochaineVente(lot.vendeur, debut, lire)));
    const besoinArgent = Math.max(...besoins);
    return urgenceProprietaire({ besoinArgent, boisMenace: lot.chablis === true, degradation: 0 });
  }

  const prochaineVente = (vendeur: string, depuis: number, lire: VueDUnVendeur['lire']): number =>
    lire<EtatDuMarche>('marche').ventes.reduce((premiere, v) => (v.vendeur === vendeur && v.jour >= depuis ? Math.min(premiere, v.jour) : premiere), Infinity);

  // Le joueur a fixé son prix d'avance : il n'en bouge pas.
  function positionDuJoueur(lot: LotSurPied): Position {
    const prixM3 = Math.ceil(lot.prixMinimum! / versM3(lot.volumeAnnonce)) + 1;
    return { espoir: prixM3, limite: prixM3, urgence: 0, caractere: 1 };
  }

  // Ce que le vendeur affiche, au m³ : il baisse après chaque séance sans acheteur (D-0307 P2).
  function prixAfficheM3(lot: LotSurPied, { lire, jourDeJeu }: Pick<VueDUnVendeur, 'lire' | 'jourDeJeu'>): number {
    const { indices, lots } = lire<EtatDuMarche>('marche');
    return prixDemande(estimationM3(lot, indices), partAttendue(lot.vendeur, lots, jourDeJeu, p), lot.seancesPassees, p);
  }

  // Prix au m³ de bois annoncé.
  function position(lot: LotSurPied, vue: VueDUnVendeur): Position {
    const { lire, graine } = vue;
    if (lot.prixMinimum !== undefined) return positionDuJoueur(lot);
    const { indices, lots } = lire<EtatDuMarche>('marche');
    const estimation = estimationM3(lot, indices);
    const part = partAttendue(lot.vendeur, lots, vue.jourDeJeu, p);
    const presse = urgence(lot, vue);
    const demande = prixAfficheM3(lot, vue);
    const remiseMax = nombre('remise_max_proprietaire');
    const boisEnDanger = lot.chablis === true;
    const calculee = boisEnDanger ? Math.round(boisMenace.limite(lot, vue) / versM3(volumeTotal(lot.composants))) : limiteProprietaire(estimation * part, remiseMax, presse);
    return {
      espoir: espoir('vendeur', demande, demande, nombre('ecart_espoir')),
      limite: Math.min(demande, limiteBorneeParLePlancher(calculee, estimation, remiseMax, boisEnDanger)),
      urgence: presse,
      caractere: caractere(lot.vendeur, graine, p),
    };
  }

  // Un petit propriétaire qui ne gère pas sa forêt n'a pas de prix en tête : il cède ou non à
  // une bonne offre, sans marchander.
  const neMarchandePas = (lot: LotSurPied): boolean =>
    lot.prixMinimum === undefined && lot.revente === undefined && monde().unites[lot.unite].proprietaire.archetype === 'A1';

  function reponse(lot: LotSurPied, vendeur: Position, offreM3: number): Reponse {
    if (!neMarchandePas(lot)) return repondre('vendeur', vendeur, offreM3);
    return a1AccepteLaSollicitation(offreM3, vendeur.limite, nombre('prime_sollicitation_A1')) ? { action: 'accepte' } : { action: 'refuse' };
  }

  const besoinsSansVente = (besoins: Record<string, number>, lire: VueDUnVendeur['lire']): Record<string, number> =>
    Object.fromEntries(Object.entries(besoins).filter(([vendeur, debut]) => prochaineVente(vendeur, debut, lire) === Infinity));

  return { besoinsSansVente, estimationM3, prixAfficheM3, position, neMarchandePas, reponse };
}
