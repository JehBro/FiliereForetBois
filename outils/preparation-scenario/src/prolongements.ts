// Grandes routes au-delà du bassin : dessin seulement, rien n'y circule dans le jeu.

import type { Grille } from './grille';

const PAS_M = 300;
const ECARTS = [0, -0.15, 0.15, -0.35, 0.35, -0.6, 0.6]; // radians, autour du cap
const COUT_D_UN_RADIAN_M = 60; // un mètre de dénivelé vaut mieux qu'un grand détour
const RETOUR_AU_CAP = 0.3;

// Part d'une sortie, s'éloigne du centre du bassin en évitant l'eau et les fortes pentes,
// jusqu'au bord du paysage dessiné.
export function prolonger(g: Grille, sortie: { x: number; y: number }): [number, number][] {
  const { margeCellules, altitudeEn, occupationEn } = g.alentours;
  const enCellules = (m: number) => m / g.pasM;
  const [xMax, yMax] = [(g.largeur + margeCellules) * g.pasM, (g.hauteur + margeCellules) * g.pasM];
  const min = -margeCellules * g.pasM;
  const dehors = (x: number, y: number) => x <= min || y <= min || x >= xMax || y >= yMax;
  const versLExterieur = Math.atan2(sortie.y - (g.hauteur * g.pasM) / 2, sortie.x - (g.largeur * g.pasM) / 2);
  const points: [number, number][] = [[sortie.x, sortie.y]];
  let cap = versLExterieur;
  for (let etape = 0; etape < (xMax - min) / PAS_M; etape++) {
    const [x, y] = points[points.length - 1];
    const altitude = altitudeEn(enCellules(x), enCellules(y));
    let meilleur: { cout: number; point: [number, number]; cap: number } | null = null;
    for (const ecart of ECARTS) {
      const essai = cap + ecart + RETOUR_AU_CAP * Math.atan2(Math.sin(versLExterieur - cap), Math.cos(versLExterieur - cap));
      const point: [number, number] = [Math.round(x + PAS_M * Math.cos(essai)), Math.round(y + PAS_M * Math.sin(essai))];
      if (dehors(...point)) return points;
      const [cx, cy] = point.map(enCellules);
      const eau = occupationEn(cx, cy) === 'eau' ? PAS_M : 0;
      const cout = Math.abs(altitudeEn(cx, cy) - altitude) + COUT_D_UN_RADIAN_M * Math.abs(ecart) + eau;
      if (meilleur === null || cout < meilleur.cout) meilleur = { cout, point, cap: essai };
    }
    points.push(meilleur!.point);
    cap = meilleur!.cap;
  }
  return points;
}
