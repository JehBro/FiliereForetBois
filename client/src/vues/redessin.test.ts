// Tests du développeur : réunir et découper ses forêts (U-0167).

import { describe, expect, it } from 'vitest';
import type { ParcelleDuCadastre } from '../../../noyau/src/bassin/redessins';
import { lecteurDuCadastre, nomDeLaVoisine, phraseDeLaDecoupe, planDeDecoupe } from './redessin';

const espaces = (texte: string) => texte.replace(/\s/g, ' ');
const parcelle = (surfaceM2: number, cellules: number[]): ParcelleDuCadastre => ({ surfaceM2, centre: { x: 0, y: 0 }, bordeUneRoute: false, voisines: [], cellules });

describe('le plan de découpe', () => {
  // Carte de dix cellules de large : un carré de quatre cellules, et une parcelle d'une cellule à sa droite.
  const plan = planDeDecoupe(() => [parcelle(20_000, [33, 2, 43, 2]), parcelle(5_000, [35, 1])], [], 0, 10);

  it('montre la forêt seule, chaque parcelle fermée dans le cadre', () => {
    expect([plan.largeur, plan.hauteur, plan.parcelles.map((pa) => pa.parcelle)]).toEqual([3, 2, [[0, 0], [0, 1]]]);
    for (const { trace } of plan.parcelles) {
      expect(trace).toMatch(/^M[^M]+Z$/);
      const nombres = trace.match(/[\d.]+/g)!.map(Number);
      expect(Math.min(...nombres)).toBeGreaterThanOrEqual(0);
      expect(Math.max(...nombres)).toBeLessThanOrEqual(3);
    }
  });

  it('dit la surface de chaque part', () => {
    expect(espaces(phraseDeLaDecoupe(plan, new Set()))).toBe('2 parcelles, 2,5 ha en tout.');
    expect(espaces(phraseDeLaDecoupe(plan, new Set([plan.parcelles[1]])))).toBe('Part détachée : 0,5 ha. Il reste 2 ha.');
  });
});

it('une tranche du cadastre ne se lit qu\'une fois', async () => {
  const lues: number[] = [];
  const lire = lecteurDuCadastre(async (tranche) => {
    lues.push(tranche);
    return Array.from({ length: 100 }, (_, rang) => [parcelle(tranche * 100 + rang, [])]);
  });
  expect((await lire([5, 7, 205]))(205)[0].surfaceM2).toBe(205);
  await lire([5]);
  expect(lues).toEqual([0, 2]);
});

it('une voisine se reconnaît à son numéro, son essence et sa surface', () => {
  expect(espaces(nomDeLaVoisine({ unite: 3, surfaceHa: 2.5, essencePrincipale: 'douglas', empechement: null }))).toBe('Parcelle 4, douglas, 2,5 ha');
});
