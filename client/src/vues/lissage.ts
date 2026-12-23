// Limites adoucies : la carte est faite de cellules carrées, mais une limite de parcelle
// n'est pas un escalier. Chaque point du sol prend la parcelle la plus présente dans les
// seize cellules qui l'entourent, les plus proches comptant davantage. Le dessin du sol fait
// le même calcul (dessin/sol.ts) : ce qu'on voit est ce qu'on sélectionne.

export const VOISINES_PAR_COTE = 4;

// Le bassin est généré sur un quadrillage : ses longues limites sont toutes nord-sud ou
// est-ouest. On les fait onduler d'une cellule au plus, à l'affichage seulement. `x` et `y`
// sont en cellules.
export function onduler(x: number, y: number): [number, number] {
  return [
    x + 0.62 * Math.sin(0.37 * y + 0.11 * x) + 0.33 * Math.sin(0.71 * y - 0.23 * x + 1.3),
    y + 0.62 * Math.sin(0.35 * x - 0.13 * y + 2.1) + 0.33 * Math.sin(0.67 * x + 0.29 * y + 4),
  ];
}

// Point que `onduler` envoie sur (x, y), à quelques centimètres près.
export function redresser(x: number, y: number): [number, number] {
  let [px, py] = [x, y];
  for (let i = 0; i < 6; i++) {
    const [ox, oy] = onduler(px, py);
    [px, py] = [px + x - ox, py + y - oy];
  }
  return [px, py];
}

// Poids des quatre cellules d'une rangée ; `t` est la place du point entre les deux du milieu.
export function poidsDesVoisines(t: number): [number, number, number, number] {
  const r = 1 - t;
  return [(r * r * r) / 6, (3 * t * t * t - 6 * t * t + 4) / 6, (3 * r * r * r - 6 * r * r + 4) / 6, (t * t * t) / 6];
}

// Contour d'un ensemble de cellules, adouci : segments [x1, y1, x2, y2, …], en cellules.
export function contourAdouci(cellules: ReadonlySet<number>, largeur: number): number[] {
  // Côtés du contour, tous dans le même sens de rotation autour de l'ensemble.
  const cotes: [number, number, number, number][] = [];
  const departs = new Map<string, number[]>();
  const ajouter = (x1: number, y1: number, x2: number, y2: number) => {
    const cle = `${x1},${y1}`;
    departs.set(cle, [...(departs.get(cle) ?? []), cotes.length]);
    cotes.push([x1, y1, x2, y2]);
  };
  const dedans = (x: number, y: number) => x >= 0 && x < largeur && cellules.has(y * largeur + x);
  for (const cellule of cellules) {
    const x = cellule % largeur;
    const y = Math.floor(cellule / largeur);
    if (!dedans(x, y - 1)) ajouter(x, y, x + 1, y);
    if (!dedans(x + 1, y)) ajouter(x + 1, y, x + 1, y + 1);
    if (!dedans(x, y + 1)) ajouter(x + 1, y + 1, x, y + 1);
    if (!dedans(x - 1, y)) ajouter(x, y + 1, x, y);
  }

  const segments: number[] = [];
  const suivis = new Set<number>();
  for (let depart = 0; depart < cotes.length; depart++) {
    if (suivis.has(depart)) continue;
    const milieux: [number, number][] = [];
    for (let cote: number | undefined = depart; cote !== undefined; ) {
      suivis.add(cote);
      const [x1, y1, x2, y2]: [number, number, number, number] = cotes[cote];
      milieux.push([(x1 + x2) / 2, (y1 + y2) / 2]);
      cote = departs.get(`${x2},${y2}`)?.find((c) => !suivis.has(c));
    }
    const boucle = moyenner(milieux).map(([x, y]) => redresser(x, y));
    boucle.forEach((p, i) => segments.push(...p, ...boucle[(i + 1) % boucle.length]));
  }
  return segments;
}

function moyenner(boucle: [number, number][]): [number, number][] {
  const n = boucle.length;
  return boucle.map((p, i) => {
    const [avant, apres] = [boucle[(i + n - 1) % n], boucle[(i + 1) % n]];
    return [(avant[0] + 2 * p[0] + apres[0]) / 4, (avant[1] + 2 * p[1] + apres[1]) / 4];
  });
}
