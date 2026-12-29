/** Scieries bots : cadence, stocks, salariés, capacité du bassin (D-0317 à D-0319). Paramètres 2026-12-24.47. */
import { describe, expect, it } from 'vitest';
import { BancB6, DepartDuBassin, VieDesScieriesBots } from './branchement';

describe('Hausse de cadence quand les prix montent [D-0317 P2 b] [EN ATTENTE Q-0334]', () => {
  it('aucune hausse tant que le prix de vente ne dépasse pas le prix de départ', () => {
    expect(VieDesScieriesBots.hausseDeCadence(20_000, 20_000, 0.25)).toBe(0);
    expect(VieDesScieriesBots.hausseDeCadence(18_000, 20_000, 0.25)).toBe(0);
  });

  it('jamais plus de 25 %', () => {
    expect(VieDesScieriesBots.hausseDeCadence(40_000, 20_000, 0.25)).toBeCloseTo(0.25, 9);
  });

  it('[précision] prix 10 % au-dessus du départ → cadence + 10 %', () => {
    expect(VieDesScieriesBots.hausseDeCadence(22_000, 20_000, 0.25)).toBeCloseTo(0.1, 9);
  });
});

describe('Stock au-dessus du stock cible [D-0317 P4]', () => {
  const lots = [
    { id: 'coupe-1', ou: 'coupe_en_foret' as const },
    { id: 'lot-parc', ou: 'parc_a_grumes' as const },
  ];

  it('les coupes en forêt peuvent être revendues, jamais le bois arrivé au parc', () => {
    const r = VieDesScieriesBots.reactionAuStock(6_000, 4_000, 1_000, 12_000, lots);
    expect(r.lotsRevendables).toEqual(['coupe-1']);
  });

  it('achats et prévision à 12 mois baissent', () => {
    const r = VieDesScieriesBots.reactionAuStock(6_000, 4_000, 1_000, 12_000, lots);
    expect(r.achatsMensuelsM3).toBeLessThan(1_000);
    expect(r.previsionA12MoisM3).toBeLessThan(12_000);
  });

  it('[précision] baisse au prorata stock cible ÷ stock', () => {
    const r = VieDesScieriesBots.reactionAuStock(8_000, 4_000, 1_000, 12_000, lots);
    expect(r.achatsMensuelsM3).toBeCloseTo(500, 9);
    expect(r.previsionA12MoisM3).toBeCloseTo(6_000, 9);
  });

  it('sous le stock cible, rien ne change et rien n’est revendu', () => {
    expect(VieDesScieriesBots.reactionAuStock(3_000, 4_000, 1_000, 12_000, lots)).toEqual({
      achatsMensuelsM3: 1_000,
      previsionA12MoisM3: 12_000,
      lotsRevendables: [],
    });
  });
});

describe('Salariés d’une ligne [D-0319 P2]', () => {
  // L'effectif réel d'une grande ligne est une valeur privée : ce dépôt public en teste un autre, rond et inventé.
  const salaries = { petite_ruban: 3, moyenne: 11, grande_canter: 40 };

  it('petite ruban : 3 salariés, dont 30 % saisonniers', () => {
    const r = VieDesScieriesBots.salariesDUneLigne('petite_ruban', salaries, 0.3);
    expect(r?.permanents).toBeCloseTo(2.1, 9);
    expect(r?.saisonniers).toBeCloseTo(0.9, 9);
  });

  it('moyenne : 11 salariés permanents', () => {
    expect(VieDesScieriesBots.salariesDUneLigne('moyenne', salaries, 0.3)).toEqual({ permanents: 11, saisonniers: 0 });
  });

  it('grande canter : tous ses salariés sont permanents', () => {
    expect(VieDesScieriesBots.salariesDUneLigne('grande_canter', salaries, 0.3)).toEqual({ permanents: 40, saisonniers: 0 });
  });

  it('pas de valeur tant qu’une table la laisse vide', () => {
    expect(VieDesScieriesBots.salariesDUneLigne('grande_canter', { ...salaries, grande_canter: null }, 0.3)).toBeNull();
  });
});

describe('Capacité de sciage du bassin [D-0318 P1, D-0358 P1]', () => {
  it('production régionale rapportée au bassin, sans marge : 790 000 m³ pour 1 000 000 ha, bassin de 100 000 ha → 79 000 m³', () => {
    expect(DepartDuBassin.productionReelleRapporteeAuBassin(790_000, 1_000_000, 100_000)).toBeCloseTo(79_000, 6);
  });

  it('la combinaison de tailles la plus proche, au-dessus ou au-dessous [D-0358 P1]', () => {
    const c = (n: number, cap: number) => ({ nombreDeScieries: n, capaciteM3: cap });
    expect(DepartDuBassin.combinaisonLaPlusProche(79_000, [c(5, 60_000), c(6, 94_800)], 9)).toBe(1);
    expect(DepartDuBassin.combinaisonLaPlusProche(79_000, [c(5, 70_000), c(6, 94_800)], 9)).toBe(0);
  });

  it('sans dépasser le nombre de scieries prévu par D-0280 [D-0358 précision]', () => {
    const c = (n: number, cap: number) => ({ nombreDeScieries: n, capaciteM3: cap });
    expect(DepartDuBassin.combinaisonLaPlusProche(79_000, [c(5, 60_000), c(10, 80_000)], 9)).toBe(0);
  });
});

describe('Repère de capacité de sciage [D-0318 P3]', () => {
  it('alerte hors de 1 à 1,2 fois la production rapportée au bassin', () => {
    expect(BancB6.alerteCapaciteDeSciage(85_000, 79_000, [1, 1.2])).toBe(false);
    expect(BancB6.alerteCapaciteDeSciage(70_000, 79_000, [1, 1.2])).toBe(true);
    expect(BancB6.alerteCapaciteDeSciage(100_000, 79_000, [1, 1.2])).toBe(true);
  });
});
