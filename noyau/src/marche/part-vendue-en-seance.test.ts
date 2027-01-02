// La part des lots présentés qui se vend (D-0393 P2). Tests du développeur.

import { describe, expect, it } from 'vitest';
import { fermerLeMoisDesSeances, noterUneSeance, partDesLotsPresentesQuiSeVend, type SuiviDesSeances } from './part-vendue-en-seance';

const mois = (suivi: SuiviDesSeances, presenteM3: number, venduM3: number) => fermerLeMoisDesSeances(noterUneSeance(suivi, { presenteM3, venduM3 }));

describe('la part des lots présentés qui se vend', () => {
  it('le premier mois, rien n’est mesuré : tout compte', () => {
    expect(partDesLotsPresentesQuiSeVend([])).toBe(1);
    expect(partDesLotsPresentesQuiSeVend(noterUneSeance(fermerLeMoisDesSeances(undefined), { presenteM3: 100, venduM3: 0 }).passes)).toBe(1);
  });

  it('un rapport des sommes, pas une moyenne des parts ; un mois sans séance ne compte pas', () => {
    const suivi = [[1_000, 900], [100, 0], [0, 0]].reduce((s, [presente, vendu]) => mois(s, presente, vendu), fermerLeMoisDesSeances(undefined));
    expect(partDesLotsPresentesQuiSeVend(suivi.passes)).toBeCloseTo(900 / 1_100, 9);
  });

  it('les six derniers mois seulement', () => {
    let suivi = mois(fermerLeMoisDesSeances(undefined), 100, 0);
    for (let m = 0; m < 6; m++) suivi = mois(suivi, 100, 100);
    expect(partDesLotsPresentesQuiSeVend(suivi.passes)).toBe(1);
  });
});
