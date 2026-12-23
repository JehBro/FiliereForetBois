/** Charges annexes des ETF et période humide (D-0293 P2, P8). Paramètres 2026-12-23.24. */
import { describe, expect, it } from 'vitest';
import { Recolte } from './branchement';

describe('Entreprises de travaux forestiers [D-0293 P2, P8]', () => {
  it('gazole, assurance et transferts = 12 % du prix du chantier', () => {
    expect(Recolte.chargesAnnexesETF(10_000)).toBeCloseTo(1_200, 9);
  });

  it('la période humide, ce sont les jours du ralentissement d’hiver', () => {
    expect(Recolte.estEnPeriodeHumide(true)).toBe(true);
    expect(Recolte.estEnPeriodeHumide(false)).toBe(false);
  });
});
