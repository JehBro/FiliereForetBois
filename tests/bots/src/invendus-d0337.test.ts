/** Bois menacé et report des coupes (D-0337 P2, P5, D-0343 P3). Paramètres 2026-12-28.5. */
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

describe('Report des coupes au prorata des invendus [D-0337 P5, D-0343 P3]', () => {
  it('sans lot invendu, rien n’est reporté', () => {
    expect(Coupes.partDesNouvellesCoupesReportee(0, false)).toBe(0);
  });

  it('30 % de lots invendus : 30 % des nouvelles coupes reportées', () => {
    expect(Coupes.partDesNouvellesCoupesReportee(0.3, false)).toBeCloseTo(0.3, 12);
  });

  it('le bois menacé est toujours mis en vente', () => {
    expect(Coupes.partDesNouvellesCoupesReportee(0.5, true)).toBe(0);
  });

  it('forêt publique, A3, A4 : seule l’unité de gestion qui a un invendu reporte', () => {
    expect(Coupes.coupeDeLUniteReportee(true, false)).toBe(true);
    expect(Coupes.coupeDeLUniteReportee(false, false)).toBe(false);
    expect(Coupes.coupeDeLUniteReportee(true, true)).toBe(false);
  });
});

describe('Plancher du vendeur que rien ne presse [D-0346 P2]', () => {
  it('jamais sous 70 % de l’indice, même si les offres reçues sont plus basses', () => {
    expect(Limites.limiteBorneeParLePlancher(5_000, 10_000, 0.3, false)).toBe(7_000);
  });

  it('au-dessus du plancher, sa limite reste la sienne', () => {
    expect(Limites.limiteBorneeParLePlancher(9_000, 10_000, 0.3, false)).toBe(9_000);
  });

  it('le bois menacé n’a pas ce plancher', () => {
    expect(Limites.limiteBorneeParLePlancher(5_000, 10_000, 0.3, true)).toBe(5_000);
  });
});
