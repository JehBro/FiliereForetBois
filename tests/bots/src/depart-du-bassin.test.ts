/** État de départ des bots du bassin (D-0285 P5, P6). Paramètres 2026-12-23.16. */
import { describe, expect, it } from 'vitest';
import { DepartDuBassin } from './branchement';

describe('Trésorerie et stocks de départ [D-0285 P5]', () => {
  it('un bot démarre avec 6 mois de charges', () => {
    expect(DepartDuBassin.tresorerieDeDepartDuBot(1_000_000)).toBe(6_000_000);
  });

  it('une scierie démarre avec 30 jours de consommation : parc plein, le reste en bord de route', () => {
    expect(DepartDuBassin.stockDeDepartDeLaScierie(200, 4_000)).toEqual({ parcM3: 4_000, bordDeRouteM3: 2_000 });
  });

  it('si le parc suffit, rien en bord de route', () => {
    expect(DepartDuBassin.stockDeDepartDeLaScierie(100, 5_000)).toEqual({ parcM3: 3_000, bordDeRouteM3: 0 });
  });
});

describe('Scieries bots de départ [D-0285 P6]', () => {
  const capacites = { grande: 300_000, moyenne: 60_000, petite: 8_000 };
  const capacite = (l: string[]) => l.reduce((s, t) => s + capacites[t as keyof typeof capacites], 0);

  it('une grande ligne au plus par bassin, même si la consommation en demanderait deux', () => {
    const l = DepartDuBassin.scieriesBotsDeDepart(900_000, capacites);
    expect(l.filter((t) => t === 'grande').length).toBeLessThanOrEqual(1);
  });

  it('on ajoute des scieries jusqu’à atteindre la consommation du bassin, sans en ajouter une de trop', () => {
    for (const conso of [50_000, 400_000, 900_000]) {
      const l = DepartDuBassin.scieriesBotsDeDepart(conso, capacites);
      expect(capacite(l)).toBeGreaterThanOrEqual(conso);
      expect(capacite(l.slice(0, -1))).toBeLessThan(conso);
    }
  });
});
