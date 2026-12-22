/**
 * Diamètre fin bout et tronçonnage : D-0008 (R04-12), D-0009 (longueurs choisies par le scieur).
 * Diamètre fin bout sous écorce = diamètre à 1,30 m − décroissance × distance depuis 1,30 m − 2 × écorce.
 */
import { describe, expect, it } from 'vitest';
import { Billonnage } from './branchement';
import { PROFIL_DE_TEST } from './fixtures';

describe('diamètre fin bout sous écorce [D-0008, R04-12]', () => {
  it('suit la formule de décroissance linéaire', () => {
    // 50 − 1 × 8 − 2 × 1,5 = 39
    expect(Billonnage.diametreFinBoutSousEcorce(50, 8, PROFIL_DE_TEST)).toBeCloseTo(39, 9);
  });

  it('plus le fin bout est loin de 1,30 m, plus il est mince', () => {
    const pres = Billonnage.diametreFinBoutSousEcorce(50, 3, PROFIL_DE_TEST);
    const loin = Billonnage.diametreFinBoutSousEcorce(50, 9, PROFIL_DE_TEST);
    expect(loin).toBeLessThan(pres);
  });

  it('une écorce plus épaisse retire deux fois son épaisseur', () => {
    const fine = Billonnage.diametreFinBoutSousEcorce(50, 5, { decroissanceCmParM: 1, ecorceCm: 1 });
    const epaisse = Billonnage.diametreFinBoutSousEcorce(50, 5, { decroissanceCmParM: 1, ecorceCm: 2 });
    expect(fine - epaisse).toBeCloseTo(2, 9);
  });

  it('la décroissance est propre à l\'essence', () => {
    const lente = Billonnage.diametreFinBoutSousEcorce(50, 10, { decroissanceCmParM: 0.8, ecorceCm: 1 });
    const rapide = Billonnage.diametreFinBoutSousEcorce(50, 10, { decroissanceCmParM: 1.4, ecorceCm: 1 });
    expect(lente - rapide).toBeCloseTo(6, 9);
  });
});

describe('tronçonnage selon les longueurs demandées [D-0009]', () => {
  // Souche à 0,30 m : le premier fin bout est à 0,30 + 4 − 1,30 = 3 m de 1,30 m.
  const billons = () => Billonnage.decouper(50, [4, 5, 3], 0.3, PROFIL_DE_TEST);

  it('donne un billon par longueur demandée, dans l\'ordre', () => {
    expect(billons().map((b) => b.longueurM)).toEqual([4, 5, 3]);
  });

  it('place chaque fin bout au bout des longueurs cumulées depuis la souche', () => {
    expect(billons().map((b) => b.distanceFinBoutDepuis130M)).toEqual([
      expect.closeTo(3, 9),
      expect.closeTo(8, 9),
      expect.closeTo(11, 9),
    ]);
  });

  it('calcule le diamètre fin bout de chaque billon par la formule de D-0008', () => {
    for (const billon of billons()) {
      expect(billon.diametreFinBoutSousEcorceCm).toBeCloseTo(
        Billonnage.diametreFinBoutSousEcorce(50, billon.distanceFinBoutDepuis130M, PROFIL_DE_TEST),
        9,
      );
    }
  });

  it('un premier billon plus long a un fin bout plus mince (levier du scieur, D-0009)', () => {
    const court = Billonnage.decouper(50, [3], 0.3, PROFIL_DE_TEST)[0];
    const long = Billonnage.decouper(50, [6], 0.3, PROFIL_DE_TEST)[0];
    expect(long.diametreFinBoutSousEcorceCm).toBeLessThan(court.diametreFinBoutSousEcorceCm);
  });
});
