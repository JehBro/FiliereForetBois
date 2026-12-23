// Cours d'eau du bassin (D-0296 point 4, D-0301 point 1) : les nœuds de l'écoulement qui
// reçoivent assez d'eau pour couler toute l'année, enchaînés en biefs entre deux confluences.
//
// Un cours d'eau suit les côtés des cellules : il sépare deux îlots, donc deux parcelles.

import type { Ecoulement } from './ecoulement';
import type { Grille } from './grille';

const M_PAR_KM = 1000;
const LISSAGES = 2; // coins du tracé arrondis deux fois
const PASSES_DU_SEUIL = 40; // technique : dichotomie

export interface Bief {
  noeuds: number[]; // nœuds de l'écoulement, de l'amont vers l'aval
  points: [number, number][]; // en cellules, de l'amont vers l'aval
  coins: number[][]; // coins de cellules suivis après chaque point, sauf le dernier point
  aval: number; // rang du bief où il se jette, -1 à une sortie
  ordre: number; // ordre de Strahler : 1 pour un ruisseau de tête
}

// Côtés de cellules où passe un cours d'eau : à droite et en dessous de chaque cellule.
export class Rives {
  private readonly aDroite: Uint8Array;
  private readonly enDessous: Uint8Array;

  constructor(private readonly g: { largeur: number; hauteur: number }) {
    this.aDroite = new Uint8Array(g.largeur * g.hauteur);
    this.enDessous = new Uint8Array(g.largeur * g.hauteur);
  }

  // Les deux cellules de part et d'autre du côté qui joint deux coins voisins.
  cotes(coin1: number, coin2: number): [number, number] | null {
    const { largeur, hauteur } = this.g;
    const cote = largeur + 1;
    const coin = Math.min(coin1, coin2);
    const [x, y] = [coin % cote, Math.floor(coin / cote)];
    if (Math.abs(coin1 - coin2) === 1) return y < 1 || y >= hauteur ? null : [(y - 1) * largeur + x, y * largeur + x];
    return x < 1 || x >= largeur ? null : [y * largeur + x - 1, y * largeur + x];
  }

  marquer(coin1: number, coin2: number, present: 0 | 1): void {
    const cellules = this.cotes(coin1, coin2);
    if (cellules === null) return;
    const [i, v] = cellules;
    if (v - i === 1) this.aDroite[i] = present;
    else this.enDessous[i] = present;
  }

  separent(i: number, v: number): boolean {
    const [a, b] = i < v ? [i, v] : [v, i];
    return (b - a === 1 ? this.aDroite[a] : this.enDessous[a]) === 1;
  }
}

export interface CoursDEau {
  biefs: Bief[];
  rives: Rives;
}

// Garde les nœuds qui reçoivent le plus d'eau, jusqu'à la longueur voulue dans le bassin.
export function tracerLesCoursDEau(e: Ecoulement, g: Grille, kmParKm2: number): CoursDEau {
  const places = new Map<number, [number, number]>();
  const place = (noeud: number) => {
    if (!places.has(noeud)) places.set(noeud, e.place(noeud));
    return places.get(noeud)!;
  };
  const dedans = ([x, y]: [number, number]) => x >= 0 && y >= 0 && x < g.largeur && y < g.hauteur && g.occupation[Math.floor(y) * g.largeur + Math.floor(x)] !== 'hors_bassin';
  const versants: number[] = [];
  const longueurs: number[] = [];
  for (const i of e.ordre) {
    if (e.aval[i] < 0 || e.versant[i] < 3 || !dedans(place(i))) continue;
    const [[x1, y1], [x2, y2]] = [place(i), place(e.aval[i])];
    versants.push(e.versant[i]);
    longueurs.push((Math.hypot(x2 - x1, y2 - y1) * g.pasM) / M_PAR_KM);
  }
  const surfaceKm2 = (g.occupation.filter((o) => o !== 'hors_bassin').length * g.pasM * g.pasM) / (M_PAR_KM * M_PAR_KM);
  let [bas, haut] = [1, versants.reduce((m, v) => Math.max(m, v), 1)];
  for (let k = 0; k < PASSES_DU_SEUIL; k++) {
    const milieu = (bas + haut) / 2;
    const longueur = longueurs.reduce((s, l, r) => (versants[r] >= milieu ? s + l : s), 0);
    if (longueur > kmParKm2 * surfaceKm2) bas = milieu;
    else haut = milieu;
  }
  const seuil = haut;

  // Amonts de chaque nœud mouillé, puis un bief par source et par confluence.
  const amonts = new Map<number, number[]>();
  for (const i of e.ordre) {
    if (e.versant[i] < seuil) continue;
    if (!amonts.has(i)) amonts.set(i, []);
    if (e.aval[i] >= 0) amonts.get(e.aval[i])!.push(i);
  }
  const biefDuDepart = new Map<number, number>();
  const biefs: Bief[] = [];
  const nombreDAmonts = (i: number) => amonts.get(i)!.length;
  // De l'aval vers l'amont : le bief où l'on se jette existe déjà.
  for (const i of e.ordre) {
    if (!amonts.has(i) || nombreDAmonts(i) === 1 || e.aval[i] < 0) continue;
    const suite = [i];
    for (let k = e.aval[i]; k >= 0; k = e.aval[k]) {
      suite.push(k);
      if (nombreDAmonts(k) !== 1) break;
    }
    biefDuDepart.set(i, biefs.length);
    biefs.push({ noeuds: suite, points: arrondir(suite.map(place)), coins: [], aval: biefDuDepart.get(suite[suite.length - 1]) ?? -1, ordre: 1 });
  }
  ordonnerSelonStrahler(biefs);

  const rives = new Rives(g);
  for (const b of biefs) {
    for (let k = 1; k < b.points.length; k++) {
      const coins = coinsEntre(g, b.points[k - 1], b.points[k]);
      b.coins.push(coins);
      for (let c = 1; c < coins.length; c++) rives.marquer(coins[c - 1], coins[c], 1);
    }
  }
  return { biefs, rives };
}

// Deux cours d'eau de même ordre en font un de l'ordre au-dessus.
function ordonnerSelonStrahler(biefs: Bief[]): void {
  const recus: number[][] = biefs.map(() => []);
  // Les biefs sont rangés de l'aval vers l'amont.
  for (let k = biefs.length - 1; k >= 0; k--) {
    const plusGrand = Math.max(1, ...recus[k]);
    biefs[k].ordre = recus[k].filter((o) => o === plusGrand).length > 1 ? plusGrand + 1 : plusGrand;
    if (biefs[k].aval >= 0) recus[biefs[k].aval].push(biefs[k].ordre);
  }
}

// Coupe les coins du tracé (Chaikin) ; les deux bouts ne bougent pas.
function arrondir(points: [number, number][]): [number, number][] {
  let trace = points;
  for (let k = 0; k < LISSAGES; k++) {
    if (trace.length < 3) return trace;
    const suivant: [number, number][] = [trace[0]];
    for (let i = 0; i + 1 < trace.length; i++) {
      const [[x1, y1], [x2, y2]] = [trace[i], trace[i + 1]];
      if (i > 0) suivant.push([0.75 * x1 + 0.25 * x2, 0.75 * y1 + 0.25 * y2]);
      if (i + 2 < trace.length) suivant.push([0.25 * x1 + 0.75 * x2, 0.25 * y1 + 0.75 * y2]);
    }
    suivant.push(trace[trace.length - 1]);
    trace = suivant;
  }
  return trace;
}

// Suite de coins voisins d'un point à l'autre, au plus près de la ligne droite.
function coinsEntre(g: { largeur: number; hauteur: number }, [x1, y1]: [number, number], [x2, y2]: [number, number]): number[] {
  const cote = g.largeur + 1;
  const dansLaGrille = (x: number, y: number) => x >= 0 && y >= 0 && x <= g.largeur && y <= g.hauteur;
  let [x, y] = [Math.round(x1), Math.round(y1)];
  const [fx, fy] = [Math.round(x2), Math.round(y2)];
  const [dx, dy] = [fx - x, fy - y];
  const [ox, oy] = [x, y];
  const coins = dansLaGrille(x, y) ? [y * cote + x] : [];
  while (x !== fx || y !== fy) {
    // Avance du côté qui reste le plus près de la ligne.
    const ecart = (px: number, py: number) => Math.abs(dx * (py - oy) - dy * (px - ox));
    const enX = x !== fx && (y === fy || ecart(x + Math.sign(dx), y) <= ecart(x, y + Math.sign(dy)));
    if (enX) x += Math.sign(dx);
    else y += Math.sign(dy);
    if (dansLaGrille(x, y)) coins.push(y * cote + x);
  }
  return coins;
}

// Un ruisseau de tête commence au bord d'un îlot, pas au milieu : sa source recule vers l'aval
// jusqu'à la première limite. `estUneLimite` lit les deux cellules de part et d'autre.
export function reculerLesSources({ biefs, rives }: CoursDEau, estUneLimite: (i: number, v: number) => boolean): void {
  const nourri = new Uint8Array(biefs.length);
  for (let k = biefs.length - 1; k >= 0; k--) {
    const b = biefs[k];
    if (nourri[k] === 0) {
      const interieur = (coins: number[]) => {
        for (let c = 1; c < coins.length; c++) {
          const cellules = rives.cotes(coins[c - 1], coins[c]);
          if (cellules !== null && !estUneLimite(...cellules)) return true;
        }
        return false;
      };
      let premier = 0;
      while (premier < b.coins.length && interieur(b.coins[premier])) premier++;
      for (const coins of b.coins.slice(0, premier)) for (let c = 1; c < coins.length; c++) rives.marquer(coins[c - 1], coins[c], 0);
      b.points = b.points.slice(premier);
      b.coins = b.coins.slice(premier);
    }
    if (b.coins.length > 0 && b.aval >= 0) nourri[b.aval] = 1;
  }
}

export function longueurDansLeBassinKm({ biefs }: CoursDEau, g: Grille): number {
  const dedans = (x: number, y: number) => x >= 0 && y >= 0 && x < g.largeur && y < g.hauteur && g.occupation[Math.floor(y) * g.largeur + Math.floor(x)] !== 'hors_bassin';
  let total = 0;
  for (const { points } of biefs) {
    for (let k = 1; k < points.length; k++) {
      const [[x1, y1], [x2, y2]] = [points[k - 1], points[k]];
      if (dedans((x1 + x2) / 2, (y1 + y2) / 2)) total += Math.hypot(x2 - x1, y2 - y1);
    }
  }
  return (total * g.pasM) / M_PAR_KM;
}
