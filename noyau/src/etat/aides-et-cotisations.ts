// Aides, cotisations et recettes publiques d'une forêt (SP-08 R08-21, SP-09 R09-04, R09-11).

import { appliquerTaux, depuisEuros, tauxEnDixMilliemes, type Centimes } from '../argent/argent';
import type { CauseDeChablis } from '../foret/chablis';

const JOURS_PAR_AN = 365; // constante : année de jeu, D-0183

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

// D-0066, D-0331 P5 : une forêt détruite se reconstitue comme une forêt coupée. D-0348 P1 : seule la
// forêt détruite a droit à l'aide, sur dossier.
export const reconstitutionApres = (cause: 'coupe_finale' | CauseDeChablis): { obligatoire: boolean; dossierDAideOuvert: boolean } => ({ obligatoire: true, dossierDAideOuvert: cause !== 'coupe_finale' });

export interface AideAuTransportDesChablis {
  distance_min_km: number;
  distance_plafond_km: number;
  montant_plafond_eur_t: number;
}

// D-0369 P3 : les aides de 2009. Le saut à la distance minimale est voulu, il vient de la circulaire.
export function aideTransportChablisParTonne(distanceKm: number, parVoieDEau: boolean, p: AideAuTransportDesChablis): Centimes {
  if (parVoieDEau || distanceKm >= p.distance_plafond_km) return depuisEuros(p.montant_plafond_eur_t);
  if (distanceKm < p.distance_min_km) return 0;
  return depuisEuros((p.montant_plafond_eur_t * distanceKm) / p.distance_plafond_km);
}

export const aideRuptureDeCharge = (tonnes: number, dejaAideePourCeVolume: boolean, montantEurParTonne: number): Centimes =>
  (dejaAideePourCeVolume ? 0 : depuisEuros(tonnes * montantEurParTonne));

export const aideStockageChablis = (coutDeLAire: Centimes, tonnesStockees: number, taux: number, plafondEurParTonne: number): Centimes =>
  Math.min(appliquerTaux(coutDeLAire, tauxEnDixMilliemes(taux)), depuisEuros(tonnesStockees * plafondEurParTonne));

// D-0370 P2 : tout dépôt arrosé, sans taille minimale ; les tonnes sont ce qu'il peut tenir, et le terrain n'est pas aidé.
export const aideStockageDUnDepot = ({ arrose, capaciteT, coutAmenagement }: { arrose: boolean; capaciteT: number; coutAmenagement: Centimes }, taux: number, plafondEurParTonne: number): Centimes =>
  (arrose ? aideStockageChablis(coutAmenagement, capaciteT, taux, plafondEurParTonne) : 0);

// D-0370 P5 : elles s'ouvrent quelques semaines après la tempête, mais leur durée se compte depuis elle.
// Le même jour, à la fin de la durée, est exclu.
export const aidesChablisEnVigueur = ({ tempeteLe, ouvertesLe }: { tempeteLe: number; ouvertesLe: number }, jour: number, dureeAns: number): boolean =>
  jour >= ouvertesLe && jour < tempeteLe + dureeAns * JOURS_PAR_AN;

export const tonnesEnM3 = (tonnes: number, densiteVerteTParM3: number): number => tonnes / densiteVerteTParM3;

// R09-04, D-0084 : cotisation par hectare et par an, en zone à risque d'incendie seulement.
export function cotisationDFCI(surfaceHa: number, enZoneARisque: boolean, cotisationParHa: Centimes): Centimes {
  return enZoneARisque ? Math.round(surfaceHa * cotisationParHa) : 0;
}

// R09-11, D-0090 : location de chasse touchée par le propriétaire, par hectare.
export function locationDeChasse(surfaceHa: number, loyerParHa: Centimes): Centimes {
  return Math.round(surfaceHa * loyerParHa);
}
