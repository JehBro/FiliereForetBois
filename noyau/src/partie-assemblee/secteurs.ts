// Les quatre quarts du bassin, pour dire où est le bois sans montrer chaque forêt (U-0129 à U-0131).

import type { Monde } from './monde';

export type Secteur = 'nord_ouest' | 'nord_est' | 'sud_ouest' | 'sud_est';
export const SECTEURS: Secteur[] = ['nord_ouest', 'nord_est', 'sud_ouest', 'sud_est'];

// Autour du milieu des forêts ; y croît vers le sud.
export function creerSecteurs({ unites }: Pick<Monde, 'unites'>): (unite: number) => Secteur {
  const milieu = (coordonnee: 'x' | 'y') => {
    const [min, max] = unites.reduce(([bas, haut], { centre }) => [Math.min(bas, centre[coordonnee]), Math.max(haut, centre[coordonnee])], [Infinity, -Infinity]);
    return (min + max) / 2; // constante : milieu d'un intervalle
  };
  const [x, y] = [milieu('x'), milieu('y')];
  return (unite) => {
    const { centre } = unites[unite];
    return `${centre.y < y ? 'nord' : 'sud'}_${centre.x < x ? 'ouest' : 'est'}`;
  };
}
