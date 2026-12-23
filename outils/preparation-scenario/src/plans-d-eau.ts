// Plans d'eau (D-0296 points 4 et 5, D-0301 point 2) : des étangs et des lacs posés sur les
// cours d'eau, là où la vallée est plate. L'eau monte depuis un point du cours d'eau et ne
// s'étale que vers l'amont : un plan d'eau est donc toujours raccordé au réseau.

import type { CoursDEau } from './cours-d-eau';
import type { Ecoulement } from './ecoulement';
import { cellulesPourHa, voisines, type Grille } from './grille';
import { Tas } from './tas';
import type { Tireur } from './tirage';

// Dessin, sans source : beaucoup d'étangs, quelques lacs.
const SURFACE_HA = { min: 1.5, max: 150 };
const PROFONDEUR_MAX_M = 25; // au-delà, le barrage serait trop haut : on cherche ailleurs
const ESSAIS_MAX = 20_000; // technique : évite une boucle sans fin
const ECART_CELLULES = 6; // entre deux plans d'eau

// Pose `nombre` cellules d'eau et met chaque plan d'eau à plat.
export function poserLesPlansDEau(g: Grille, e: Ecoulement, { biefs }: CoursDEau, nombre: number, tireur: Tireur): void {
  const dedans = (i: number) => g.occupation[i] !== 'hors_bassin';
  // Un pied de barrage par nœud mouillé : la cellule, et le nœud dont l'amont se remplit.
  const pieds: { cellule: number; noeud: number }[] = [];
  for (const noeud of new Set(biefs.flatMap((b) => b.noeuds))) {
    const [x, y] = e.place(noeud).map(Math.floor);
    if (x < 0 || y < 0 || x >= g.largeur || y >= g.hauteur || !dedans(y * g.largeur + x)) continue;
    pieds.push({ cellule: y * g.largeur + x, noeud });
  }
  if (pieds.length === 0) return;
  const { entree, sortie } = parcours(e);
  const noeudDeLaCellule = Int32Array.from(g.occupation, (_, i) => e.noeudEn((i % g.largeur) + 0.5, Math.floor(i / g.largeur) + 0.5));
  const enAmontDe = (pied: number) => (i: number) => {
    const n = entree[noeudDeLaCellule[i]];
    return n >= entree[pied] && n < sortie[pied];
  };

  const min = cellulesPourHa(g, SURFACE_HA.min);
  let manque = nombre;
  for (let essai = 0; manque > 0 && essai < ESSAIS_MAX; essai++) {
    const { cellule: pied, noeud } = tireur.choisir(pieds);
    const surfaceHa = SURFACE_HA.min * (SURFACE_HA.max / SURFACE_HA.min) ** tireur.uniforme();
    const taille = Math.min(Math.max(manque < 2 * min ? manque : 0, cellulesPourHa(g, surfaceHa)), manque);
    if (proche(g, pied, ECART_CELLULES)) continue;
    const lac = inonder(g, pied, taille, manque, enAmontDe(noeud));
    if (lac === null) continue;
    for (const i of lac) {
      g.occupation[i] = 'eau';
      g.altitudesM[i] = g.altitudesM[pied];
    }
    manque -= lac.length;
  }
}

// Parcours en profondeur : un nœud est en amont d'un autre si son entrée tombe dans son intervalle.
function parcours(e: Ecoulement): { entree: Int32Array; sortie: Int32Array } {
  const entree = new Int32Array(e.aval.length);
  const sortie = new Int32Array(e.aval.length);
  const suivante = new Int32Array(e.aval.length);
  let total = 0;
  for (const i of e.ordre) {
    if (e.aval[i] < 0) {
      entree[i] = total;
      total += e.versant[i];
    } else {
      entree[i] = suivante[e.aval[i]];
      suivante[e.aval[i]] += e.versant[i];
    }
    sortie[i] = entree[i] + e.versant[i];
    suivante[i] = entree[i] + 1;
  }
  return { entree, sortie };
}

function proche(g: Grille, i: number, ecart: number): boolean {
  const [cx, cy] = [i % g.largeur, Math.floor(i / g.largeur)];
  for (let y = Math.max(0, cy - ecart); y <= Math.min(g.hauteur - 1, cy + ecart); y++) {
    for (let x = Math.max(0, cx - ecart); x <= Math.min(g.largeur - 1, cx + ecart); x++) if (g.occupation[y * g.largeur + x] === 'eau') return true;
  }
  return false;
}

// Les `taille` cellules les plus basses autour du pied, d'un seul tenant, îles comprises.
function inonder(g: Grille, pied: number, taille: number, tailleMax: number, peut: (i: number) => boolean): number[] | null {
  const lac = new Set<number>();
  const vues = new Set([pied]);
  const tas = new Tas();
  tas.ajouter(g.altitudesM[pied], pied);
  while (lac.size < taille) {
    const i = tas.retirer();
    if (i === null || g.altitudesM[i] > g.altitudesM[pied] + PROFONDEUR_MAX_M) return null;
    lac.add(i);
    for (const v of voisines(g, i)) {
      if (g.occupation[v] === 'eau') return null; // deux plans d'eau ne se touchent pas
      if (vues.has(v) || g.occupation[v] === 'hors_bassin' || !peut(v)) continue;
      vues.add(v);
      tas.ajouter(g.altitudesM[v], v);
    }
  }
  return boucherLesIles(g, lac, tailleMax);
}

// D-0296 point 5 : pas de terre isolée dans un plan d'eau. Une île est inondée elle aussi.
function boucherLesIles(g: Grille, lac: Set<number>, tailleMax: number): number[] | null {
  const cellules = [...lac];
  const [xs, ys] = [cellules.map((i) => i % g.largeur), cellules.map((i) => Math.floor(i / g.largeur))];
  const borne = (valeurs: number[], f: (a: number, b: number) => number) => valeurs.reduce((a, b) => f(a, b));
  const [x0, x1] = [borne(xs, Math.min) - 1, borne(xs, Math.max) + 1];
  const [y0, y1] = [borne(ys, Math.min) - 1, borne(ys, Math.max) + 1];
  if (x0 < 0 || y0 < 0 || x1 >= g.largeur || y1 >= g.hauteur) return null;
  const terre = new Set([y0 * g.largeur + x0]);
  for (const i of terre) {
    for (const v of voisines(g, i)) {
      const [x, y] = [v % g.largeur, Math.floor(v / g.largeur)];
      if (x >= x0 && x <= x1 && y >= y0 && y <= y1 && !lac.has(v)) terre.add(v);
    }
  }
  const plein: number[] = [];
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (!terre.has(y * g.largeur + x)) plein.push(y * g.largeur + x);
  return plein.length > tailleMax || plein.some((i) => g.occupation[i] === 'hors_bassin') ? null : plein;
}
