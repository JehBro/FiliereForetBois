// Ce qui part d'ordinaire du bois en attente (D-0392 P3). Tests du développeur.

import { describe, expect, it } from 'vitest';
import { depuisM3 } from '../foret/grandeurs';
import { commencerLeMois, departsParMois, partQuiPartEnUnMois, partRetireeEnUnMois, type SuiviDeLAttente } from './attente';

const lot = (id: number, m3: number) => ({ id, volume: depuisM3(m3) });

describe('le suivi, mois après mois', () => {
  it('seul compte le bois qui attendait au début du mois ; un lot entamé compte pour ce qui en est parti', () => {
    const janvier = commencerLeMois(undefined, [lot(1, 100), lot(2, 60)]);
    expect(janvier.passes).toEqual([]);
    const fevrier = commencerLeMois(janvier, [lot(2, 40), lot(3, 500)]);
    expect(fevrier.passes).toEqual([{ enAttenteAuDebutM3: 160, partiDansLeMoisM3: 120 }]);
    expect(partQuiPartEnUnMois(fevrier.passes)).toBeCloseTo(0.75, 9);
  });

  it('un bois retiré de la vente ne compte pas comme vendu', () => {
    const fevrier = commencerLeMois(commencerLeMois(undefined, [lot(1, 100), lot(2, 60)]), [], [lot(2, 60), lot(9, 500)]);
    expect(fevrier.passes).toEqual([{ enAttenteAuDebutM3: 160, partiDansLeMoisM3: 60, retireDansLeMoisM3: 100 }]);
    expect(partRetireeEnUnMois(fevrier.passes)).toBeCloseTo(0.625, 9);
  });

  it('les six derniers mois seulement', () => {
    let suivi: SuiviDeLAttente | undefined;
    for (let mois = 0; mois < 10; mois++) suivi = commencerLeMois(suivi, [lot(mois, 10)]);
    expect(suivi!.passes).toHaveLength(6);
  });
});

describe('les départs à venir', () => {
  it('la même part du reste part chaque mois', () => {
    expect(departsParMois(1, 4, 0.5, 0.1).map((d) => d.part)).toEqual([0.5, 0.25, 0.125]);
  });

  it('le mois en cours ne compte que pour ses jours restants', () => {
    expect(departsParMois(0, 2, 0.5, 0.5).map((d) => d.part)).toEqual([0.25, 0.375]);
  });

  it('ce qui se retire chaque mois ne part plus ensuite', () => {
    expect(departsParMois(1, 4, 0.5, 0.1, 0.3).map((d) => d.part)).toEqual([0.5, expect.closeTo(0.1, 9), expect.closeTo(0.02, 9)]);
  });

  it('sans mois passé, tout part le mois où il arrive', () => {
    expect(departsParMois(0, 3, 1, 0.2)).toEqual([{ rang: 0, part: 1 }]);
  });
});
