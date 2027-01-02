/** Prévision des ventes, option C (D-0393, R-108). */
import { describe, expect, it } from 'vitest';
import { Transformation } from './branchement';

describe('Part des lots présentés qui se vend [D-0393 P2]', () => {
  it('rapport des sommes : (840 + 0) ÷ (1 000 + 100) et non la moyenne des parts', () => {
    const mois = [
      { presenteM3: 1_000, venduM3: 840 },
      { presenteM3: 100, venduM3: 0 },
    ];
    expect(Transformation.partDesLotsPresentesQuiSeVend(mois)).toBeCloseTo(840 / 1_100, 9);
  });

  it('seuls les 6 derniers mois comptent', () => {
    const ancien = { presenteM3: 1_000, venduM3: 1_000 };
    const recent = { presenteM3: 1_000, venduM3: 840 };
    expect(Transformation.partDesLotsPresentesQuiSeVend([ancien, ...Array(6).fill(recent)])).toBeCloseTo(0.84, 9);
  });

  it('partie de moins de 6 mois : les mois disponibles', () => {
    expect(Transformation.partDesLotsPresentesQuiSeVend([{ presenteM3: 500, venduM3: 400 }])).toBeCloseTo(0.8, 9);
  });

  it('premier mois, sans historique : tout lot présenté compte [D-0393, précision]', () => {
    expect(Transformation.partDesLotsPresentesQuiSeVend([])).toBe(1);
  });
});
