/** Plafond propre à l'unité et effet de la fertilité (D-0284 P1, P2). Paramètres 2026-12-23.15. */
import { describe, expect, it } from 'vitest';
import { Croissance } from './branchement';

describe('Plafond du sur-pied propre à l’unité [D-0284 P1, amende D-0124]', () => {
  it('courbe × facteur de densité maximale × fertilité : 300 × 1,42 × 1,1 = 468,6 m³/ha (résineux de plantation)', () => {
    expect(Croissance.plafondDeLUnite(300, 1.42, 1.1, 200)).toBeCloseTo(468.6, 9);
  });

  it('jamais sous le volume de départ de l’unité', () => {
    expect(Croissance.plafondDeLUnite(300, 1.42, 1.1, 520)).toBe(520);
  });
});

describe('Croissance selon la fertilité [D-0284 P2]', () => {
  it('indice de fertilité à la puissance du type : 1,2 ^ 1,8 ≈ 1,389', () => {
    expect(Croissance.multiplicateurDeCroissance(1.2, 1.8)).toBeCloseTo(1.2 ** 1.8, 9);
  });

  it('une station moyenne (indice 1) ne change rien, quel que soit l’exposant', () => {
    expect(Croissance.multiplicateurDeCroissance(1, 2.4)).toBe(1);
  });

  it('une station pauvre ralentit d’autant plus que l’exposant est fort', () => {
    expect(Croissance.multiplicateurDeCroissance(0.8, 2.4)).toBeLessThan(Croissance.multiplicateurDeCroissance(0.8, 1.1));
  });
});
