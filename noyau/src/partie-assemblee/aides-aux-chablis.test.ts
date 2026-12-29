import { describe, expect, it } from 'vitest';
import { creerAidesAuxChablis } from './aides-aux-chablis';
import type { Monde } from './monde';

const TEMPETE = 1_000;
const DEUX_ANS = 730;
const P = {
  version: 'essai',
  valeurs: { aide_transport_chablis: { distance_min_km: 150, distance_plafond_km: 600, montant_plafond_eur_t: 15 }, aide_rupture_charge_chablis: 5, duree_aides_chablis_ans: 2 },
};
const monde = (scenario?: object) => ({ scenario, essences: { pin: { densiteKgM3: 800 } } }) as unknown as Monde;
const enScenario = creerAidesAuxChablis(() => monde({ tempete: { le: TEMPETE } }), P);

describe('l\'aide au transport du bois couché (D-0369 P3)', () => {
  it('paie le trajet et la rupture de charge, au poids du bois', () => {
    // 300 km : (7,50 + 5) €/t × 0,8 t/m³.
    expect(enScenario.jusquAuPortM3('pin', TEMPETE, 300, TEMPETE)).toBe(1_000);
  });

  it('s\'arrête deux ans après la tempête, jour pour jour', () => {
    expect(enScenario.jusquAuPortM3('pin', TEMPETE, 300, TEMPETE + DEUX_ANS - 1)).toBe(1_000);
    expect(enScenario.jusquAuPortM3('pin', TEMPETE, 300, TEMPETE + DEUX_ANS)).toBe(0);
  });

  it('ne va qu\'au bois couché par la tempête du scénario', () => {
    expect(enScenario.jusquAuPortM3('pin', undefined, 300, TEMPETE + 1)).toBe(0);
    expect(enScenario.jusquAuPortM3('pin', TEMPETE - 1, 300, TEMPETE + 1)).toBe(0);
    expect(creerAidesAuxChablis(() => monde(), P).jusquAuPortM3('pin', undefined, 300, TEMPETE)).toBe(0);
  });
});
