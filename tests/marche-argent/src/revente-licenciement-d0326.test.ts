/** Occasion et licenciement (D-0326 P5). Paramètres 2026-12-25.2. */
import { describe, expect, it } from 'vitest';
import { Actifs, Economie } from './branchement';
import { euros } from './fixtures';

const bareme = { mois_par_annee_jusqu_a_10_ans: 0.25, mois_par_annee_au_dela: 0.333, anciennete_min_mois: 8 };

describe('Occasion [D-0326 P5]', () => {
  it('l’acheteur d’occasion reprend camions et machines à la valeur comptable × (1 − décote)', () => {
    expect(Actifs.prixDOccasion(euros(80_000), 0.5)).toBe(euros(40_000));
  });

  it('le joueur n’achète pas d’occasion en janvier', () => {
    expect(Economie.joueurPeutAcheterDOccasion()).toBe(false);
  });
});

describe('Indemnité de licenciement [D-0326 P5]', () => {
  it('rien sous 8 mois d’ancienneté', () => {
    expect(Economie.indemniteDeLicenciement(euros(2_400), 7, bareme)).toBe(0);
  });

  it('1/4 de mois par année jusqu’à 10 ans : 4 ans → 1 mois de salaire', () => {
    expect(Economie.indemniteDeLicenciement(euros(2_400), 48, bareme)).toBe(euros(2_400));
  });

  it('au prorata des mois : 8 mois → 1/4 × 8/12 de mois', () => {
    expect(Economie.indemniteDeLicenciement(euros(2_400), 8, bareme)).toBe(euros(400));
  });

  it('1/3 par année au-delà de 10 ans : 12 ans → 2,5 + 2 × 0,333 mois', () => {
    expect(Economie.indemniteDeLicenciement(euros(3_000), 144, bareme)).toBeCloseTo(euros(3_000) * (2.5 + 0.666), 0);
  });

  it('coût total : indemnité + 1 mois de préavis payé', () => {
    expect(Economie.coutDUnLicenciement(euros(2_400), euros(2_400), 1)).toBe(euros(4_800));
  });
});
