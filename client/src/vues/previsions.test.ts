// Tests du développeur : les prévisions (U-0129 à U-0131).

import { describe, expect, it } from 'vitest';
import { boisAbattus, essencesPrevues, ligneDeMaCoupe, ligneDesTransports, lignesDeLaScierie, moisDeMaScierie, phraseDeLaMarge, trajets, transportsParMois, ventesParMois, type FiltreDeVentes, type Previsions } from './previsions';

const espaces = (texte: string) => texte.replace(/\s/g, ' ');
const le = (annee: number, mois: number, jourDuMois = 1) => ({ annee, mois, jourDuMois });
const TOUT: FiltreDeVentes = { essence: null, secteur: null, qualite: null, classe: null };
const bois = { mois: 0, secteur: 'nord_est' as const, essence: 'epicea', auCatalogue: true, aScierM3: 80, industrieM3: 20, parClasseM3: { 30: 50, 40: 30 } };
const PREVISIONS: Previsions = {
  ventes: {
    mois: [le(3, 12), le(4, 1)], marge: { mois: 0.41, total: 0.24 }, classesDeDiametre: ['30', '40'],
    qualites: { epicea: { Q1: 0.1, Q2: 0.4, Q3: 0.3, rebut: 0.2 }, chene_rouvre: { Q1: 0.25, Q2: 0.25, Q3: 0.5, rebut: 0 } },
    bois: [bois, { ...bois, auCatalogue: false, aScierM3: 1_234, industrieM3: 0 }, { ...bois, mois: 1, essence: 'chene_rouvre', secteur: 'sud_ouest', auCatalogue: false }],
    mesCoupes: [],
  },
  transports: {
    marge: { mois: 0.5, total: 0.3 },
    mois: [le(3, 12), le(4, 1)],
    prevus: [
      { mois: 0, de: 'nord_est', vers: 'sud_est', aMoi: true, volumeM3: 60, voyages: 2 },
      { mois: 0, de: 'nord_est', vers: null, aMoi: false, volumeM3: 1_234, voyages: 41.2 },
    ],
  },
  scieries: [{
    rang: 0, besoinM3ParMois: 500, auParcM3: 300, auBordDeLaRouteM3: 40, parMois: [{ chantiersM3: 120, contratsM3: 0 }, { chantiersM3: 0, contratsM3: 50 }], essences: ['epicea'],
    abattu: [{ coupeEn: le(3, 10), secteur: 'nord_est', essence: 'epicea', qualite: 'Q2', volumeM3: 40, aMoi: true }],
  }],
  budgetCentimes: 5_000_000,
  calendrier: { parMois: [{ enFileM3: 0, aLivrerM3: 0, aRecevoirM3: 0 }, { enFileM3: 0, aLivrerM3: 0, aRecevoirM3: 0 }], attenteMois: 0, coupes: [], proposees: [], forets: [], scieries: [], moisPossibles: [], automatique: { actif: false, unite: null } },
};
const { ventes, transports, scieries: [scierie] } = PREVISIONS;

describe('les prévisions de ventes', () => {
  it('séparent le catalogue des estimations, selon les filtres', () => {
    expect(ventesParMois(ventes, TOUT).map((v) => [v.auCatalogueM3, v.estimeM3])).toEqual([[100, 1_234], [0, 100]]);
    expect(ventesParMois(ventes, { ...TOUT, essence: 'epicea' })[1].estimeM3).toBe(0);
    expect(ventesParMois(ventes, { ...TOUT, secteur: 'sud_ouest' })[0].auCatalogueM3).toBe(0);
    expect(ventesParMois(ventes, { ...TOUT, classe: '40' })[0].auCatalogueM3).toBe(30);
    expect(essencesPrevues(ventes)).toEqual(['chene_rouvre', 'epicea']);
  });

  it('les qualités se partagent le bois à scier, l’industrie reste à part', () => {
    const volume = (qualite: FiltreDeVentes['qualite']) => ventesParMois(ventes, { ...TOUT, qualite })[0].auCatalogueM3;
    expect(volume('Q2')).toBeCloseTo(40, 9);
    expect(volume('rebut')).toBe(20);
    expect(volume('Q1')! + volume('Q2')! + volume('Q3')!).toBeCloseTo(80, 9);
  });

  it('disent leur marge, et où en sont mes coupes', () => {
    expect(phraseDeLaMarge(ventes, 'les douze mois')).toContain('à 25 % près environ sur les douze mois, et à 40 % près pour un mois seul, sans compter');
    const coupe = { unite: 6, sorte: 'finale' as const, volumeM3: 120 };
    expect(ligneDeMaCoupe({ ...coupe, etat: 'en_vente', le: null }).map(espaces)).toEqual(['Parcelle 7', 'Coupe finale', 'En vente', 'Dès maintenant', '120 m³']);
    expect(ligneDeMaCoupe({ ...coupe, etat: 'en_vente', le: le(4, 3, 12) })[3]).toBe('Séance du 12 mars, année 4');
    expect(ligneDeMaCoupe({ ...coupe, etat: 'au_plan', le: le(4, 1), volumeM3: null }).slice(2)).toEqual(['Au plan de gestion', 'Année 4', 'Inconnu sans expertise']);
  });
});

describe('le bois à venir de ma scierie', () => {
  it('met face à face ses apports et ce qu’elle peut acheter', () => {
    expect(moisDeMaScierie(PREVISIONS, scierie, TOUT).map((l) => l.map(espaces))).toEqual([['Décembre, année 3', '120 m³', '', '100 m³', '1 200 m³'], ['Janvier, année 4', '', '50 m³', '', '']]);
    expect(lignesDeLaScierie(scierie, PREVISIONS).map(([, v]) => espaces(v))).toEqual(['500 m³ par mois', '300 m³', '40 m³', '50 000 €']);
    expect(boisAbattus(scierie, TOUT).map((l) => l.map(espaces))).toEqual([['Octobre, année 3', 'Épicéa', 'Qualité 2', 'Nord-est', 'À vous', '40 m³']]);
    expect(boisAbattus(scierie, { ...TOUT, secteur: 'sud_est' })).toEqual([]);
  });
});

describe('les prévisions de transports', () => {
  it('donnent mon bois exact, celui des autres arrondi, et les trajets', () => {
    expect(transportsParMois(transports, { de: null, vers: null }).map(ligneDesTransports).map((l) => l.map(espaces))).toEqual([['Décembre, année 3', '60 m³', '1 200 m³', '43'], ['Janvier, année 4', '', '', '']]);
    expect(transportsParMois(transports, { de: null, vers: 'a_connaitre' })[0]).toMatchObject({ aMoiM3: 0, autresM3: 1_234 });
    expect(transportsParMois(transports, { de: 'sud_est', vers: null })[0].voyages).toBe(0);
    expect(trajets(transports)[1].map(espaces)).toEqual(['Nord-est', '', '', '', '60 m³', '', '1 200 m³']);
  });
});
