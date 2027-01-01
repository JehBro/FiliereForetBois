// Tests du développeur : retrouver et découper les forêts redessinées (D-0198 K4, U-0167).

import { describe, expect, it } from 'vitest';
import { foretDeLaParcelle, foretsDOrigine, parcellesDeLaForet, preparerLaDecoupe, separationDe, type Cadastre, type Decoupe, type ParcelleCadastrale, type Redessin } from './redessins';

// Deux forêts de trois parcelles en file : 0,0 - 0,1 - 0,2 - 1,0 - 1,1 - 1,2. Une route borde la dernière.
const FILE: ParcelleCadastrale[] = [[0, 0], [0, 1], [0, 2], [1, 0], [1, 1], [1, 2]];
const fiche = (place: number) => ({
  surfaceM2: 1000 * (place + 1),
  centre: { x: 100 * place, y: 0 },
  bordeUneRoute: place === 5,
  voisines: [place - 1, place + 1].filter((v) => v in FILE).map((v) => ({ parcelle: FILE[v], limite: { total: 4, route: 0, piste: v + place === 7 ? 3 : 0 } })),
  cellules: [],
});
const cadastre: Cadastre = (foret) => [0, 1, 2].map((rang) => fiche(3 * foret + rang));
const REUNION: Redessin = { type: 'reunir', unite: 0, avec: 1 };
const detacher = (unite: number, nouvelle: number, decoupe: Decoupe): Redessin => ({ type: 'detacher', unite, nouvelle, ...decoupe });

describe('les forêts redessinées', () => {
  it('une parcelle suit ses redessins dans l\'ordre', () => {
    const redessins = [REUNION, detacher(0, 2, preparerLaDecoupe(cadastre, [REUNION], 0, [[1, 1], [1, 2]])!)];
    expect(FILE.map((pa) => foretDeLaParcelle(redessins, pa))).toEqual([0, 0, 0, 0, 2, 2]);
    expect([foretsDOrigine(redessins, 0), foretsDOrigine(redessins, 2)]).toEqual([[0, 1], [0, 1]]);
    expect(parcellesDeLaForet(cadastre, redessins, 2)).toEqual([[1, 1], [1, 2]]);
    expect(parcellesDeLaForet(cadastre, redessins, 1)).toEqual([]);
  });

  it('une découpe dit la surface, le milieu, la route et les voisines de chaque part', () => {
    expect(preparerLaDecoupe(cadastre, [REUNION], 0, [[1, 2], [1, 1]])).toEqual({
      parcelles: [[1, 1], [1, 2]], surfaceM2: 11_000, separation: 'piste',
      detachee: { centre: { x: 455, y: 0 }, bordeUneRoute: true, voisines: [], separations: [] },
      reste: { centre: { x: 200, y: 0 }, bordeUneRoute: false, voisines: [], separations: [] },
    });
    expect(preparerLaDecoupe(cadastre, [], 0, [[0, 2]])!.detachee).toMatchObject({ voisines: [1], separations: [null] });
  });

  it('chaque part reste d\'un seul tenant', () => {
    expect(preparerLaDecoupe(cadastre, [], 0, [[0, 1]])).toBeNull(); // le reste serait en deux morceaux
    expect(preparerLaDecoupe(cadastre, [], 0, [[0, 0], [0, 2]])).toBeNull();
    expect(preparerLaDecoupe(cadastre, [], 0, [[1, 0]])).toBeNull();
    expect(preparerLaDecoupe(cadastre, [], 0, [[0, 0], [0, 0]])).toBeNull();
  });

  it('une voie sépare deux parts quand elle suit plus de la moitié de leur limite (D-0232 I2)', () => {
    expect([[4, 3, 0], [4, 2, 0], [4, 2, 1], [4, 0, 3]].map(([total, route, piste]) => separationDe({ total, route, piste }))).toEqual(['route', null, 'piste', 'piste']);
  });
});
