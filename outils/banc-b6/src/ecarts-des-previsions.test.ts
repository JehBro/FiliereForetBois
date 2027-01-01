import { describe, expect, it } from 'vitest';
import { margesMesurees, type PrevisionComparee } from './ecarts-des-previsions';

const prevision = (prevuM3: number[], reelM3: number[]): PrevisionComparee => ({ bassin: 'b', graine: 1, jour: 365, quoi: 'ventes', prevuM3, reelM3 });

describe('la marge des prévisions (D-0390)', () => {
  it('deux prévisions sur trois ne la dépassent pas ; les écarts d’un mois à l’autre se compensent sur le total', () => {
    const marges = margesMesurees([prevision([100, 100], [150, 60]), prevision([100, 100], [90, 120]), prevision([100, 100], [20, 20])]);
    expect(marges.total).toBeCloseTo(0.05, 9);
    expect(marges.mois).toBeCloseTo(0.5, 9);
  });

  it('un mois sans rien de prévu ne compte pas', () => {
    expect(margesMesurees([prevision([0, 100], [10, 110])])).toEqual({ mois: 0.1, total: 0.2 });
  });
});
