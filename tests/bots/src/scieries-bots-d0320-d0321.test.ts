/** Marges passées, jugement à l'anniversaire, nombre de scieries, part venue de l'extérieur (D-0320, D-0321). Paramètres 2026-12-24.50. */
import { describe, expect, it } from 'vitest';
import { BancB6, DepartDuBassin, VieDesScieriesBots } from './branchement';

describe('Marges passées des scieries de départ [D-0320 P2]', () => {
  it('trois ans de marges', () => {
    expect(VieDesScieriesBots.margesPasseesDeDepart(1_000_000, [0.1, 0.5, 0.9], 0.5)).toHaveLength(3);
  });

  it('tirées autour de la marge de départ, à ± 50 % [précision]', () => {
    const marges = VieDesScieriesBots.margesPasseesDeDepart(1_000_000, [0, 0.5, 1], 0.5);
    expect(marges[0]).toBeCloseTo(500_000, 6);
    expect(marges[1]).toBeCloseTo(1_000_000, 6);
    expect(marges[2]).toBeCloseTo(1_500_000, 6);
  });

  it('chaque scierie est jugée à sa propre date anniversaire', () => {
    expect(VieDesScieriesBots.estJourDeJugement({ mois: 4, jour: 12 }, { mois: 4, jour: 12 })).toBe(true);
    expect(VieDesScieriesBots.estJourDeJugement({ mois: 4, jour: 12 }, { mois: 1, jour: 1 })).toBe(false);
  });
});

describe('Nombre de scieries du bassin [D-0320 P4]', () => {
  it('Centre-Val de Loire : 4 scieries prévues, la capacité n’en porte que 3', () => {
    expect(DepartDuBassin.nombreDeScieriesDuBassin(4, 13_800, 4_000)).toBe(3);
  });

  it('sinon le nombre de D-0280 est gardé', () => {
    expect(DepartDuBassin.nombreDeScieriesDuBassin(9, 94_800, 4_000)).toBe(9);
  });
});

describe('Part du bois scié venue de l’extérieur [D-0321 P6]', () => {
  it('repère affiché : 20 000 m³ sur 80 000 → 25 %', () => {
    expect(BancB6.partDuBoisVenuDeLExterieur(20_000, 80_000)).toBeCloseTo(0.25, 9);
  });
});

describe('Préparer la période humide [D-0332 P5]', () => {
  it('cible avant l’hiver : + consommation × durée moyenne × part des achats bloquables', () => {
    // Bornes inventées : les vraies sont privées. 200 m³/j × 40 j × 0,4 = 3 200 m³ de plus
    expect(VieDesScieriesBots.cibleDeStockAvantLHiver(6_000, 200, [20, 60], 0.4)).toBeCloseTo(9_200, 9);
  });

  it('le bois bloqué ne compte pas comme disponible', () => {
    expect(VieDesScieriesBots.stockDisponible(9_000, 2_500)).toBe(6_500);
  });
});

describe('Part du bois d’industrie et d’énergie dans la récolte, affichée au banc B6 [D-0359 P4, D-0360 P4]', () => {
  const reperes = { nouvelle_aquitaine: 0.53, grand_est: 0.59, centre_val_de_loire: 0.63, occitanie: 0.48, bourgogne_franche_comte: 0.41, auvergne_rhone_alpes: 0.28 };

  it('la part mesurée, à côté du repère Agreste 2022 de la région', () => {
    const r = BancB6.partDuBoisDIndustrieEtDEnergieDansLaRecolte(45_000, 100_000, 'nouvelle_aquitaine', reperes);
    expect(r.part).toBeCloseTo(0.45, 9);
    expect(r.repere).toBe(0.53);
  });
});
