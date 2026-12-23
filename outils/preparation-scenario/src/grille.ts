// Le territoire généré est une grille de cellules carrées de `pasM` mètres de côté.
// Chaque cellule porte un relief, une occupation et, en forêt, un massif, une
// propriété, une parcelle cadastrale et une unité de gestion. Les polygones du
// paquet de bassin sont tirés de ces cellules, en mètres entiers (ARCHITECTURE §8.8).

export type Relief = 'plaine' | 'colline' | 'montagne';
export type Occupation = 'foret' | 'agricole' | 'urbain' | 'activite' | 'eau' | 'lande';

export interface Grille {
  largeur: number; // en cellules
  hauteur: number;
  pasM: number;
  altitudesM: number[]; // par cellule, ligne par ligne
  relief: Relief[];
  // La grille est la fenêtre carrée qui contient le bassin : ses coins sont hors du jeu.
  occupation: (Occupation | 'hors_bassin')[];
  alentours: Alentours;
}

// Paysage autour du bassin, seulement pour l'écran. Les positions sont en cellules, depuis le
// coin de la grille ; elles vont jusqu'à `margeCellules` au-delà de chaque côté.
export interface Alentours {
  margeCellules: number;
  pasCellules: number;
  occupationEn: (x: number, y: number) => Occupation;
  altitudeEn: (x: number, y: number) => number;
}

export const AUCUN = -1;

// Dit si deux cellules voisines sont séparées par un cours d'eau.
export type Separees = (cellule1: number, cellule2: number) => boolean;
const JAMAIS: Separees = () => false;

export function indice(g: { largeur: number }, x: number, y: number): number {
  return y * g.largeur + x;
}

export function coordonnees(g: { largeur: number }, i: number): { x: number; y: number } {
  return { x: i % g.largeur, y: Math.floor(i / g.largeur) };
}

// Les quatre voisines d'une cellule, dans un ordre fixe (D-0136).
export function voisines(g: { largeur: number; hauteur: number }, i: number): number[] {
  const { x, y } = coordonnees(g, i);
  const v: number[] = [];
  if (y > 0) v.push(i - g.largeur);
  if (x > 0) v.push(i - 1);
  if (x < g.largeur - 1) v.push(i + 1);
  if (y < g.hauteur - 1) v.push(i + g.largeur);
  return v;
}

export function surfaceCelluleM2(g: { pasM: number }): number {
  return g.pasM * g.pasM;
}

// Contour d'une cellule en mètres entiers, dans le sens des aiguilles d'une montre.
export function carre(g: { largeur: number; pasM: number }, i: number): [number, number][] {
  const { x, y } = coordonnees(g, i);
  const x0 = x * g.pasM;
  const y0 = y * g.pasM;
  return [
    [x0, y0],
    [x0 + g.pasM, y0],
    [x0 + g.pasM, y0 + g.pasM],
    [x0, y0 + g.pasM],
  ];
}

// Composantes connexes (4-voisinage) des cellules retenues, numérotées dans l'ordre
// de lecture de la grille.
export function composantes(g: { largeur: number; hauteur: number }, retenue: (i: number) => boolean, separees = JAMAIS): { numero: number[]; tailles: number[] } {
  const n = g.largeur * g.hauteur;
  const numero = new Array<number>(n).fill(AUCUN);
  const tailles: number[] = [];
  for (let depart = 0; depart < n; depart++) {
    if (!retenue(depart) || numero[depart] !== AUCUN) continue;
    const id = tailles.length;
    let taille = 0;
    const file = [depart];
    numero[depart] = id;
    while (file.length > 0) {
      const i = file.pop()!;
      taille++;
      for (const v of voisines(g, i)) {
        if (retenue(v) && numero[v] === AUCUN && !separees(i, v)) {
          numero[v] = id;
          file.push(v);
        }
      }
    }
    tailles.push(taille);
  }
  return { numero, tailles };
}

// Morceaux connexes d'une liste de cellules, sans parcourir toute la grille.
export function morceauxConnexes(g: { largeur: number; hauteur: number }, cellules: number[], separees = JAMAIS): number[][] {
  const restantes = new Set(cellules);
  const morceaux: number[][] = [];
  for (const depart of cellules) {
    if (!restantes.delete(depart)) continue;
    const morceau = [depart];
    for (let t = 0; t < morceau.length; t++) {
      for (const v of voisines(g, morceau[t])) if (!separees(morceau[t], v) && restantes.delete(v)) morceau.push(v);
    }
    morceaux.push(morceau);
  }
  return morceaux;
}

// Rang de chaque cellule selon un score (le plus haut d'abord), à égalité la plus
// petite cellule d'abord : sert à atteindre des parts exactes par seuils de rang.
export function ordreDecroissant(scores: number[]): number[] {
  return scores.map((s, i) => ({ s, i })).sort((a, b) => b.s - a.s || a.i - b.i).map((e) => e.i);
}

// Contour extérieur d'une région de cellules, en mètres entiers : on garde les côtés
// de cellule qui ne touchent pas la région, on les enchaîne en anneaux, et on rend le
// plus long (les trous éventuels ne servent qu'à l'affichage et sont laissés de côté).
export function contour(g: { largeur: number; pasM: number }, cellules: number[]): [number, number][] {
  const dans = new Set(cellules);
  const suivant = new Map<string, [number, number][]>();
  const cle = (x: number, y: number) => `${x},${y}`;
  const ajouter = (a: [number, number], b: [number, number]) => {
    const k = cle(a[0], a[1]);
    suivant.set(k, [...(suivant.get(k) ?? []), b]);
  };
  for (const i of cellules) {
    const { x, y } = coordonnees(g, i);
    const x0 = x * g.pasM;
    const y0 = y * g.pasM;
    const x1 = x0 + g.pasM;
    const y1 = y0 + g.pasM;
    // Côtés orientés dans le sens des aiguilles d'une montre (y vers le bas).
    if (y === 0 || !dans.has(i - g.largeur)) ajouter([x0, y0], [x1, y0]);
    if (x === g.largeur - 1 || !dans.has(i + 1)) ajouter([x1, y0], [x1, y1]);
    if (!dans.has(i + g.largeur)) ajouter([x1, y1], [x0, y1]);
    if (x === 0 || !dans.has(i - 1)) ajouter([x0, y1], [x0, y0]);
  }
  let meilleur: [number, number][] = [];
  const departs = [...suivant.keys()].sort();
  for (const depart of departs) {
    if (!suivant.has(depart) || suivant.get(depart)!.length === 0) continue;
    const anneau: [number, number][] = [];
    let k = depart;
    while (suivant.has(k) && suivant.get(k)!.length > 0) {
      const sorties = suivant.get(k)!;
      const b = sorties.shift()!;
      const [x, y] = k.split(',').map(Number);
      anneau.push([x, y]);
      k = cle(b[0], b[1]);
      if (k === depart) break;
    }
    if (anneau.length > meilleur.length) meilleur = anneau;
  }
  return simplifier(meilleur);
}

// Retire les sommets alignés : un côté droit de dix cellules devient un seul segment.
function simplifier(anneau: [number, number][]): [number, number][] {
  if (anneau.length < 4) return anneau;
  return anneau.filter((p, k) => {
    const a = anneau[(k - 1 + anneau.length) % anneau.length];
    const b = anneau[(k + 1) % anneau.length];
    return !((a[0] === p[0] && p[0] === b[0]) || (a[1] === p[1] && p[1] === b[1]));
  });
}

// Grille plus fine sur le même territoire : chaque cellule y devient un carré de k × k cellules.
export function cellulesFines(g: { largeur: number }, k: number, cellules: number[]): number[] {
  const largeurFine = g.largeur * k;
  const fines: number[] = [];
  for (const i of cellules) {
    const { x, y } = coordonnees(g, i);
    for (let dy = 0; dy < k; dy++) for (let dx = 0; dx < k; dx++) fines.push((y * k + dy) * largeurFine + x * k + dx);
  }
  return fines;
}

// Cellule de la grille du territoire qui contient une cellule fine.
export function celluleGrossiere(g: { largeur: number }, k: number, fine: number): number {
  const largeurFine = g.largeur * k;
  return Math.floor(Math.floor(fine / largeurFine) / k) * g.largeur + Math.floor((fine % largeurFine) / k);
}

export const M2_PAR_HA = 10_000; // conversion d'unités

// Nombre de cellules qui couvrent une surface, au moins une.
export function cellulesPourHa(g: { pasM: number }, ha: number): number {
  return Math.max(1, Math.round((ha * M2_PAR_HA) / (g.pasM * g.pasM)));
}
