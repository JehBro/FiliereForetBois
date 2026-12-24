/** Valeur de consommation nette et élasticités (D-0313). Paramètres 2026-12-24.40. */
import { describe, expect, it } from 'vitest';
import { Forets, Marche } from './branchement';

const euros = (e: number) => e * 100;

describe('Valeur de consommation nette [D-0313 P1]', () => {
  it('recettes − reconstitution aidée à 40 % − frais de vente', () => {
    // 60 000 € − 10 ha × 2 000 € × 0,6 − 5 % × 60 000 € = 60 000 − 12 000 − 3 000
    expect(Forets.valeurDeConsommationNette(euros(60_000), 10, euros(2_000), 0.4, 0.05)).toBe(euros(45_000));
  });
});

describe('Élasticités constantes [D-0313 P4 et sa précision]', () => {
  it('prix des sciages + 10 % : demande × 1,1^(−0,5), soit environ − 5 %', () => {
    expect(Marche.demandeDeSciagesApresPrix(1_000, 110, 100, 0.5)).toBeCloseTo(1_000 * Math.pow(1.1, -0.5), 9);
    expect(Marche.demandeDeSciagesApresPrix(1_000, 90, 100, 0.5)).toBeCloseTo(1_000 * Math.pow(0.9, -0.5), 9);
  });

  it('prix sur pied + 10 % : volume mis en vente × 1,1^0,5, soit environ + 5 %', () => {
    expect(Marche.offreDeCoupesApresPrix(1_000, 110, 100, 0.5)).toBeCloseTo(1_000 * Math.pow(1.1, 0.5), 9);
  });

  it('pas de borne, mais la demande reste positive : prix × 4 → demande divisée par 2', () => {
    expect(Marche.demandeDeSciagesApresPrix(1_000, 400, 100, 0.5)).toBeCloseTo(500, 9);
  });

  it('au prix de départ, rien ne change', () => {
    expect(Marche.demandeDeSciagesApresPrix(1_000, 100, 100, 0.5)).toBeCloseTo(1_000, 9);
    expect(Marche.offreDeCoupesApresPrix(1_000, 100, 100, 0.5)).toBeCloseTo(1_000, 9);
  });
});
