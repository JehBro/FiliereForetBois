/** Lots mixtes (D-0404 P2, extension de D-0359 P3). */
import { describe, expect, it } from 'vitest';
import { DebouchesExterieurs } from './branchement';

describe('Lot dont la scierie ne scie pas toutes les essences [D-0404 P2]', () => {
  it('les essences non sciées comptent au prix du dehors moins le transport, pondérées par leur volume', () => {
    // 60 % scié à 12 000 ; 40 % revendu au bord de la route : 9 000 − 1 500 = 7 500. 0,6 × 12 000 + 0,4 × 7 500 = 10 200.
    const parts = [
      { partVolume: 0.6, sciee: true, prixDuDehorsM3: 0, transportM3: 1_500 },
      { partVolume: 0.4, sciee: false, prixDuDehorsM3: 9_000, transportM3: 1_500 },
    ];
    expect(DebouchesExterieurs.valeurDUnLotMixteM3(parts, 12_000)).toBeCloseTo(10_200, 6);
  });

  it('un lot tout scié vaut la valeur d\'usage', () => {
    expect(DebouchesExterieurs.valeurDUnLotMixteM3([{ partVolume: 1, sciee: true, prixDuDehorsM3: 9_000, transportM3: 1_500 }], 12_000)).toBeCloseTo(12_000, 6);
  });
});
