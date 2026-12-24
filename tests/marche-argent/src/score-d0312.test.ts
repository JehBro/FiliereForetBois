/** Crédits achetés dans le score (D-0312, D-0115). */
import { describe, expect, it } from 'vitest';
import { Economie } from './branchement';

describe('Parts du score [D-0312]', () => {
  it('sans avantage : les trois parts de D-0115', () => {
    expect(Economie.partsDuScore('sans_avantage')).toEqual(['marche', 'primes', 'filet']);
  });

  it('avec crédits : une 4e part « achetée »', () => {
    expect(Economie.partsDuScore('avec_credits')).toEqual(['marche', 'primes', 'filet', 'achetee']);
  });

  it('les crédits achetés sont exclus de tout classement', () => {
    expect(Economie.montantPourLeClassement({ marche: 1_000_000, primes: 200_000, filet: 50_000, achetee: 5_000_000 })).toBe(1_250_000);
  });
});
