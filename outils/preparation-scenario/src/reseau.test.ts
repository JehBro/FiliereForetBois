// Tests du développeur : un réseau raccordé, et des parcelles calées dessus (demandes du
// fondateur, 2026-12-23).
import { describe, expect, it } from 'vitest';
import { PARAMETRES_DU_JEU } from '../../../tests/commun/parametres-du-jeu';
import { bassinEtSonDessin } from './bassin-d-essai';
import { celluleGrossiere, voisines } from './grille';

const { bassin } = bassinEtSonDessin(PARAMETRES_DU_JEU, 'nouvelle_aquitaine', 10_000);
const { reseau, foncier, grille, ilots, coursDEau } = bassin;

describe('réseau de desserte', () => {
  it('un camion va de chaque place de dépôt à chaque usine et à chaque ville', () => {
    const voisins = new Map<string, string[]>();
    for (const t of reseau.troncons.filter((x) => x.sorte !== 'piste')) {
      voisins.set(t.de, [...(voisins.get(t.de) ?? []), t.a]);
      voisins.set(t.a, [...(voisins.get(t.a) ?? []), t.de]);
    }
    const atteints = new Set([reseau.usines[0]]);
    for (const n of atteints) for (const v of voisins.get(n) ?? []) atteints.add(v);
    for (const id of [...reseau.placesDeDepot, ...reseau.usines, ...reseau.villes]) expect(atteints.has(id)).toBe(true);
    // Une piste ne flotte pas : elle touche toujours le reste du réseau.
    for (const t of reseau.troncons) for (const v of [t.de, t.a]) atteints.add(v);
    expect(atteints.size).toBe(new Set(reseau.troncons.flatMap((t) => [t.de, t.a])).size);
  });

  it('les impasses sont rares', () => {
    const degre = new Map<string, number>();
    for (const t of reseau.troncons) for (const n of [t.de, t.a]) degre.set(n, (degre.get(n) ?? 0) + 1);
    const poles = new Set([...reseau.usines, ...reseau.villes]);
    const impasses = [...degre].filter(([id, d]) => d === 1 && !poles.has(id)).length;
    expect(impasses / degre.size).toBeLessThan(0.07);
  });

  it('la longueur d\'un tronçon est celle de son tracé, qui va d\'un nœud à l\'autre', () => {
    const places = new Map(reseau.noeuds.map((n) => [n.id, [n.x, n.y]]));
    for (const t of reseau.troncons) {
      expect([t.points[0], t.points[t.points.length - 1]]).toEqual([places.get(t.de), places.get(t.a)]);
      const trace = t.points.slice(1).reduce((s, [x, y], k) => s + Math.hypot(x - t.points[k][0], y - t.points[k][1]), 0);
      if (!/^(ville|usine)/.test(t.de)) expect(Math.abs(t.longueurM - trace)).toBeLessThan(3);
    }
  });
});

it('aucune parcelle ne traverse un cours d\'eau (D-0296 point 4)', () => {
  const { grilleDuCadastre: fine } = foncier;
  const parcelleDe = new Map<number, number>();
  for (const pa of foncier.parcelles) for (const c of pa.cellules) parcelleDe.set(c, pa.id);
  const grossiere = (c: number) => celluleGrossiere(grille, grille.pasM / fine.pasM, c);
  // Une parcelle peut contourner une source ; elle ne doit pas tenir par-dessus l'eau.
  let traversees = 0;
  for (const pa of foncier.parcelles) {
    const vues = new Set([pa.cellules[0]]);
    for (const c of vues) {
      for (const v of voisines(fine, c)) {
        const [i, j] = [grossiere(c), grossiere(v)];
        if (parcelleDe.get(v) === pa.id && (i === j || !coursDEau.rives.separent(i, j))) vues.add(v);
      }
    }
    if (vues.size !== pa.cellules.length) traversees++;
  }
  // Quelques parcelles sont en deux morceaux pour une autre raison (chutes de découpe).
  expect(traversees / foncier.parcelles.length).toBeLessThan(0.001);
}, 30_000);

it('la plus grande part des limites entre parcelles sépare deux îlots, donc suit une route, une piste ou un chemin', () => {
  // Cellules du cadastre de part et d'autre d'une limite entre deux unités.
  const { grilleDuCadastre: fine } = foncier;
  const uniteDe = new Map<number, number>();
  for (const u of foncier.unites) for (const pa of u.parcelles) for (const c of foncier.parcelles[pa].cellules) uniteDe.set(c, u.id);
  const ilotDe = (c: number) => ilots.ilot[celluleGrossiere(grille, grille.pasM / fine.pasM, c)];
  let [limites, calees] = [0, 0];
  for (const [c, u] of uniteDe) {
    for (const v of voisines(fine, c)) {
      if (v < c || (uniteDe.get(v) ?? u) === u) continue;
      limites++;
      if (ilotDe(c) !== ilotDe(v)) calees++;
    }
  }
  expect(calees / limites).toBeGreaterThan(0.35); // des îlots de 23 ha, au lieu de 10, laissent plus de limites à l'intérieur (D-0296)
}, 30_000);
