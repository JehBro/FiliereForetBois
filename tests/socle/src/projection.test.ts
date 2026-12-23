/**
 * Projections des écrans (D-0265, D-0267) : [PROPOSITION ARCHITECTURE] ARCHITECTURE §5.5 (PR #32).
 * La projection est pure : même entrée, même série ; elle ne touche ni à la vue ni à l'état du hasard.
 */
import { describe, expect, it } from 'vitest';
import { Projection } from './branchement';

const vue = () => ({
  jour: 400,
  hasard: { graine: 42, tirages: 17 },
  parcelles: [{ id: 'p1', type: 'futaie_reguliere_resineuse', age: 30, volumeM3ParHa: 250, surfaceHa: 4 }],
});

describe('Projection pure [PROPOSITION ARCHITECTURE §5.5]', () => {
  it('deux projections identiques donnent la même série', () => {
    const a = Projection.projeter(vue(), 'p1', 10, { eclaircie: 'aucune' });
    const b = Projection.projeter(vue(), 'p1', 10, { eclaircie: 'aucune' });
    expect(a).toEqual(b);
  });

  it('une projection ne modifie ni la vue ni l’état du hasard', () => {
    const v = vue();
    const avant = structuredClone(v);
    Projection.projeter(v, 'p1', 10, { eclaircie: 'aucune' });
    expect(v).toEqual(avant);
    expect(v.hasard).toEqual({ graine: 42, tirages: 17 });
  });
});
