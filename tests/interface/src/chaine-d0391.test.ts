/** Vue « Chaîne » (D-0391, R-106). Indicatif pour l'interface (D-0185). */
import { describe, expect, it } from 'vitest';
import { Interface } from './branchement';

describe('Vue « Chaîne » [D-0391 P2]', () => {
  it('jours de sciage couverts à la cadence normale : 6 000 m³ à 300 m³ par jour → 20 jours', () => {
    expect(Interface.joursDeSciageCouverts(6_000, 300)).toBeCloseTo(20, 9);
  });

  it('rupture prévue avec le seul bois acquis : 3 000 m³ pour 1 000 m³ par semaine → semaine 4', () => {
    expect(Interface.semaineDeRupture(3_000, Array(13).fill(1_000), 13)).toBe(4);
  });

  it('pas de rupture dans les 13 semaines → rien', () => {
    expect(Interface.semaineDeRupture(20_000, Array(13).fill(1_000), 13)).toBeNull();
  });

  it('parc saturé : du bois attend dehors et aucun lot ne peut entrer', () => {
    expect(Interface.parcSature(500, false)).toBe(true);
    expect(Interface.parcSature(500, true)).toBe(false);
    expect(Interface.parcSature(0, false)).toBe(false);
  });
});
