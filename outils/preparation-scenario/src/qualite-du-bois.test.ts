// La qualité des bois relevée par l'IGN, région par région (D-0373 P1). Tests du développeur.

import { describe, expect, it } from 'vitest';
import { assemblerLaPartie } from '../../../noyau/src/partie-assemblee/partie-assemblee';
import { PARAMETRES_DU_JEU } from '../../../tests/commun/parametres-du-jeu';
import { qualiteParEssence } from '../donnees/qualite-ign.json';
import { bassinDEssai, parametresComplets } from './bassin-d-essai';

const bassin = bassinDEssai(PARAMETRES_DU_JEU, 'nouvelle_aquitaine', 25_000);
const monde = assemblerLaPartie(() => bassin, parametresComplets(PARAMETRES_DU_JEU)).monde();
const ARRONDI = 1e-9;

describe('la qualité des bois', () => {
  it('ce que l’IGN classe en industrie ne se vend plus en bois d’œuvre', () => {
    for (const [essence, { qualites, partEnIndustrie }] of Object.entries(monde.essences)) {
      expect(partEnIndustrie).toBe(bassin.qualites[essence].rebut);
      expect(qualites.rebut).toBe(0);
      expect(qualites.Q1 + qualites.Q2 + qualites.Q3).toBeCloseTo(1, 9);
      for (const part of monde.partsSciables[essence]) expect(part).toBeLessThanOrEqual(1 - partEnIndustrie + ARRONDI);
    }
  });

  it('chaque région a sa répartition', () => {
    expect(bassin.qualites).toEqual(qualiteParEssence.nouvelle_aquitaine);
    expect(qualiteParEssence.nouvelle_aquitaine.frene).not.toEqual(qualiteParEssence.grand_est.frene);
  });
});
