import { describe, expect, it } from 'vitest';
import { Emprises } from './emprises';

describe('emprise des routes', () => {
  it('écarte les arbres du tracé, sur toute sa longueur', () => {
    const emprises = new Emprises({ piste: [10, 10, 910, 610] });
    for (const t of [0, 0.13, 0.5, 0.77, 1]) expect(emprises.couvre(10 + 900 * t, 10 + 600 * t)).toBe(true);
    expect(emprises.couvre(460, 325)).toBe(false);
    expect(emprises.couvre(-30, -10)).toBe(false);
  });
});
