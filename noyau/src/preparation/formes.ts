// Règles de forme du bassin tiré : îlots, eau, limite de la forêt (D-0296, D-0301).
// Le générateur les applique, le banc B5 les vérifie.

import { puissance } from '../calcul/fonctions';
import { lireNombre, lireTable, type Parametres } from '../parametres';
import type { SorteDeZone } from './calage';

export type SorteDeVoie = 'route' | 'piste' | 'chemin';

const MOITIE = 0.5; // constante : la moitié des îlots est sous la médiane

export function creerFormesDuBassin(p: Parametres) {
  const ilot = lireTable(p, 'surface_ilot_ha');
  const altitudesLimites = lireTable(p, 'altitude_limite_foret_m');
  const entre = (bas: number, haut: number, part: number) => bas * puissance(haut / bas, part);

  return {
    // P1 : du minimum à la médiane, puis de la médiane au maximum, à rapport constant.
    tirerSurfaceDIlot(tirage: number): number {
      return tirage < MOITIE ? entre(ilot.min, ilot.mediane, tirage / MOITIE) : entre(ilot.mediane, ilot.max, tirage / MOITIE - 1);
    },
    // P3 : un chemin se voit, sans effet sur la desserte ni sur le débardage.
    compteDansLaDesserte: (voie: SorteDeVoie): boolean => voie !== 'chemin',
    compteDansLeDebardage: (voie: SorteDeVoie): boolean => voie !== 'chemin',
    densiteDeCoursDEau: (longueurKm: number, surfaceKm2: number): number => longueurKm / surfaceKm2,
    densiteAcceptee: (mesuree: number, cible: number, tolerance: number): boolean => mesuree >= cible * (1 - tolerance) && mesuree <= cible * (1 + tolerance),
    densiteVisee: { cible: lireNombre(p, 'densite_cours_d_eau_km_km2'), tolerance: lireNombre(p, 'tolerance_densite_cours_d_eau') },
    parcelleValide: ({ traverseUnCoursDEau }: { traverseUnCoursDEau: boolean }): boolean => !traverseUnCoursDEau,
    franchissable: (voie: SorteDeVoie | null, pont: boolean): boolean => pont && voie !== null && voie !== 'chemin',
    planDEauValide: ({ coursDEauRaccordes }: { coursDEauRaccordes: number }): boolean => coursDEauRaccordes > 0,
    uniteDeForetValide: (sortesDesVoisins: SorteDeZone[]): boolean => sortesDesVoisins.some((s) => s !== 'eau'),
    // D-0301 P6 : pas de limite dans les régions que le fichier ne nomme pas.
    foretPossible: (region: string, altitudeM: number): boolean => altitudeM <= (altitudesLimites[region] ?? Infinity),
  };
}
