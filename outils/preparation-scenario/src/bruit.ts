// Bruit de valeur : une valeur tirée à chaque nœud d'une maille, interpolée entre nœuds.
// Il se lit en tout point du bassin et de ses alentours, d'une même suite de tirages.

import type { Tireur } from './tirage';

export const enLigneDroite = (t: number) => t;
// Courbe l'interpolation : le relief n'a alors ni pli ni facette.
export const enCourbe = (t: number) => t * t * (3 - 2 * t);

// Zone couverte, en cellules ; `marge` s'ajoute de chaque côté.
export interface Etendue {
  largeur: number;
  hauteur: number;
  marge: number;
}

export interface ReglagesDuBruit {
  mailleMax: number;
  echelles: number; // chaque échelle a une maille deux fois plus fine que la précédente
  persistance: number; // poids d'une échelle par rapport à la précédente
  adoucir: (t: number) => number;
  // En dessous de cette maille, une échelle ne couvre que le bassin et vaut sa moyenne
  // autour : ses alentours sont dessinés trop gros pour la montrer.
  mailleMinAutour: number;
}

export function champDeBruit(etendue: Etendue, r: ReglagesDuBruit, tireur: Tireur): (x: number, y: number) => number {
  const couches: ((x: number, y: number) => number)[] = [];
  let poids = 1;
  for (let echelle = 0; echelle < r.echelles; echelle++) {
    const maille = Math.max(1, Math.round(r.mailleMax / 2 ** echelle));
    couches.push(couche(etendue, maille, maille >= r.mailleMinAutour ? etendue.marge : 0, poids, r.adoucir, tireur));
    poids *= r.persistance;
  }
  return (x, y) => {
    let total = 0;
    for (const c of couches) total += c(x, y);
    return total;
  };
}

function couche({ largeur, hauteur }: Etendue, maille: number, marge: number, poids: number, adoucir: (t: number) => number, tireur: Tireur): (x: number, y: number) => number {
  const nx = Math.ceil((largeur + 2 * marge) / maille) + 2;
  const ny = Math.ceil((hauteur + 2 * marge) / maille) + 2;
  const noeuds = Float64Array.from({ length: nx * ny }, () => tireur.uniforme());
  return (x, y) => {
    if (x < -marge || y < -marge || x > largeur + marge || y > hauteur + marge) return poids / 2;
    const [px, py] = [(x + marge) / maille, (y + marge) / maille];
    const [gx, gy] = [Math.floor(px), Math.floor(py)];
    const [fx, fy] = [adoucir(px - gx), adoucir(py - gy)];
    const n = gy * nx + gx;
    const haut = noeuds[n] * (1 - fx) + noeuds[n + 1] * fx;
    const bas = noeuds[n + nx] * (1 - fx) + noeuds[n + nx + 1] * fx;
    return poids * (haut * (1 - fy) + bas * fy);
  };
}
