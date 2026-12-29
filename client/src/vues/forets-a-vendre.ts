// La liste des forêts à vendre et ses filtres (V3, D-0273 point 1).

import type { ForetAVendre as ForetDuNoyau } from '../../../noyau/src/partie-assemblee/vue-des-parcelles';
import type { DateDeJeu } from './bassin';
import type { ForetAGerer } from './gestion';

export type ForetAVendre = ForetDuNoyau<DateDeJeu>;

// Ce que rend le serveur : les forêts à vendre, et celles dont le propriétaire cherche un gestionnaire.
export interface MarcheDesForets {
  forets: ForetAVendre[];
  aGerer: ForetAGerer[];
}

export interface Filtre {
  type: string | null;
  surfaceMinHa: number | null;
  prixMaxCentimes: number | null;
  prixHaMaxCentimes: number | null;
  distanceMaxKm: number | null;
}

export type Tri = 'prix' | 'prixHa' | 'surface' | 'distance';

export interface LigneDeForet extends ForetAVendre {
  prixHaCentimes: number;
  // null tant que le joueur ne possède rien.
  distanceKm: number | null;
}

export const SANS_FILTRE: Filtre = { type: null, surfaceMinHa: null, prixMaxCentimes: null, prixHaMaxCentimes: null, distanceMaxKm: null };

export function lignesDesForets(forets: ForetAVendre[], distanceKm: (unite: number) => number | null): LigneDeForet[] {
  return forets.map((f) => ({ ...f, prixHaCentimes: f.prixDemandeCentimes / f.surfaceHa, distanceKm: distanceKm(f.unite) }));
}

const CLES: Record<Tri, (f: LigneDeForet) => number> = {
  prix: (f) => f.prixDemandeCentimes,
  prixHa: (f) => f.prixHaCentimes,
  // Les grandes d'abord : elles sont plus rares.
  surface: (f) => -f.surfaceHa,
  distance: (f) => f.distanceKm ?? 0,
};

export function filtrerEtTrier(lignes: LigneDeForet[], filtre: Filtre, tri: Tri): LigneDeForet[] {
  const sous = (valeur: number, max: number | null) => max === null || valeur <= max;
  return lignes
    .filter((f) => (filtre.type === null || f.type === filtre.type) && f.surfaceHa >= (filtre.surfaceMinHa ?? 0)
      && sous(f.prixDemandeCentimes, filtre.prixMaxCentimes) && sous(f.prixHaCentimes, filtre.prixHaMaxCentimes) && sous(f.distanceKm ?? 0, filtre.distanceMaxKm))
    .sort((a, b) => CLES[tri](a) - CLES[tri](b) || a.unite - b.unite);
}
