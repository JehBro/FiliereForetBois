/** Équipes de départ des ETF (D-0288 P8). Paramètres 2026-12-23.17. */
import { describe, expect, it } from 'vitest';
import { ChantiersETF } from './branchement';

describe('Équipes de départ des ETF [D-0288 P8]', () => {
  it('une équipe par ETF, puis une de plus à tour de rôle jusqu’à la récolte de référence + 20 %', () => {
    // 3 ETF, 10 000 m³ par équipe, récolte 40 000 → besoin 48 000 → 5 équipes : 2, 2, 1
    expect(ChantiersETF.equipesDeDepart(3, 10_000, 40_000, 0.2)).toEqual([2, 2, 1]);
  });

  it('au moins une équipe par ETF, même si la récolte est faible', () => {
    expect(ChantiersETF.equipesDeDepart(4, 10_000, 5_000, 0.2)).toEqual([1, 1, 1, 1]);
  });
});
