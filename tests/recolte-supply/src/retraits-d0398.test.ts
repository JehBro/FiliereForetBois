/** Part du bois retiré de la vente dans la prévision (D-0398, R-111). */
import { describe, expect, it } from 'vitest';
import { Transformation } from './branchement';

describe('Part du bois retiré de la vente [D-0398 P1]', () => {
  it('rapport des sommes : (100 + 0) ÷ (1 000 + 250)', () => {
    const mois = [
      { presenteM3: 1_000, retireM3: 100 },
      { presenteM3: 250, retireM3: 0 },
    ];
    expect(Transformation.partDuBoisRetireDeLaVente(mois)).toBeCloseTo(100 / 1_250, 9);
  });

  it('seuls les 6 derniers mois comptent', () => {
    const ancien = { presenteM3: 1_000, retireM3: 1_000 };
    const recent = { presenteM3: 1_000, retireM3: 200 };
    expect(Transformation.partDuBoisRetireDeLaVente([ancien, ...Array(6).fill(recent)])).toBeCloseTo(0.2, 9);
  });

  it('premier mois, sans historique : la part vaut 1, comme les deux autres', () => {
    expect(Transformation.partDuBoisRetireDeLaVente([])).toBe(1);
  });
});
