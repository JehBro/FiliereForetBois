// Tests du développeur : relief et lisières du territoire.

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PARAMETRES_DU_JEU } from '../../../tests/commun/parametres-du-jeu';
import { cellulesPourHa, composantes } from './grille';
import { reglagesDeLaRegion, type CadastreIgn, type TypesIgn } from './region';
import { genererTerritoire } from './territoire';
import { Tireur } from './tirage';

const TYPES_IGN = JSON.parse(readFileSync(new URL('../donnees/types-ign.json', import.meta.url), 'utf8')) as TypesIgn;
const CADASTRE_IGN = JSON.parse(readFileSync(new URL('../donnees/cadastre-massifs-ign.json', import.meta.url), 'utf8')) as CadastreIgn;

function territoire(region: string) {
  const { generateur } = reglagesDeLaRegion(PARAMETRES_DU_JEU, TYPES_IGN, CADASTRE_IGN, region, { pasM: 36, pasCadastreM: 9, mailleReliefM: 3000 }, 20_000);
  return { p: generateur, g: genererTerritoire(generateur, new Tireur(1)) };
}

describe('le territoire', () => {
  const { p, g } = territoire('nouvelle_aquitaine');

  it('le bassin est d\'un seul tenant, à la surface demandée, et ne touche pas les bords de sa fenêtre', () => {
    const { tailles } = composantes(g, (i) => g.occupation[i] !== 'hors_bassin');
    expect(tailles).toEqual([p.largeurCellules * p.hauteurCellules]);
    const auBord = g.occupation.filter((o, i) => o !== 'hors_bassin' && [0, g.largeur - 1].some((b) => i % g.largeur === b || Math.floor(i / g.largeur) === b));
    expect(auBord).toEqual([]);
  });

  it('le paysage continue sans couture autour du bassin', () => {
    for (const i of [0, g.largeur - 1, 5000]) expect(g.alentours.altitudeEn(i % g.largeur, Math.floor(i / g.largeur))).toBe(g.altitudesM[i]);
    expect(g.alentours.altitudeEn(-g.alentours.margeCellules, 10)).toBeGreaterThanOrEqual(0);
  });

  it('la pente médiane d\'une région de plaine reste sous 15 % (D-0281)', () => {
    const pentes: number[] = [];
    for (let i = 0; i + g.largeur < g.altitudesM.length; i++) {
      if ((i + 1) % g.largeur === 0) continue;
      pentes.push(Math.hypot(g.altitudesM[i + 1] - g.altitudesM[i], g.altitudesM[i + g.largeur] - g.altitudesM[i]) / g.pasM);
    }
    pentes.sort((a, b) => a - b);
    expect(pentes[Math.floor(pentes.length / 2)]).toBeLessThan(0.15);
  });

  it('l\'eau est plate, à l\'altitude zéro', () => {
    expect(g.occupation.every((o, i) => o !== 'eau' || g.altitudesM[i] === 0)).toBe(true);
  });

  it('la surface boisée est exacte et les clairières minuscules sont rares', () => {
    const foret = g.occupation.filter((o) => o === 'foret').length;
    expect(Math.abs(foret - p.partsDesOccupations.foret * p.largeurCellules * p.hauteurCellules)).toBeLessThan(5);
    const { tailles } = composantes(g, (i) => g.occupation[i] !== 'foret');
    expect(tailles.filter((t) => t < cellulesPourHa(g, 1)).length).toBeLessThan(10);
  });
});
