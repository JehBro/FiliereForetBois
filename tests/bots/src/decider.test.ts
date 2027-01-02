/**
 * La fonction d'ensemble `decider` d'une scierie (D-0184, I-0061 §2 à §5, §11).
 *
 * Les règles sont déjà testées une à une ; ici on vérifie qu'elles sont bien
 * assemblées : mêmes entrées, mêmes commandes ; jamais au-delà de la limite ;
 * pas d'offre sur un lot qui dépasse à lui seul le disponible ou la place (D-0404) ; sous le plancher de trésorerie, plus d'achat.
 *
 * Comptes de la scierie de référence, au m³ (nombres ronds) :
 * - valeur d'usage V = 0,5 × 40 000 + 0,5 × 2 000 − 5 000 − 1 500 − 2 500 = 12 000 ;
 * - 300 m³ en stock pour 10 m³/jour, cible 60 jours : urgence u = 0,5 ;
 * - coût d'arrêt évité = 50 000 / 10 = 5 000 ;
 * - limite L = 12 000 − 2 000 × 0,5 + 5 000 × 0,5 = 13 500.
 */
import { describe, expect, it } from 'vitest';
import { Decider } from './branchement';
import type { CommandeDeJoueur, LotVuEnSeance, PropositionRecue, RegleDeScierie, Tirage, VueDeScierie } from './contrat';

const LIMITE_M3 = 13_500;

const REGLE: RegleDeScierie = { margeCibleM3: 2_000, joursStockCible: 60, ecartEspoir: 0.1 };

function tirageFixe(): Tirage {
  let n = 0;
  return { uniforme: () => ((n = (n * 7 + 3) % 10), n / 10) };
}

function lotEnSeance(lot: number, plancherObserveM3: number, autre: Partial<LotVuEnSeance> = {}): LotVuEnSeance {
  return {
    lot,
    volumeEstimeM3: 100,
    surPied: true,
    transportM3: 1_500,
    exploitationM3: 2_500,
    plancherObserveM3,
    concurrentsAttendus: 4,
    ...autre,
  };
}

function proposition(negociation: number, prixM3: number): PropositionRecue {
  return { negociation, lot: 50 + negociation, volumeEstimeM3: 100, surPied: true, transportM3: 1_500, exploitationM3: 2_500, prixM3 };
}

function vue(autre: Partial<VueDeScierie> = {}): VueDeScierie {
  return {
    acteur: 7,
    jour: 400,
    tresorerie: 10_000_000,
    plancherTresorerie: 1_000_000,
    engagementsReserves: 0,
    caractere: 1,
    couverture: { stockM3: 300, achetesNonLivresM3: 0, contratsAttendusM3: 0, consommationJourM3: 10 },
    sciage: { rendementSciage: 0.5, prixSciagesM3: 40_000, valeurConnexesM3: 2_000, coutSciageM3: 5_000 },
    fraisFixesJour: 50_000,
    indiceGrumesM3: 12_000,
    prixDeDepartM3: 12_000,
    lotsEnSeance: [],
    propositionsRecues: [],
    ...autre,
  };
}

const offres = (c: CommandeDeJoueur[]) => c.filter((x) => x.type === 'offre_sous_pli');
const reponses = (c: CommandeDeJoueur[]) => c.filter((x) => x.type === 'repondre_gre_a_gre');

describe('Decider d’une scierie : assemblage des règles (D-0184)', () => {
  it('mêmes vue, règle et tirage : mêmes commandes, dans le même ordre (D-0136)', () => {
    const v = vue({ lotsEnSeance: [lotEnSeance(1, 9_000), lotEnSeance(2, 11_000)], propositionsRecues: [proposition(1, 13_000)] });
    expect(Decider.scierie(v, REGLE, tirageFixe())).toEqual(Decider.scierie(v, REGLE, tirageFixe()));
  });

  it('en séance, offre sous pli P0 + (L − P0)(n − 1)/n : 9 000 + 4 500 × 3/4 = 12 375', () => {
    const c = Decider.scierie(vue({ lotsEnSeance: [lotEnSeance(1, 9_000)] }), REGLE, tirageFixe());
    expect(offres(c)).toEqual([{ type: 'offre_sous_pli', acteur: 7, lot: 1, prixM3: 12_375 }]);
  });

  it('plancher au-dessus de la limite : il offre quand même L × (n − 1)/n = 13 500 × 3/4 = 10 125 [D-0343 P1, D-0349 P1]', () => {
    const c = Decider.scierie(vue({ lotsEnSeance: [lotEnSeance(1, 14_000)] }), REGLE, tirageFixe());
    expect(offres(c)).toEqual([{ type: 'offre_sous_pli', acteur: 7, lot: 1, prixM3: 10_125 }]);
  });

  it('aucune offre ne dépasse la limite, quels que soient les lots vus', () => {
    const lots = [6_000, 8_000, 10_000, 12_000, 13_000, 13_500].map((p, i) => lotEnSeance(i + 1, p, { concurrentsAttendus: 1 + (i % 5) }));
    for (const o of offres(Decider.scierie(vue({ lotsEnSeance: lots }), REGLE, tirageFixe()))) {
      expect(o.type === 'offre_sous_pli' && o.prixM3).toBeLessThanOrEqual(LIMITE_M3);
    }
  });

  it('la limite suit les comptes du lot : un lot bord de route ne paie pas l’exploitation', () => {
    // Bord de route : V = 14 500, L = 16 000 ; 14 000 + 2 000 × 3/4 = 15 500.
    const c = Decider.scierie(vue({ lotsEnSeance: [lotEnSeance(1, 14_000, { surPied: false })] }), REGLE, tirageFixe());
    expect(offres(c)).toEqual([{ type: 'offre_sous_pli', acteur: 7, lot: 1, prixM3: 15_500 }]);
  });

  it('pas de réservation entre ses offres d’une séance : il offre sur chaque lot qui tient seul dans le disponible [D-0401 P1, D-0404 P1]', () => {
    // Lot 1 : 12 375 × 100 ; lot 2 : 12 875 × 100. Disponible 1 500 000 : chaque lot tient seul, pas les deux ensemble.
    const v = vue({ tresorerie: 2_500_000, plancherTresorerie: 1_000_000, lotsEnSeance: [lotEnSeance(2, 11_000), lotEnSeance(1, 9_000)] });
    expect(offres(Decider.scierie(v, REGLE, tirageFixe())).map((o) => o.type === 'offre_sous_pli' && o.lot).sort()).toEqual([1, 2]);
  });

  it('la priorité aux lots où l’offre atteint le prix demandé ne joue plus en séance [D-0404 P1, remplace D-0349 P2]', () => {
    const v = vue({
      tresorerie: 2_500_000,
      plancherTresorerie: 1_000_000,
      lotsEnSeance: [lotEnSeance(1, 9_000, { prixDemandeM3: 13_000 }), lotEnSeance(2, 11_000, { prixDemandeM3: 12_000 })],
    });
    expect(offres(Decider.scierie(v, REGLE, tirageFixe())).map((o) => o.type === 'offre_sous_pli' && o.lot).sort()).toEqual([1, 2]);
  });

  it('pas d’offre sur un lot qui dépasse à lui seul son argent disponible [D-0404 P1]', () => {
    // Disponible 1 200 000 < 12 375 × 100.
    const v = vue({ tresorerie: 2_200_000, plancherTresorerie: 1_000_000, lotsEnSeance: [lotEnSeance(1, 9_000)] });
    expect(offres(Decider.scierie(v, REGLE, tirageFixe()))).toEqual([]);
  });

  it('pas d’offre sur un lot qui dépasse à lui seul la place libre du mois [D-0404 P1]', () => {
    const lots = [lotEnSeance(1, 9_000, { volumeEstimeM3: 100 }), lotEnSeance(2, 9_000, { volumeEstimeM3: 50 })];
    const c = Decider.scierie(vue({ placeLibreM3: 80, lotsEnSeance: lots }), REGLE, tirageFixe());
    expect(offres(c).map((o) => o.type === 'offre_sous_pli' && o.lot)).toEqual([2]);
  });

  it('les engagements déjà réservés réduisent le disponible', () => {
    const v = vue({ tresorerie: 3_000_000, plancherTresorerie: 1_000_000, engagementsReserves: 1_000_000, lotsEnSeance: [lotEnSeance(1, 9_000)] });
    expect(offres(Decider.scierie(v, REGLE, tirageFixe()))).toEqual([]);
  });
});

describe('Decider d’une scierie : gré à gré (S-0238)', () => {
  // Espoir 12 000 × 0,9 = 10 800 ; prix du moment 10 800 + 2 700 × 0,5 = 12 150.

  it('accepte une proposition au prix du moment ou dessous', () => {
    const c = Decider.scierie(vue({ propositionsRecues: [proposition(1, 12_000)] }), REGLE, tirageFixe());
    expect(reponses(c)).toEqual([{ type: 'repondre_gre_a_gre', acteur: 7, negociation: 1, reponse: { action: 'accepte' } }]);
  });

  it('contre-propose au prix du moment entre celui-ci et la limite', () => {
    const c = Decider.scierie(vue({ propositionsRecues: [proposition(1, 13_000)] }), REGLE, tirageFixe());
    expect(reponses(c)).toEqual([
      { type: 'repondre_gre_a_gre', acteur: 7, negociation: 1, reponse: { action: 'contre_propose', prix: 12_150 } },
    ]);
  });

  it('refuse au-delà de la limite', () => {
    const c = Decider.scierie(vue({ propositionsRecues: [proposition(1, 14_000)] }), REGLE, tirageFixe());
    expect(reponses(c)).toEqual([{ type: 'repondre_gre_a_gre', acteur: 7, negociation: 1, reponse: { action: 'refuse' } }]);
  });

  it('répond à chaque proposition reçue', () => {
    const c = Decider.scierie(vue({ propositionsRecues: [proposition(1, 12_000), proposition(2, 14_000)] }), REGLE, tirageFixe());
    expect(reponses(c).map((r) => r.type === 'repondre_gre_a_gre' && r.negociation).sort()).toEqual([1, 2]);
  });
});

describe('Decider d’une scierie : sous le plancher de trésorerie (I-0061 §11)', () => {
  const pauvre = { tresorerie: 900_000, plancherTresorerie: 1_000_000 };

  it('n’enchérit plus tant que le stock ne menace pas l’arrêt', () => {
    const c = Decider.scierie(vue({ ...pauvre, lotsEnSeance: [lotEnSeance(1, 9_000)] }), REGLE, tirageFixe());
    expect(offres(c)).toEqual([]);
  });

  it('n’accepte plus de proposition non plus', () => {
    const c = Decider.scierie(vue({ ...pauvre, propositionsRecues: [proposition(1, 12_000)] }), REGLE, tirageFixe());
    expect(reponses(c).some((r) => r.type === 'repondre_gre_a_gre' && r.reponse.action === 'accepte')).toBe(false);
  });

  it('accepte encore quand le stock est vide (urgence à 1) : c’est ce qui évite l’arrêt', () => {
    // Stock vide : u = 1, L = 12 000 + 5 000 = 17 000, prix du moment = limite.
    const vide = { stockM3: 0, achetesNonLivresM3: 0, contratsAttendusM3: 0, consommationJourM3: 10 };
    const c = Decider.scierie(vue({ ...pauvre, couverture: vide, propositionsRecues: [proposition(1, 12_000)] }), REGLE, tirageFixe());
    expect(reponses(c)).toEqual([{ type: 'repondre_gre_a_gre', acteur: 7, negociation: 1, reponse: { action: 'accepte' } }]);
  });
});

/**
 * Decider d'un propriétaire (I-0061 §3 B1, §5, D-0184).
 * Estimation 3 000 le m³, remise maximale 0,3, besoin d'argent 0,5 : urgence 0,5,
 * limite 3 000 × (1 − 0,3 × 0,5) = 2 550. Espoir 3 000 × 1,1 = 3 300 ;
 * prix du moment 3 300 − 750 × 0,5 = 2 925.
 */
describe('Decider d’un propriétaire (D-0184)', () => {
  const REGLE_P = { remiseMax: 0.3, ecartEspoir: 0.1 };
  const vueP = (autre: Partial<import('./contrat').VueDeProprietaire> = {}): import('./contrat').VueDeProprietaire => ({
    acteur: 3,
    jour: 400,
    caractere: 1,
    besoinArgent: 0.5,
    boisMenace: false,
    degradation: 0,
    indiceM3: 3_000,
    prixDeDepartM3: 3_000,
    lots: [],
    offresRecues: [],
    ...autre,
  });
  const lot = (id: number, pourLaSeance = false) => ({ lot: id, estimationM3: 3_000, pourLaSeance });
  const reponseA = (prixM3: number, autre = {}) =>
    reponses(Decider.proprietaire(vueP({ lots: [lot(1)], offresRecues: [{ negociation: 9, lot: 1, prixM3 }], ...autre }), REGLE_P, tirageFixe()));

  it('mêmes entrées, mêmes commandes', () => {
    const v = vueP({ lots: [lot(1, true), lot(2)], offresRecues: [{ negociation: 9, lot: 2, prixM3: 2_700 }] });
    expect(Decider.proprietaire(v, REGLE_P, tirageFixe())).toEqual(Decider.proprietaire(v, REGLE_P, tirageFixe()));
  });

  it('met en vente les lots de la séance, avec un prix de retrait égal à sa limite', () => {
    const c = Decider.proprietaire(vueP({ lots: [lot(1, true), lot(2)] }), REGLE_P, tirageFixe());
    expect(c.filter((x) => x.type === 'mettre_en_vente')).toEqual([{ type: 'mettre_en_vente', acteur: 3, lot: 1, prixDeRetraitM3: 2_550 }]);
  });

  it('accepte une offre au moins égale au prix du moment', () => {
    expect(reponseA(3_000)).toEqual([{ type: 'repondre_gre_a_gre', acteur: 3, negociation: 9, reponse: { action: 'accepte' } }]);
  });

  it('contre-propose au prix du moment entre sa limite et celui-ci, jamais en coupant la poire en deux', () => {
    expect(reponseA(2_700)).toEqual([{ type: 'repondre_gre_a_gre', acteur: 3, negociation: 9, reponse: { action: 'contre_propose', prix: 2_925 } }]);
  });

  it('refuse sous sa limite', () => {
    expect(reponseA(2_500)).toEqual([{ type: 'repondre_gre_a_gre', acteur: 3, negociation: 9, reponse: { action: 'refuse' } }]);
  });

  it('bois menacé : urgence à 1, il cède jusqu’à sa limite la plus basse (3 000 × 0,7 = 2 100)', () => {
    expect(reponseA(2_200, { boisMenace: true })).toEqual([{ type: 'repondre_gre_a_gre', acteur: 3, negociation: 9, reponse: { action: 'accepte' } }]);
  });
});

/**
 * Acheteur de bois d'industrie ou d'énergie (I-0061 B5) : même forme que la scierie.
 * Valeur d'usage 5 000, marge 1 000, urgence 0,5 (30 jours couverts pour 60 visés),
 * coût d'arrêt évité 20 000 / 10 = 2 000 : limite 5 000 − 500 + 1 000 = 5 500.
 */
describe('Decider d’un acheteur d’industrie ou d’énergie (B5)', () => {
  const REGLE_I: RegleDeScierie = { margeCibleM3: 1_000, joursStockCible: 60, ecartEspoir: 0.1 };
  const vueI = (autre: Partial<import('./contrat').VueDAcheteurIndustriel> = {}): import('./contrat').VueDAcheteurIndustriel => ({
    acteur: 11,
    jour: 400,
    tresorerie: 10_000_000,
    plancherTresorerie: 1_000_000,
    engagementsReserves: 0,
    caractere: 1,
    couverture: { stockM3: 300, achetesNonLivresM3: 0, contratsAttendusM3: 0, consommationJourM3: 10 },
    valeurUsageM3: 5_000,
    fraisFixesJour: 20_000,
    indiceM3: 4_500,
    prixDeDepartM3: 4_500,
    lotsEnSeance: [],
    propositionsRecues: [],
    ...autre,
  });

  it('offre sous pli 4 000 + 1 500 × 3/4 = 5 125', () => {
    const c = Decider.acheteurIndustriel(vueI({ lotsEnSeance: [lotEnSeance(1, 4_000)] }), REGLE_I, tirageFixe());
    expect(offres(c)).toEqual([{ type: 'offre_sous_pli', acteur: 11, lot: 1, prixM3: 5_125 }]);
  });

  it('rien au-delà de sa limite : plancher 6 000 au-dessus, il offre 5 500 × 3/4 = 4 125 [D-0343 P1, D-0349 P1]', () => {
    const c = Decider.acheteurIndustriel(vueI({ lotsEnSeance: [lotEnSeance(1, 6_000)] }), REGLE_I, tirageFixe());
    expect(offres(c)).toEqual([{ type: 'offre_sous_pli', acteur: 11, lot: 1, prixM3: 4_125 }]);
  });

  it('un stock qui baisse le presse : sa limite monte (stock vide : 5 000 + 2 000 = 7 000)', () => {
    const vide = { stockM3: 0, achetesNonLivresM3: 0, contratsAttendusM3: 0, consommationJourM3: 10 };
    // 6 000 + 1 000 × 3/4 = 6 750.
    const c = Decider.acheteurIndustriel(vueI({ couverture: vide, lotsEnSeance: [lotEnSeance(1, 6_000)] }), REGLE_I, tirageFixe());
    expect(offres(c)).toEqual([{ type: 'offre_sous_pli', acteur: 11, lot: 1, prixM3: 6_750 }]);
  });
});

/**
 * Transporteur externe (I-0061 B6). Coût d'un voyage de 80 km : (10 000 + 150 × 80) × 1,05 = 23 100.
 * La moitié de sa flotte est libre : urgence 0,5. Espoir 30 000 × 1,1 = 33 000 ;
 * prix du moment 33 000 − 9 900 × 0,5 = 28 050.
 */
describe('Decider d’un transporteur (B6)', () => {
  const REGLE_T = { margeMin: 0.05, ecartEspoir: 0.1, effetAnnulation: 0.25 };
  const demande = (negociation: number, client: number, prixPropose: number) => ({ negociation, client, prixPropose, distanceKm: 80 });
  const vueT = (autre: Partial<import('./contrat').VueDeTransporteur> = {}): import('./contrat').VueDeTransporteur => ({
    acteur: 20,
    jour: 400,
    caractere: 1,
    coutFixeVoyage: 10_000,
    coutKm: 150,
    camions: 10,
    camionsLibres: 5,
    annulationsParClient: {},
    indiceVoyage: 30_000,
    prixDeDepartVoyage: 30_000,
    demandes: [],
    ...autre,
  });
  const reponseT = (v: import('./contrat').VueDeTransporteur) => reponses(Decider.transporteur(v, REGLE_T, tirageFixe()));

  it('accepte un voyage payé au moins au prix du moment', () => {
    expect(reponseT(vueT({ demandes: [demande(1, 7, 30_000)] }))).toEqual([
      { type: 'repondre_gre_a_gre', acteur: 20, negociation: 1, reponse: { action: 'accepte' } },
    ]);
  });

  it('contre-propose au prix du moment entre son coût et celui-ci', () => {
    expect(reponseT(vueT({ demandes: [demande(1, 7, 25_000)] }))).toEqual([
      { type: 'repondre_gre_a_gre', acteur: 20, negociation: 1, reponse: { action: 'contre_propose', prix: 28_050 } },
    ]);
  });

  it('refuse sous son coût de revient augmenté de sa marge minimale', () => {
    expect(reponseT(vueT({ demandes: [demande(1, 7, 20_000)] }))).toEqual([
      { type: 'repondre_gre_a_gre', acteur: 20, negociation: 1, reponse: { action: 'refuse' } },
    ]);
  });

  it('une flotte pleine le rend exigeant : sans camion libre, il ne concède rien sous son espoir', () => {
    expect(reponseT(vueT({ camionsLibres: 0, demandes: [demande(1, 7, 25_000)] }))).toEqual([
      { type: 'repondre_gre_a_gre', acteur: 20, negociation: 1, reponse: { action: 'contre_propose', prix: 33_000 } },
    ]);
  });

  // D-0222 : envers un client, urgence × 1 / (1 + annulations retenues × 0,25).
  it('5 annulations : urgence 0,5 / 2,25, prix du moment 33 000 − 9 900 × 0,5 / 2,25 = 30 800 ; le client sans annulation garde 28 050', () => {
    const v = vueT({ annulationsParClient: { 8: 5 }, demandes: [demande(1, 7, 25_000), demande(2, 8, 25_000)] });
    expect(reponseT(v)).toEqual([
      { type: 'repondre_gre_a_gre', acteur: 20, negociation: 1, reponse: { action: 'contre_propose', prix: 28_050 } },
      { type: 'repondre_gre_a_gre', acteur: 20, negociation: 2, reponse: { action: 'contre_propose', prix: 30_800 } },
    ]);
  });

  it('un client qui annule n’est jamais refusé d’office : il est servi s’il paie le prix du moment', () => {
    expect(reponseT(vueT({ annulationsParClient: { 8: 5 }, demandes: [demande(1, 8, 31_000)] }))).toEqual([
      { type: 'repondre_gre_a_gre', acteur: 20, negociation: 1, reponse: { action: 'accepte' } },
    ]);
    expect(reponseT(vueT({ annulationsParClient: { 8: 40 }, demandes: [demande(1, 8, 33_000)] }))).toEqual([
      { type: 'repondre_gre_a_gre', acteur: 20, negociation: 1, reponse: { action: 'accepte' } },
    ]);
  });
});

/** Entreprise de travaux forestiers (I-0061 B7) : urgence 1 − file / file cible. */
describe('Decider d’une ETF (B7)', () => {
  const vueE = (fileDAttente: number, prixPropose: number): import('./contrat').VueDETF => ({
    acteur: 30,
    jour: 400,
    caractere: 1,
    limiteM3: 1_800,
    fileDAttente,
    fileCible: 8,
    indiceM3: 2_400,
    prixDeDepartM3: 2_400,
    demandes: [{ negociation: 1, client: 3, prixPropose, volumeM3: 500 }],
  });
  const reponseE = (file: number, prix: number) => reponses(Decider.etf(vueE(file, prix), { ecartEspoir: 0.1 }, tirageFixe()));

  it('file courte (2 sur 8, urgence 0,75) : contre-propose au prix du moment 2 640 − 840 × 0,75 = 2 010', () => {
    expect(reponseE(2, 1_900)).toEqual([{ type: 'repondre_gre_a_gre', acteur: 30, negociation: 1, reponse: { action: 'contre_propose', prix: 2_010 } }]);
  });

  it('file longue (8 sur 8, urgence 0) : il peut être cher et faire attendre, il demande son espoir', () => {
    expect(reponseE(8, 1_900)).toEqual([{ type: 'repondre_gre_a_gre', acteur: 30, negociation: 1, reponse: { action: 'contre_propose', prix: 2_640 } }]);
  });

  it('refuse sous sa limite', () => {
    expect(reponseE(2, 1_700)).toEqual([{ type: 'repondre_gre_a_gre', acteur: 30, negociation: 1, reponse: { action: 'refuse' } }]);
  });
});

/**
 * Négociant exportateur (I-0061 B4, D-0220). Bois vert à 1 000 kg/m³ : 28,78 m³ par conteneur.
 * V = 20 000 − 1 500 (transport jusqu'au port) − 1 390 (empotage) = 17 110 ; marge cible 2 000.
 * Départ réservé le jour 100 pour le jour 130, à moitié chargé, vu le jour 115 : urgence 0,25,
 * limite 17 110 − 2 000 × 0,75 = 15 610.
 */
describe('Decider d’un négociant exportateur (B4, D-0220)', () => {
  const PD = { nbConteneursDepart: 10, echeanceDepartJours: 30, chargeUtileKg: 28_780, volumeInterieurM3: 67.3, tauxRemplissageConteneur: 0.6, longueurMaxBillonM: 11.9, coutEmpotage: 40_000, coutConteneurVide: 150_000, stockMaxNegociantDeparts: 2 };
  const REGLE_N = { margeCibleM3: 2_000, ecartEspoir: 0.1 };
  const depart = (chargeM3: number) => ({ port: 'Le Havre', dateDepart: 130, conteneurs: 10, capaciteConteneurM3: 28.78, chargeM3 });
  const lotN = (lot: number) => lotEnSeance(lot, 12_010, { surPied: false, exploitationM3: 0, transportM3: 1_500, concurrentsAttendus: 4 });
  const vueN = (autre: Partial<import('./contrat').VueDeNegociant> = {}): import('./contrat').VueDeNegociant => ({
    acteur: 40,
    jour: 115,
    tresorerie: 10_000_000,
    plancherTresorerie: 1_000_000,
    engagementsReserves: 0,
    caractere: 1,
    prixExterieurM3: 20_000,
    depart: depart(143.9),
    enAttenteM3: 0,
    parametresDepart: PD,
    indiceM3: 14_000,
    prixDeDepartM3: 14_000,
    lotsEnSeance: [],
    propositionsRecues: [],
    ...autre,
  });
  const offreN = (v: import('./contrat').VueDeNegociant) => offres(Decider.negociant(v, REGLE_N, tirageFixe()));

  it('offre sous pli 12 010 + 3 600 × 3/4 = 14 710', () => {
    expect(offreN(vueN({ lotsEnSeance: [lotN(1)] }))).toEqual([{ type: 'offre_sous_pli', acteur: 40, lot: 1, prixM3: 14_710 }]);
  });

  it('un départ qui vient d’être réservé ne presse pas : limite 15 110, offre 14 335', () => {
    expect(offreN(vueN({ jour: 100, depart: depart(0), lotsEnSeance: [lotN(1)] }))).toEqual([
      { type: 'offre_sous_pli', acteur: 40, lot: 1, prixM3: 14_335 },
    ]);
  });

  it('le jour du départ, vide : urgence 1, limite 17 110, offre 15 835', () => {
    expect(offreN(vueN({ jour: 130, depart: depart(0), lotsEnSeance: [lotN(1)] }))).toEqual([
      { type: 'offre_sous_pli', acteur: 40, lot: 1, prixM3: 15_835 },
    ]);
  });

  it('gré à gré : accepte une proposition sous son prix du moment, refuse au-delà de sa limite', () => {
    const v = vueN({ propositionsRecues: [{ ...proposition(1, 12_000), surPied: false, exploitationM3: 0 }, { ...proposition(2, 16_000), surPied: false, exploitationM3: 0 }] });
    expect(reponses(Decider.negociant(v, REGLE_N, tirageFixe()))).toEqual([
      { type: 'repondre_gre_a_gre', acteur: 40, negociation: 1, reponse: { action: 'accepte' } },
      { type: 'repondre_gre_a_gre', acteur: 40, negociation: 2, reponse: { action: 'refuse' } },
    ]);
  });
});

/**
 * Lot plus gros que la place restante (D-0221). Le départ en cours (urgence 0,25) a 143,9 m³ de place ;
 * le suivant, réservé à son départ pour 30 jours plus tard, ne presse pas encore (urgence 0).
 * Stock maximal : deux départs pleins, 2 × 287,8 = 575,6 m³.
 * [LECTURE] Le stock compté est le bois chargé dans le départ plus celui qui attend le suivant.
 */
describe('Decider d’un négociant : lot qui déborde de son départ (D-0221)', () => {
  const PD = { nbConteneursDepart: 10, echeanceDepartJours: 30, chargeUtileKg: 28_780, volumeInterieurM3: 67.3, tauxRemplissageConteneur: 0.6, longueurMaxBillonM: 11.9, coutEmpotage: 40_000, coutConteneurVide: 150_000, stockMaxNegociantDeparts: 2 };
  const lotDe = (volumeEstimeM3: number) => lotEnSeance(1, 12_010, { surPied: false, exploitationM3: 0, transportM3: 1_500, concurrentsAttendus: 4, volumeEstimeM3 });
  const vueN = (lot: LotVuEnSeance, enAttenteM3 = 0): import('./contrat').VueDeNegociant => ({
    acteur: 40,
    jour: 115,
    tresorerie: 10_000_000,
    plancherTresorerie: 1_000_000,
    engagementsReserves: 0,
    caractere: 1,
    prixExterieurM3: 20_000,
    depart: { port: 'Le Havre', dateDepart: 130, conteneurs: 10, capaciteConteneurM3: 28.78, chargeM3: 143.9 },
    enAttenteM3,
    parametresDepart: PD,
    indiceM3: 14_000,
    prixDeDepartM3: 14_000,
    lotsEnSeance: [lot],
    propositionsRecues: [],
  });
  const offreN = (v: import('./contrat').VueDeNegociant) => offres(Decider.negociant(v, { margeCibleM3: 2_000, ecartEspoir: 0.1 }, tirageFixe()));

  it('un lot de 200 m³ déborde : limite avec la plus faible urgence (0), 15 110, offre 14 335', () => {
    expect(offreN(vueN(lotDe(200)))).toEqual([{ type: 'offre_sous_pli', acteur: 40, lot: 1, prixM3: 14_335 }]);
  });

  it('un lot de 100 m³ tient : limite avec l’urgence du départ en cours, offre 14 710', () => {
    expect(offreN(vueN(lotDe(100)))).toEqual([{ type: 'offre_sous_pli', acteur: 40, lot: 1, prixM3: 14_710 }]);
  });

  it('pas d’offre sur un lot qui porterait son stock au-delà de deux départs (143,9 + 300 + 200 > 575,6)', () => {
    expect(offreN(vueN(lotDe(200), 300))).toEqual([]);
  });

  it('juste sous le plafond, il peut encore offrir (143,9 + 231 + 200 = 574,9)', () => {
    expect(offreN(vueN(lotDe(200), 231))).toHaveLength(1);
  });
});
