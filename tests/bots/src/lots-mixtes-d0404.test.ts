/** Lots mixtes (D-0404 P2, extension de D-0359 P3 ; D-0407 P1, P4). */
import { describe, expect, it } from 'vitest';
import { DebouchesExterieurs } from './branchement';

describe('Lot dont la scierie ne scie pas toutes les essences [D-0404 P2]', () => {
  it('les essences non sciées comptent au prix du dehors moins le transport, pondérées par leur volume', () => {
    // 60 % scié à 12 000 ; 40 % revendu au bord de la route : 9 000 − 1 500 = 7 500. 0,6 × 12 000 + 0,4 × 7 500 = 10 200.
    const parts = [
      { partVolume: 0.6, sciee: true, prixDuDehorsM3: 0, transportM3: 1_500, prixIndustrieM3: 5_000 },
      { partVolume: 0.4, sciee: false, prixDuDehorsM3: 9_000, transportM3: 1_500, prixIndustrieM3: 5_000 },
    ];
    expect(DebouchesExterieurs.valeurDUnLotMixteM3(parts, 12_000)).toBeCloseTo(10_200, 6);
  });

  it('un lot tout scié vaut la valeur d\'usage', () => {
    expect(DebouchesExterieurs.valeurDUnLotMixteM3([{ partVolume: 1, sciee: true, prixDuDehorsM3: 9_000, transportM3: 1_500, prixIndustrieM3: 5_000 }], 12_000)).toBeCloseTo(12_000, 6);
  });
});

describe('Revente au meilleur des deux prix [D-0407 P4, corrige D-0404 P2]', () => {
  it('l\'industrie paie plus que le dehors moins le transport : le non scié compte au prix de l\'industrie', () => {
    // 0,6 × 12 000 + 0,4 × max(9 000 − 4 000, 6 000) = 7 200 + 2 400 = 9 600.
    const parts = [
      { partVolume: 0.6, sciee: true, prixDuDehorsM3: 0, transportM3: 0, prixIndustrieM3: 0 },
      { partVolume: 0.4, sciee: false, prixDuDehorsM3: 9_000, transportM3: 4_000, prixIndustrieM3: 6_000 },
    ];
    expect(DebouchesExterieurs.valeurDUnLotMixteM3(parts, 12_000)).toBeCloseTo(9_600, 6);
  });
});

describe('Bois non scié d\'un lot mixte [D-0407 P1]', () => {
  it('il ne compte pas dans la place du mois', () => {
    expect(DebouchesExterieurs.volumeQuiCompteDansLaPlaceM3([{ volumeM3: 60, sciee: true }, { volumeM3: 40, sciee: false }])).toBe(60);
  });

  it('prix fixés par le joueur : le non scié compte au prix de l\'industrie, même si le dehors paie plus', () => {
    expect(DebouchesExterieurs.valeurDuNonScieQuandLeJoueurFixeSesPrix(5_000, 9_000, 1_500)).toBe(5_000);
  });
});
