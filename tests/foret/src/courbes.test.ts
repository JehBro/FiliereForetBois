/**
 * Courbes par âge `A × (1 − exp(−k × t))^c` — R03-05, D-0109, D-0110, D-0021.
 * Le noyau calcule l'exponentielle avec sa propre fonction (D-0136) : on
 * compare à la formule à TOLERANCE_M3 près.
 */
import { describe, expect, it } from 'vitest';
import { Croissance } from './branchement';
import { courbeAttendue, LOIS_CHENES_DE_TEST, m3, TOLERANCE_M3 } from './fixtures';

const V = LOIS_CHENES_DE_TEST.courbeSurPied;

describe('courbes par âge [R03-05, D-0109]', () => {
  it('vaut zéro à l\'âge zéro', () => {
    expect(m3(Croissance.volumeCourbe(V, 0))).toBeCloseTo(0, 2);
  });

  for (const age of [5, 20, 60, 120, 250]) {
    it(`suit la formule à ${age} ans`, () => {
      expect(Math.abs(m3(Croissance.volumeCourbe(V, age)) - courbeAttendue(V, age))).toBeLessThanOrEqual(TOLERANCE_M3);
    });
  }

  it('ne décroît jamais avec l\'âge', () => {
    let precedent = 0;
    for (let age = 0; age <= 300; age += 3) {
      const volume = m3(Croissance.volumeCourbe(V, age));
      expect(volume).toBeGreaterThanOrEqual(precedent);
      precedent = volume;
    }
  });

  it('tend vers A aux très grands âges', () => {
    expect(m3(Croissance.volumeCourbe(V, 2000))).toBeCloseTo(V.A, 0);
  });
});
