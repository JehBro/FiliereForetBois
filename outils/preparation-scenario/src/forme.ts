// Forme du bassin (demande du fondateur, 2026-12-23) : un contour irrégulier, d'un seul
// tenant, à la place d'un carré. Sa surface reste exactement celle de D-0280.

import type { Tireur } from './tirage';

// Lobes du contour : l'ampleur baisse quand ils se multiplient. Le point le plus lointain
// est ensuite ramené à RAYON_MAX fois le rayon moyen.
const LOBES = [2, 3, 4, 5, 6, 7, 9, 11];
const RAYON_MAX = 1.22;
const DIRECTIONS = 720;
export const MULTIPLE_DE_LA_FENETRE = 8; // technique : la fenêtre s'aligne sur les points du relief

export interface Forme {
  largeur: number; // fenêtre carrée qui contient le bassin, en cellules
  hauteur: number;
  dedans: Uint8Array;
}

export function formeDuBassin(cellules: number, tireur: Tireur): Forme {
  const phases = LOBES.map(() => tireur.uniforme() * 2 * Math.PI);
  const ampleurs = LOBES.map((lobes) => (0.5 + tireur.uniforme()) / lobes);
  const ecart = (angle: number) => LOBES.reduce((s, lobes, k) => s + ampleurs[k] * Math.cos(lobes * angle + phases[k]), 0);
  const plusGrand = Math.max(...Array.from({ length: DIRECTIONS }, (_, k) => ecart((2 * Math.PI * k) / DIRECTIONS)));
  const rayon = (angle: number) => Math.max(0.3, 1 + ((RAYON_MAX - 1) * ecart(angle)) / plusGrand);

  const rayonMoyen = Math.sqrt(cellules / Math.PI);
  const cote = Math.ceil((2 * rayonMoyen * RAYON_MAX) / MULTIPLE_DE_LA_FENETRE + 1) * MULTIPLE_DE_LA_FENETRE;
  const centre = cote / 2;
  const eloignement = Float64Array.from({ length: cote * cote }, (_, i) => {
    const [dx, dy] = [(i % cote) + 0.5 - centre, Math.floor(i / cote) + 0.5 - centre];
    return Math.hypot(dx, dy) / rayon(Math.atan2(dy, dx));
  });
  // Les cellules les moins éloignées, exactement le nombre demandé.
  const ordre = Uint32Array.from(eloignement, (_, i) => i).sort((a, b) => eloignement[a] - eloignement[b] || a - b);
  const dedans = new Uint8Array(cote * cote);
  for (let r = 0; r < cellules; r++) dedans[ordre[r]] = 1;
  return { largeur: cote, hauteur: cote, dedans };
}
