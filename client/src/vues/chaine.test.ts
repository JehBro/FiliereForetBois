import { describe, expect, it } from 'vitest';
import { alertesDeLaChaine, diametresInconnus, faceAuxStocks, lignesDesEtages, lignesDesLivraisons, lignesDuParc, semainesCouvertes, type Chaine } from './chaine';

const espacesSimples = (texte: string) => texte.replace(/[\u00a0\u202f]/g, ' ');
const simples = (tableau: string[][]) => tableau.map((rangee) => rangee.map(espacesSimples));
const date = (mois: number, jourDuMois = 3) => ({ annee: 1, mois, jourDuMois });

const CHAINE: Chaine = {
  etages: [{ nom: 'sur_pied', volumeM3: 900, joursDeSciage: 30 }, { nom: 'bord_de_route', volumeM3: 75, joursDeSciage: 2.6 }, { nom: 'depot', volumeM3: 0, joursDeSciage: 0 }, { nom: 'parc', volumeM3: 5, joursDeSciage: 0.1 }],
  stockEntree: { volumeM3: 1, capaciteM3: 50 },
  boxes: [{ classe: '40', volumeM3: 30, capaciteM3: 30, bloqueM3: 0 }, { classe: '50', volumeM3: 2, capaciteM3: 20, bloqueM3: 0 }],
  diametreInconnuM3: 4,
  plan: { cetteSemaineM3: 90, pleineCadenceM3: 150 },
  commandes: { nombre: 2, aScierM3: 45, joursDeSciage: 3, menacees: 1 },
  camions: { voyagesAFaire: 3, reserves: [{ jour: date(5, 12), voyages: 1 }, { jour: date(5, 14), voyages: 2 }] },
  livraisons: [{ du: date(4, 23), prevuM3: 80, recuM3: 50 }, { du: date(4, 30), prevuM3: 40, recuM3: 40 }, { du: date(5, 7), prevuM3: 60, recuM3: 0 }],
  semaines: [{ du: date(5, 7), besoinM3: 120, possibleM3: 120 }, { du: date(5, 14), besoinM3: 150, possibleM3: 149.9 }, { du: date(5, 21), besoinM3: 0, possibleM3: 0 }],
  ruptureLe: { du: date(5, 14), dansSemaines: 1 },
  parcSature: false,
};

describe('la chaîne d’approvisionnement (U-0142)', () => {
  it('chaque étage a son volume et ses jours de sciage', () => {
    expect(simples(lignesDesEtages(CHAINE)).map(([, ...reste]) => reste)).toEqual([['900 m³', '30 jours'], ['75 m³', '2,5 jours'], ['0 m³', '0 jour'], ['5 m³', 'moins d’un demi-jour']]);
  });

  it('le parc : son stock d’entrée, puis ses boxes, avec leur capacité', () => {
    expect(simples(lignesDuParc(CHAINE))).toEqual([['Stock d’entrée', '1 m³', '50 m³'], ['Box 40 cm', '30 m³', '30 m³'], ['Box 50 cm', '2 m³', '20 m³']]);
    expect(espacesSimples(diametresInconnus(CHAINE)!)).toMatch(/^4 m³ venus sans diamètre connu/);
    expect(diametresInconnus({ ...CHAINE, diametreInconnuM3: 0 })).toBeNull();
  });

  it('un box plein qui retient du bois dehors se dit, sauf si tout le parc est plein', () => {
    const avec = (parcSature: boolean) => alertesDeLaChaine({ chaine: { ...CHAINE, boxes: [{ ...CHAINE.boxes[0], bloqueM3: 25 }], parcSature }, saisieVendueLe: null }).map(espacesSimples);
    expect(avec(false)).toContain('Le box 40 cm est plein : 25 m³ de ce diamètre attendent dehors qu’il se vide.');
    expect(avec(true).some((a) => a.startsWith('Le box'))).toBe(false);
  });

  it('les alertes disent la rupture, le parc plein et les commandes menacées', () => {
    const alertes = alertesDeLaChaine({ chaine: { ...CHAINE, parcSature: true }, saisieVendueLe: null });
    expect(alertes).toHaveLength(3);
    expect(espacesSimples(alertes[0])).toMatch(/^La ligne manquera de bois dans 1 semaine, à partir du .*14 mai.*, sans nouvel achat\.$/);
    expect(alertesDeLaChaine({ chaine: { ...CHAINE, ruptureLe: { du: date(5), dansSemaines: 0 } }, saisieVendueLe: null })[0]).toBe('La ligne manquera de bois dès cette semaine.');
    expect(alertesDeLaChaine({ chaine: CHAINE, saisieVendueLe: date(9) })).toEqual(['Une commande risque de ne pas être prête à temps.']);
    expect(alertesDeLaChaine({ chaine: { ...CHAINE, ruptureLe: null, commandes: { ...CHAINE.commandes, menacees: 0 } }, saisieVendueLe: null })).toEqual([]);
  });

  it('en face : le plan, les commandes et les camions', () => {
    const lues = faceAuxStocks(CHAINE).map(([, valeur]) => espacesSimples(String(valeur)));
    expect(lues[0]).toBe('90 m³ à scier ; 150 m³ à cadence normale');
    expect(lues[1]).toBe('2 ; 45 m³ de sciages à faire, soit 3 jours de sciage');
    expect(lues[2]).toBe('3 voyages');
    expect(lues[3]).toMatch(/^3 voyages, le premier le .*12 mai/);
  });

  it('le transport se lit de la semaine en cours à la plus ancienne ; l’écart attend la fin de la semaine', () => {
    expect(simples(lignesDesLivraisons(CHAINE)).map((l) => l[3])).toEqual(['', '0 m³', '−30 m³']);
    expect(lignesDesLivraisons(CHAINE)[0][0]).toContain('en cours');
  });

  it('une semaine presque couverte n’est pas dite couverte', () => {
    expect(semainesCouvertes(CHAINE).map((s) => espacesSimples(s.texte))).toEqual(['100 %', '99 %', 'rien à scier']);
  });
});
