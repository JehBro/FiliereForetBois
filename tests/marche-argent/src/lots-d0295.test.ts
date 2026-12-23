/** Une coupe se vend en lots de 1 000 m³ au plus (D-0295 P1). Paramètres 2026-12-23.26. */
import { describe, expect, it } from 'vitest';
import { Marche } from './branchement';

const somme = (lot: Record<string, number>) => Object.values(lot).reduce((a, b) => a + b, 0);

describe('Lots d’une coupe [D-0295 P1]', () => {
  const coupe = { 'chene/Q1': 500, 'chene/Q2': 1_000, 'hetre/Q3': 1_000 }; // 2 500 m³

  it('une coupe de 2 500 m³ donne 3 lots de 1 000 m³ au plus', () => {
    const lots = Marche.lotsDUneCoupe(coupe, 1_000);
    expect(lots).toHaveLength(3);
    for (const lot of lots) expect(somme(lot)).toBeLessThanOrEqual(1_000 + 1e-9);
  });

  it('les lots d’une coupe font tous le même volume : 2 500 m³ donnent 3 lots d’environ 833 m³ (précision de D-0295)', () => {
    for (const lot of Marche.lotsDUneCoupe(coupe, 1_000)) expect(somme(lot)).toBeCloseTo(2_500 / 3, 6);
  });

  it('la coupe reste entière : la somme des lots redonne la coupe', () => {
    const lots = Marche.lotsDUneCoupe(coupe, 1_000);
    for (const cle of Object.keys(coupe)) {
      expect(lots.reduce((t, lot) => t + (lot[cle] ?? 0), 0)).toBeCloseTo(coupe[cle as keyof typeof coupe], 9);
    }
  });

  it('chaque lot garde les essences et les qualités en proportion', () => {
    for (const lot of Marche.lotsDUneCoupe(coupe, 1_000)) {
      expect(lot['chene/Q1'] / somme(lot)).toBeCloseTo(0.2, 9);
      expect(lot['hetre/Q3'] / somme(lot)).toBeCloseTo(0.4, 9);
    }
  });

  it('une coupe de 1 000 m³ ou moins reste un seul lot', () => {
    expect(Marche.lotsDUneCoupe({ 'epicea/choix_1': 1_000 }, 1_000)).toHaveLength(1);
    expect(Marche.lotsDUneCoupe({ 'epicea/choix_1': 300 }, 1_000)).toHaveLength(1);
  });
});
