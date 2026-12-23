// Lisières : dans un îlot partagé entre forêt et champs, le bois se range d'un côté, avec
// une limite droite. Chaque îlot garde sa surface boisée : celle du bassin ne change pas.

import type { Rives } from './cours-d-eau';
import { Decoupe } from './decoupe';
import { AUCUN, cellulesPourHa, composantes, voisines, type Grille } from './grille';
import type { Ilots } from './ilots';
import type { Tireur } from './tirage';

const PART_DES_LISIERES_DROITES = 0.8; // les autres gardent leur dessin naturel

export function rangerLesLisieres(g: Grille, ilots: Ilots, rives: Rives, tailleMinHa: number, tireur: Tireur): void {
  const parIlot = new Map<number, number[]>();
  ilots.ilot.forEach((ilot, i) => {
    if (g.occupation[i] !== 'foret' && g.occupation[i] !== 'agricole') return;
    const liste = parIlot.get(ilot);
    if (liste === undefined) parIlot.set(ilot, [i]);
    else liste.push(i);
  });
  const avant = new Map<number, number[]>(); // forêt des îlots rangés, telle qu'elle était
  const decoupe = new Decoupe(g, (i) => ilots.ilot[i], (ilot) => ilots.angle[ilot]);
  for (const [ilot, cellules] of parIlot) {
    const boisees = cellules.filter((i) => g.occupation[i] === 'foret');
    const trop = boisees.length < cellulesPourHa(g, tailleMinHa) || boisees.length === cellules.length;
    if (trop || tireur.uniforme() >= PART_DES_LISIERES_DROITES) continue;
    const rangees = decoupe.tailler(cellules, boisees.length, boisees, ilots.angle[ilot]);
    if (rangees.length !== boisees.length) continue; // îlot trop découpé pour une limite droite
    avant.set(ilot, boisees);
    boiser(cellules, rangees);
  }

  // Un rangement peut isoler un bout de bois trop petit pour être géré : les îlots qu'il
  // touche reprennent alors leur dessin d'origine, qui n'en avait pas.
  for (;;) {
    const { numero, tailles } = composantes(g, (i) => g.occupation[i] === 'foret', (i, v) => rives.separent(i, v));
    const fautifs = new Set<number>();
    numero.forEach((massif, i) => {
      if (massif === AUCUN || tailles[massif] >= cellulesPourHa(g, tailleMinHa)) return;
      for (const v of [i, ...voisines(g, i)]) if (avant.has(ilots.ilot[v])) fautifs.add(ilots.ilot[v]);
    });
    if (fautifs.size === 0) return;
    for (const ilot of fautifs) {
      boiser(parIlot.get(ilot)!, avant.get(ilot)!);
      avant.delete(ilot);
    }
  }

  function boiser(cellules: number[], boisees: number[]): void {
    for (const i of cellules) g.occupation[i] = 'agricole';
    for (const i of boisees) g.occupation[i] = 'foret';
  }
}
