// Tests du développeur pour l'effet année, en plus des tests du registre (tests/foret).
import { describe, expect, it } from 'vitest';
import { effetAnnee } from './climat';

describe('effet année [D-0200]', () => {
  it('reste dans les bornes de 6 écarts-types', () => {
    for (let annee = 1; annee <= 5000; annee++) {
      expect(Math.abs(effetAnnee(3, 'R1', annee, 0.08) - 1)).toBeLessThanOrEqual(0.48);
    }
  });

  it('refuse un écart négatif', () => {
    expect(() => effetAnnee(3, 'R1', 1, -0.01)).toThrow(RangeError);
  });

  // D-0136 : à retrouver à l'identique dans tous les moteurs. Calculé sous Node 22.
  it('valeur de référence', () => {
    expect(effetAnnee(7, 'R1', 12, 0.08)).toBe(VALEUR_DE_REFERENCE);
  });
});

const VALEUR_DE_REFERENCE = 0.8710356503538788;
