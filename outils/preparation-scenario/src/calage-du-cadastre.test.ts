import { expect, it } from 'vitest';
import { defautsB5, genererBassinCale } from './generateur';
import { petiteRegion } from './region-d-essai';

it('avec la correction du tirage, le banc B5 passe en entier, déciles du vrai cadastre compris (D-0229 C2)', () => {
  const r = petiteRegion('occitanie');
  const essai = genererBassinCale(r.generateur, r.reperes, r.tolerances, 1, 3);
  expect(defautsB5(essai.bassin, r.reperes, r.tolerances, r.generateur.decilesCadastreHa)).toEqual([]);
}, 240_000);
