// Tests du développeur pour l'argent, en plus des tests du registre (tests/socle).
import { describe, expect, it } from 'vitest';
import { additionner, centimes, soustraire } from './argent';

describe('argent : dépassements', () => {
  it('refuse une somme qui ne serait plus exacte', () => {
    expect(() => additionner(Number.MAX_SAFE_INTEGER, 1)).toThrow(RangeError);
  });

  it('refuse une différence qui ne serait plus exacte', () => {
    expect(() => soustraire(-Number.MAX_SAFE_INTEGER, 1)).toThrow(RangeError);
  });

  it('refuse un opérande qui n\'est pas un montant', () => {
    expect(() => additionner(10.5, 1)).toThrow(RangeError);
  });

  it('accepte zéro', () => {
    expect(centimes(0)).toBe(0);
  });
});
