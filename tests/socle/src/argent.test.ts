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
