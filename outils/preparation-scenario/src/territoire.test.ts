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
  const { generateur } = reglagesDeLaRegion(PARAMETRES_DU_JEU, TYPES_IGN, CADASTRE_IGN, region, { pasM: 36, pasCadastreM: 9, mailleReliefM: 9000 }, 20_000);
  const { grille: g, coursDEau } = genererTerritoire(generateur, new Tireur(1));
  return { p: generateur, g, coursDEau };
}

describe('le territoire', () => {
  const { p, g, coursDEau } = territoire('nouvelle_aquitaine');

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

  it('chaque plan d\'eau est plat, posé sur un cours d\'eau, sans île (D-0296 points 4 et 5)', () => {
    const { numero, tailles } = composantes(g, (i) => g.occupation[i] === 'eau');
    expect(tailles.reduce((s, t) => s + t, 0)).toBe(Math.round(p.partsDesOccupations.eau * p.largeurCellules * p.hauteurCellules));
    const altitudes = tailles.map(() => new Set<number>());
    numero.forEach((lac, i) => lac >= 0 && altitudes[lac].add(g.altitudesM[i]));
    expect(altitudes.every((a) => a.size === 1)).toBe(true);

    const arroses = new Set(coursDEau.biefs.flatMap((b) => b.points).filter(([x, y]) => x >= 0 && y >= 0 && x < g.largeur && y < g.hauteur).map(([x, y]) => numero[Math.floor(y) * g.largeur + Math.floor(x)]));
    expect(tailles.filter((_, lac) => !arroses.has(lac))).toEqual([]);

    // Une île serait un morceau de terre à part.
    expect(composantes(g, (i) => g.occupation[i] !== 'eau').tailles.length).toBe(1);
  });

  it('l\'eau descend : le long d\'un bief, l\'aval est plus bas que l\'amont', () => {
    const longs = coursDEau.biefs.filter((b) => b.points.length > 20);
    const montent = longs.filter((b) => {
      const [[x1, y1], [x2, y2]] = [b.points[0], b.points[b.points.length - 1]];
      return g.alentours.altitudeEn(x2, y2) > g.alentours.altitudeEn(x1, y1) + 3; // le relief est lissé
    });
    expect(montent.length / longs.length).toBeLessThan(0.02);
  });

  it('les rivières forment plusieurs réseaux, et un réseau ramifié (D-0301 point 1)', () => {
    expect(coursDEau.biefs.filter((b) => b.aval === -1).length).toBeGreaterThan(1);
    const parOrdre = [1, 2, 3].map((o) => coursDEau.biefs.filter((b) => b.ordre === o).length);
    expect(parOrdre[0]).toBeGreaterThan(parOrdre[1]);
    expect(parOrdre[1]).toBeGreaterThan(parOrdre[2]);
  });

  it('pas de forêt au-dessus de l\'altitude limite (D-0301 point 6)', () => {
    const limite = 150;
    const bas = genererTerritoire({ ...p, altitudeLimiteForetM: limite }, new Tireur(1)).grille;
    expect(bas.altitudesM.some((a) => a > limite)).toBe(true);
    expect(bas.occupation.every((o, i) => o !== 'foret' || bas.altitudesM[i] <= limite + 1)).toBe(true);
  });

  it('la surface boisée est exacte et les clairières minuscules sont rares', () => {
    const foret = g.occupation.filter((o) => o === 'foret').length;
    expect(Math.abs(foret - p.partsDesOccupations.foret * p.largeurCellules * p.hauteurCellules)).toBeLessThan(5);
    const { tailles } = composantes(g, (i) => g.occupation[i] !== 'foret');
    expect(tailles.filter((t) => t < cellulesPourHa(g, 1)).length).toBeLessThan(10);
  });
});
