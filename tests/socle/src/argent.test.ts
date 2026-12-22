/**
 * Argent en centimes entiers — D-0136 (R01-10 précisé, exigence E84).
 * Banc B1.
 */
import { describe, expect, it } from 'vitest';
import { Argent } from './branchement';
import { verifierRefus } from './fixtures';

describe('argent : centimes entiers [D-0136]', () => {
  it('accepte un nombre entier de centimes', () => {
    expect(Argent.centimes(123456)).toBe(123456);
  });

  it('accepte un montant négatif (une dette, une perte)', () => {
    expect(Argent.centimes(-500)).toBe(-500);
  });

  // [CONTRAT PROPOSÉ] refuser plutôt qu'arrondir en silence : une fraction de
  // centime signale une erreur de calcul en amont.
  it('refuse une fraction de centime', () => {
    verifierRefus(() => Argent.centimes(10.5));
  });

  it('refuse un nombre trop grand pour rester exact', () => {
    verifierRefus(() => Argent.centimes(Number.MAX_SAFE_INTEGER + 2));
  });

  it('refuse ce qui n\'est pas un nombre fini', () => {
    verifierRefus(() => Argent.centimes(Number.NaN));
    verifierRefus(() => Argent.centimes(Number.POSITIVE_INFINITY));
  });

  it('additionne et soustrait sans aucune perte', () => {
    // 0,10 € + 0,20 € vaut exactement 0,30 €, ce que des euros en nombres
    // à virgule ne garantissent pas (0.1 + 0.2 !== 0.3).
    const dix = Argent.centimes(10);
    const vingt = Argent.centimes(20);
    expect(Argent.additionner(dix, vingt)).toBe(30);
    expect(Argent.soustraire(Argent.additionner(dix, vingt), vingt)).toBe(10);
  });

  it('additionner un million de fois un centime donne un million de centimes', () => {
    let total = Argent.centimes(0);
    const unCentime = Argent.centimes(1);
    for (let i = 0; i < 1_000_000; i++) total = Argent.additionner(total, unCentime);
    expect(total).toBe(1_000_000);
  });
});

describe('taux appliqué à un montant : au centime le plus proche, la moitié vers le haut [D-0204]', () => {
  it('arrondit au centime le plus proche', () => {
    // 1 234,56 € × 0,33 % = 4,074048 € → 4,07 €
    expect(Argent.appliquerTaux(123456, 33)).toBe(407);
    // 1,49 centime → 1 centime
    expect(Argent.appliquerTaux(149, 100)).toBe(1);
  });

  it('une moitié de centime s\'arrondit vers le haut', () => {
    // 3,00 € × 0,50 % = 1,5 centime → 2 centimes
    expect(Argent.appliquerTaux(300, 50)).toBe(2);
    // 10,00 € × 0,25 % = 2,5 centimes → 3 centimes
    expect(Argent.appliquerTaux(1000, 25)).toBe(3);
  });

  it('un montant négatif sur un demi-centime s\'arrondit en s\'éloignant de zéro [D-0228 S1]', () => {
    // −3,00 € × 0,50 % = −1,5 centime → −2 centimes
    expect(Argent.appliquerTaux(-300, 50)).toBe(-2);
    // −10,00 € × 0,25 % = −2,5 centimes → −3 centimes
    expect(Argent.appliquerTaux(-1000, 25)).toBe(-3);
  });

  it('la règle est symétrique : le négatif d\'un montant donne le négatif du résultat [D-0228 S1]', () => {
    for (const [montant, taux] of [[300, 50], [1000, 25], [123456, 33], [149, 100], [815, 50]]) {
      expect(Argent.appliquerTaux(-montant, taux)).toBe(-Argent.appliquerTaux(montant, taux));
    }
  });

  it('moins d\'un demi-centime donne zéro', () => {
    expect(Argent.appliquerTaux(100, 25)).toBe(0);
  });

  it('un résultat exact n\'est pas touché', () => {
    expect(Argent.appliquerTaux(1_000_000, 50)).toBe(5_000);
  });

  it('le résultat est toujours un entier de centimes [D-0136]', () => {
    for (const montant of [1, 7, 99, 12_345, 987_654_321]) {
      expect(Number.isInteger(Argent.appliquerTaux(montant, 33))).toBe(true);
    }
  });
});
