// L'aide reçue pour un dépôt (D-0376). Tests du développeur.

import { describe, expect, it } from 'vitest';
import { PARAMETRES_DU_JEU } from '../../../tests/commun/parametres-du-jeu';
import { creerReglesDuDepot, type DepotDuJoueur } from '../../../noyau/src/partie-assemblee/depot-du-joueur';

const JOURS_PAR_AN = 365;
const PRIX = 10_000_000;
const AIDE = 8_000_000;
const depot = (aide?: number): DepotDuJoueur => ({
  id: 1, sorte: 'arrose', lieu: { site: 0 }, terrainM2: 100, foncier: 500_000,
  amenagements: [{ surfaceM2: 100, achete: { jour: 0, prix: PRIX }, ...(aide === undefined ? {} : { aide }), ouvreLe: 0 }],
});
const regles = creerReglesDuDepot(PARAMETRES_DU_JEU);

describe('un dépôt aidé', () => {
  it('vaut autant qu’un dépôt payé seul', () => {
    for (const annees of [0, 1, 3]) expect(regles.equipementComptable(depot(AIDE), annees * JOURS_PAR_AN)).toBe(regles.equipementComptable(depot(), annees * JOURS_PAR_AN));
  });

  it('l’aide compte au même rythme que l’usure du dépôt', () => {
    expect(regles.aideACompter(depot(AIDE), 0)).toBe(AIDE);
    for (const annees of [1, 3]) {
      const jour = annees * JOURS_PAR_AN;
      expect(regles.aideACompter(depot(AIDE), jour) / AIDE).toBeCloseTo(regles.equipementComptable(depot(), jour) / PRIX, 6);
      expect(regles.aideACompter(depot(AIDE), jour)).toBeLessThan(AIDE);
    }
    expect(regles.aideACompter(depot(), 0)).toBe(0);
  });
});
