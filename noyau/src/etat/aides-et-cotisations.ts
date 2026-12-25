// Aides, cotisations et recettes publiques d'une forêt (SP-08 R08-21, SP-09 R09-04, R09-11).

import { appliquerTaux, tauxEnDixMilliemes, type Centimes } from '../argent/argent';

export interface ParametresAideAuRenouvellement {
  tauxAide: number; // taux_aide_renouvellement
  bonusCertification: number; // bonus_certification
  delaiAnnees: number;
}

// R08-21 : l'aide couvre une part des travaux, plus un bonus pour une forêt
// certifiée ; elle est retirée si les travaux ne sont pas finis dans le délai.
export function aideAuRenouvellement(
  coutTravaux: Centimes,
  certifiee: boolean,
  anneesPourFinir: number | null,
  p: ParametresAideAuRenouvellement,
): Centimes {
  if (anneesPourFinir === null || anneesPourFinir > p.delaiAnnees) return 0;
  const taux = p.tauxAide + (certifiee ? p.bonusCertification : 0);
  return appliquerTaux(coutTravaux, tauxEnDixMilliemes(taux));
}

// D-0066, D-0331 P5 : une forêt détruite se reconstitue comme une forêt coupée, avec la même aide.
export const reconstitutionApres = (_cause: 'coupe_finale' | 'tempete' | 'feu'): { obligatoire: boolean; aideAutomatique: boolean } => ({ obligatoire: true, aideAutomatique: true });

// R09-04, D-0084 : cotisation par hectare et par an, en zone à risque d'incendie seulement.
export function cotisationDFCI(surfaceHa: number, enZoneARisque: boolean, cotisationParHa: Centimes): Centimes {
  return enZoneARisque ? Math.round(surfaceHa * cotisationParHa) : 0;
}

// R09-11, D-0090 : location de chasse touchée par le propriétaire, par hectare.
export function locationDeChasse(surfaceHa: number, loyerParHa: Centimes): Centimes {
  return Math.round(surfaceHa * loyerParHa);
}
