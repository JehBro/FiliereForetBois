// Obligation légale de débroussaillement (D-0232 I5, S-0099).

import type { Centimes } from '../argent/argent';

const DISTANCE_AU_BOIS_DE_L_OBLIGATION_M = 200; // constante : D-0232 I5 (S-0099), constructions à moins de 200 m des bois
const LARGEUR_AUTOUR_DES_CONSTRUCTIONS_M = 50; // constante : D-0232 I5 (S-0099)
const LARGEUR_SI_LA_COMMUNE_L_A_DECIDE_M = 100; // constante : D-0232 I5 (S-0099)
const LARGEUR_LE_LONG_DES_ACCES_M = 10; // constante : D-0232 I5 (S-0099)

export function largeurADebroussailler(distanceAuBoisM: number, communeA100m: boolean): number {
  if (distanceAuBoisM >= DISTANCE_AU_BOIS_DE_L_OBLIGATION_M) return 0;
  return communeA100m ? LARGEUR_SI_LA_COMMUNE_L_A_DECIDE_M : LARGEUR_AUTOUR_DES_CONSTRUCTIONS_M;
}

export function largeurLeLongDesAcces(): number {
  return LARGEUR_LE_LONG_DES_ACCES_M;
}

// D-0232 I5 : amende par m² non débroussaillé (plafond légal, faute de barème)
// et exécution d'office au coût du catalogue ; jamais bloqué (D-0161).
export function sanctionDebroussaillement(
  surfaceNonFaiteM2: number,
  coutCatalogueParM2: Centimes,
  amendeParM2: Centimes,
): { amende: Centimes; executionDOffice: Centimes; bloque: boolean } {
  return {
    amende: Math.round(surfaceNonFaiteM2 * amendeParM2),
    executionDOffice: Math.round(surfaceNonFaiteM2 * coutCatalogueParM2),
    bloque: false,
  };
}
