/** Bois menacé et report des coupes (D-0337 P2, P5). Paramètres 2026-12-28.5. */
import { describe, expect, it } from 'vitest';
import { Coupes, Limites } from './branchement';

describe('Limite du bois menacé [D-0337 P2]', () => {
  it('sa valeur après dégradation, même très sous l’estimation : pas de plancher', () => {
    expect(Limites.limiteDuBoisMenace(30_000, false)).toBe(30_000);
  });

  it('zéro s’il sera perdu', () => {
    expect(Limites.limiteDuBoisMenace(30_000, true)).toBe(0);
  });
});

describe('Report des coupes tant que des lots sont invendus [D-0337 P5]', () => {
  it('sans lot invendu, la nouvelle coupe est mise en vente', () => {
    expect(Coupes.metEnVenteUneNouvelleCoupe(0, false)).toBe(true);
  });

  it('avec des lots invendus, elle est reportée', () => {
    expect(Coupes.metEnVenteUneNouvelleCoupe(1, false)).toBe(false);
  });

  it('le bois menacé est toujours mis en vente', () => {
    expect(Coupes.metEnVenteUneNouvelleCoupe(3, true)).toBe(true);
  });
});
