import { describe, expect, it } from 'vitest';
import { tientSaContreProposition } from './gre-a-gre';

describe('la contre-proposition d’un vendeur', () => {
  const faite = { jour: 10, contreProposition: 500 };
  const DELAI = 30;

  it('tient quelques semaines, à ce prix ou au-dessus', () => {
    expect(tientSaContreProposition(500, faite, 11, DELAI)).toBe(true);
    expect(tientSaContreProposition(600, faite, 39, DELAI)).toBe(true);
    expect(tientSaContreProposition(499, faite, 11, DELAI)).toBe(false);
    expect(tientSaContreProposition(500, faite, 40, DELAI)).toBe(false);
  });

  it('n’existe pas sans échange, ni après un refus', () => {
    expect(tientSaContreProposition(500, undefined, 11, DELAI)).toBe(false);
    expect(tientSaContreProposition(500, { jour: 10, contreProposition: null }, 11, DELAI)).toBe(false);
  });
});
