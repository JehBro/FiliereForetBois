/** Estimation des bots acheteurs sans expertise (D-0302). */
import { describe, expect, it } from 'vitest';
import { Estimation } from './branchement';

describe('Estimation sans expertise [D-0302]', () => {
  it('avec expertise, l’erreur résiduelle de D-0205', () => {
    expect(Estimation.ecartTypeDEstimation(0.1, true)).toBe(0.1);
  });

  it('sans expertise, une erreur 1,5 fois plus large (D-0304 P4)', () => {
    expect(Estimation.facteurErreurSansExpertise()).toBe(1.5);
    expect(Estimation.ecartTypeDEstimation(0.1, false)).toBeCloseTo(0.15, 12);
  });
});
