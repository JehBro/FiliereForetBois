import { describe, expect, it } from 'vitest';
import { creerAidesAuxChablis } from './aides-aux-chablis';
import type { Monde } from './monde';

const TEMPETE = 1_000;
const OUVERTURE = 1_036;
const DEUX_ANS = 730;
const P = {
  version: 'essai',
  valeurs: { aide_transport_chablis: { distance_min_km: 150, distance_plafond_km: 600, montant_plafond_eur_t: 15 }, aide_rupture_charge_chablis: 5, duree_aides_chablis_ans: 2, taux_aide_stockage_chablis: 0.5, plafond_aide_stockage_chablis_t: 12 },
};
const monde = (scenario?: object) => ({ scenario, essences: { pin: { densiteKgM3: 800 } } }) as unknown as Monde;
const enScenario = creerAidesAuxChablis(() => monde({ nom: 'klaus', tempete: { le: TEMPETE }, aidesLe: OUVERTURE, fichier: { essenceDeReference: 'pin' } }), P);

describe('l\'aide au transport du bois couché (D-0369 P3)', () => {
  it('paie le trajet et la rupture de charge, au poids du bois', () => {
    // 300 km : (7,50 + 5) €/t × 0,8 t/m³.
    expect(enScenario.jusquAuPortM3({ essence: 'pin', mortLe: TEMPETE }, 300, OUVERTURE)).toBe(1_000);
  });

  it('attend son ouverture, au 2e mois (D-0370 P5)', () => {
    expect(enScenario.jusquAuPortM3({ essence: 'pin', mortLe: TEMPETE }, 300, OUVERTURE - 1)).toBe(0);
  });

  it('s\'arrête deux ans après la tempête, jour pour jour', () => {
    expect(enScenario.jusquAuPortM3({ essence: 'pin', mortLe: TEMPETE }, 300, TEMPETE + DEUX_ANS - 1)).toBe(1_000);
    expect(enScenario.jusquAuPortM3({ essence: 'pin', mortLe: TEMPETE }, 300, TEMPETE + DEUX_ANS)).toBe(0);
  });

  it('ne va qu\'au bois couché par la tempête du scénario', () => {
    expect(enScenario.jusquAuPortM3({ essence: 'pin', mortLe: undefined }, 300, OUVERTURE)).toBe(0);
    expect(enScenario.jusquAuPortM3({ essence: 'pin', mortLe: TEMPETE - 1 }, 300, OUVERTURE)).toBe(0);
    expect(creerAidesAuxChablis(() => monde(), P).jusquAuPortM3({ essence: 'pin', mortLe: undefined }, 300, OUVERTURE)).toBe(0);
  });
});

describe('l\'aide au stockage arrosé (D-0369 P3, D-0370 P2)', () => {
  it('paie la moitié de l\'aménagement, même pour un petit dépôt', () => {
    expect(enScenario.auStockage(true, 100_000, 100, OUVERTURE)).toBe(50_000);
  });

  it('ne dépasse pas 12 € par tonne que la place peut tenir', () => {
    // 100 m³ font 80 t.
    expect(enScenario.auStockage(true, 1_000_000, 100, OUVERTURE)).toBe(96_000);
  });

  it('n\'existe ni avant son ouverture, ni après deux ans, ni hors d\'un scénario', () => {
    expect(enScenario.auStockage(true, 100_000, 100, OUVERTURE - 1)).toBe(0);
    expect(enScenario.auStockage(true, 100_000, 100, TEMPETE + DEUX_ANS)).toBe(0);
    expect(creerAidesAuxChablis(() => monde(), P).auStockage(true, 100_000, 100, OUVERTURE)).toBe(0);
  });
});

it('en crise de scolytes, paie 15 € par m³ d\'épicéa attaqué, de la 2e année à la fin (D-0216 P5)', () => {
  const scolytes = { nom: 'scolytes', aidesLe: 500, finLe: 900, fichier: { essenceDeReference: 'epicea', aideTransportHorsBassin: { montantM3: 1_500 } } };
  const { jusquAuPortM3, auStockage } = creerAidesAuxChablis(() => monde(scolytes), P);
  expect([499, 500, 900, 901].map((jour) => jusquAuPortM3({ essence: 'epicea', attaque: true }, 300, jour))).toEqual([0, 1_500, 1_500, 0]);
  expect(jusquAuPortM3({ essence: 'epicea', attaque: false }, 300, 500)).toBe(0);
  expect(jusquAuPortM3({ essence: 'sapin', attaque: true }, 300, 500)).toBe(0);
  expect(auStockage(true, 100_000, 100, 500)).toBe(0);
});
