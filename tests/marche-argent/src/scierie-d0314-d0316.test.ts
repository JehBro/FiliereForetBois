/** Posséder une scierie : crédit de trésorerie, âge des lignes, entretien, enchères (D-0314 à D-0316). Paramètres 2026-12-24.42. */
import { describe, expect, it } from 'vitest';
import { Actifs, Economie } from './branchement';
import { euros } from './fixtures';

describe('Crédit de trésorerie d’un acheteur de scierie [D-0314]', () => {
  it('2 mois d’achats de bois : 150 000 € par mois → 300 000 €', () => {
    expect(Economie.creditDeTresorerieScierie(euros(150_000), 2)).toBe(euros(300_000));
  });
});

describe('Âge des lignes au premier jour [D-0315]', () => {
  it('grande canter : de 0 à 15 ans', () => {
    expect(Actifs.ageDeDepartDUneLigne([[1, 0, 15]], 0.3, 0)).toBe(0);
    expect(Actifs.ageDeDepartDUneLigne([[1, 0, 15]], 0.3, 0.5)).toBeCloseTo(7.5, 9);
  });

  it('petite ruban : 75 % de 5 à 25 ans, 25 % de 25 à 60 ans', () => {
    const tranches: [number, number, number][] = [[0.75, 5, 25], [0.25, 25, 60]];
    const jeune = Actifs.ageDeDepartDUneLigne(tranches, 0.5, 0.5);
    expect(jeune).toBeGreaterThanOrEqual(5);
    expect(jeune).toBeLessThanOrEqual(25);
    const vieille = Actifs.ageDeDepartDUneLigne(tranches, 0.9, 0.5);
    expect(vieille).toBeGreaterThanOrEqual(25);
    expect(vieille).toBeLessThanOrEqual(60);
  });
});

describe('Entretien d’une ligne vieillissante [D-0315]', () => {
  it('jamais plus du double de l’entretien normal', () => {
    // 20 ans au-delà de 5 ans d'amortissement × 10 % = + 200 %, plafonné à + 100 %
    expect(Actifs.entretienAvecLAge(euros(1_000), 5, 25, 0.1, 1)).toBe(euros(2_000));
  });
});

describe('Enchères d’une scierie saisie [D-0315]', () => {
  it('la meilleure offre gagne, sans mise à prix ; le reste de la dette reste dû', () => {
    const r = Economie.encheresDUneScierieSaisie(
      [{ acheteur: 'bot-1', montant: euros(300_000) }, { acheteur: 'joueur-2', montant: euros(350_000) }],
      euros(500_000),
      0.3,
      euros(600_000),
    );
    expect(r).toEqual({ acheteur: 'joueur-2', prix: euros(350_000), resteDu: euros(250_000), surplusAuProprietaire: 0 });
  });

  it('sans offre, l’acheteur d’occasion la prend à valeur comptable × (1 − décote)', () => {
    const r = Economie.encheresDUneScierieSaisie([], euros(500_000), 0.3, euros(600_000));
    expect(r.acheteur).toBe('acheteur_d_occasion');
    expect(r.prix).toBe(euros(350_000));
    expect(r.resteDu).toBe(euros(250_000));
    expect(r.surplusAuProprietaire).toBe(0);
  });

  it('si la meilleure offre dépasse la dette, le surplus revient au propriétaire saisi', () => {
    const r = Economie.encheresDUneScierieSaisie([{ acheteur: 'bot-1', montant: euros(700_000) }], euros(500_000), 0.3, euros(600_000));
    expect(r.resteDu).toBe(0);
    expect(r.surplusAuProprietaire).toBe(euros(100_000));
  });
});

describe('Cadence d’une ligne vieillissante [D-0316 P1]', () => {
  it('1 % de moins par an au-delà de 10 ans d’amortissement', () => {
    expect(Actifs.partDeCadenceAvecLAge(10, 8, 0.01, 0.3)).toBe(1);
    expect(Actifs.partDeCadenceAvecLAge(10, 15, 0.01, 0.3)).toBeCloseTo(0.95, 9);
  });

  it('jamais moins de 70 % de la cadence normale', () => {
    expect(Actifs.partDeCadenceAvecLAge(10, 60, 0.01, 0.3)).toBeCloseTo(0.7, 9);
  });
});

describe('Enchères d’une forêt saisie [D-0316 P2]', () => {
  it('la meilleure offre gagne ; le surplus va au propriétaire saisi', () => {
    const r = Economie.encheresDUneForetSaisie(
      [{ acheteur: 'bot-1', montant: euros(90_000) }, { acheteur: 'joueur-2', montant: euros(120_000) }],
      euros(100_000),
    );
    expect(r).toEqual({ issue: 'vendue', acheteur: 'joueur-2', prix: euros(120_000), resteDu: 0, surplusAuProprietaire: euros(20_000) });
  });

  it('si l’offre ne couvre pas la dette, le reste est toujours dû', () => {
    const r = Economie.encheresDUneForetSaisie([{ acheteur: 'bot-1', montant: euros(60_000) }], euros(100_000));
    expect(r).toEqual({ issue: 'vendue', acheteur: 'bot-1', prix: euros(60_000), resteDu: euros(40_000), surplusAuProprietaire: 0 });
  });

  it('sans offre, la forêt passe au marché des forêts', () => {
    expect(Economie.encheresDUneForetSaisie([], euros(100_000))).toEqual({ issue: 'marche_des_forets' });
  });
});
