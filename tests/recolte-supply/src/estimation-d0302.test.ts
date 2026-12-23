/** Estimation des bots acheteurs sans expertise (D-0302). */
import { describe, expect, it } from 'vitest';
import { Estimation } from './branchement';

describe('Estimation sans expertise [D-0302]', () => {
  it('avec expertise, l’erreur résiduelle de D-0205', () => {
    expect(Estimation.ecartTypeDEstimation(0.1, true)).toBe(0.1);
  });

  it('sans expertise, une erreur plus large', () => {
    expect(Estimation.ecartTypeDEstimation(0.1, false)).toBeGreaterThan(0.1);
  });
});
