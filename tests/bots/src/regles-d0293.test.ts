/** Besoin d'argent et dégagement selon le propriétaire (D-0293 P6, P11). */
import { describe, expect, it } from 'vitest';
import { Coupes, Limites } from './branchement';

describe('Besoin d’argent personnel [D-0293 P6]', () => {
  it('urgence au maximum du début du besoin jusqu’à la prochaine vente', () => {
    expect(Limites.urgenceBesoinDArgent(100, 100, 160)).toBe(1);
    expect(Limites.urgenceBesoinDArgent(159, 100, 160)).toBe(1);
    expect(Limites.urgenceBesoinDArgent(160, 100, 160)).toBe(0);
  });
});

describe('Qui paie le dégagement [D-0293 P11]', () => {
  it('A3, A4 et forêts publiques paient ; A1 et A2 acceptent le retard', () => {
    expect(Coupes.payeLeDegagement('A1')).toBe(false);
    expect(Coupes.payeLeDegagement('A2')).toBe(false);
    expect(Coupes.payeLeDegagement('A3')).toBe(true);
    expect(Coupes.payeLeDegagement('A4')).toBe(true);
    expect(Coupes.payeLeDegagement('publique')).toBe(true);
  });
});
