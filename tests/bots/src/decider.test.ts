/**
 * La fonction d'ensemble `decider` d'une scierie (D-0184, I-0061 §2 à §5, §11).
 *
 * Les règles sont déjà testées une à une ; ici on vérifie qu'elles sont bien
 * assemblées : mêmes entrées, mêmes commandes ; jamais au-delà de la limite ;
 * rien au-delà du disponible ; sous le plancher de trésorerie, plus d'achat.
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

  it('jamais d’offre au-delà de la limite : pas d’offre sur un lot dont le plancher la dépasse', () => {
    const c = Decider.scierie(vue({ lotsEnSeance: [lotEnSeance(1, 14_000)] }), REGLE, tirageFixe());
    expect(offres(c)).toEqual([]);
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

  it('dans la limite du disponible, le lot à la plus forte marge espérée d’abord', () => {
    // Lot 1 : offre 12 375, marge 1 125 × 100 ; lot 2 : offre 12 875, marge 625 × 100.
    // Disponible 1 500 000 : un seul lot de 100 m³ tient.
    const v = vue({ tresorerie: 2_500_000, plancherTresorerie: 1_000_000, lotsEnSeance: [lotEnSeance(2, 11_000), lotEnSeance(1, 9_000)] });
    expect(offres(Decider.scierie(v, REGLE, tirageFixe())).map((o) => o.type === 'offre_sous_pli' && o.lot)).toEqual([1]);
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
