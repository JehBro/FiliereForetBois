/**
 * Données de test de la forêt. Ce sont des VALEURS DE TEST : celles des courbes
 * reprennent les valeurs de départ de SP-03 (chênes, taillis) seulement pour
 * avoir des ordres de grandeur réalistes ; les répartitions sont inventées pour
 * rendre les tests lisibles. Aucun test ne fige un PARAMÈTRE du jeu.
 */
import { Croissance, Grandeurs } from './branchement';
import type { EtatParcelleReguliere, LoisDuType, TauxParCapital, TrancheDeRepartition } from './contrat';

export const LONGUEURS_DES_MOIS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]; // D-0183

/** Toute la croissance dans une seule classe : pratique pour suivre la mortalité. */
export function toutDansLaClasse(indice: number): TrancheDeRepartition[] {
  const parts = [0, 0, 0, 0, 0, 0, 0];
  parts[indice] = 1;
  return [{ reference: 0, parts }];
}

export const TRANCHES_DE_TEST: TrancheDeRepartition[] = [
  { reference: 30, parts: [0.4, 0.4, 0.2, 0, 0, 0, 0] },
  { reference: 50, parts: [0.1, 0.3, 0.4, 0.2, 0, 0, 0] },
  { reference: 70, parts: [0, 0.2, 0.3, 0.3, 0.2, 0, 0] },
];

export const LOIS_CHENES_DE_TEST: LoisDuType = {
  courbeSurPied: { A: 270, k: 0.021, c: 1.7 },
  courbeProductionTotale: { A: 1097, k: 0.004, c: 1.2 },
  facteurDensiteMax: 1.37,
  seuilSousDensite: 0.5,
  densiteOptimale: 0.7,
  gainDensiteOptimale: 1.16,
  repartitionCroissance: TRANCHES_DE_TEST,
};

export const LOIS_TAILLIS_DE_TEST: LoisDuType = {
  ...LOIS_CHENES_DE_TEST,
  courbeSurPied: { A: 80, k: 0.015, c: 1.5 },
  courbeProductionTotale: { A: 80, k: 0.015, c: 1.5 },
  facteurDensiteMax: 1.55,
};

/** Taux feuillus de SP-03 (D-0189), comme valeurs de test. */
export const TAUX_FEUILLUS_DE_TEST: TauxParCapital[] = [
  { capitalMin: 0, taux: 0.071 },
  { capitalMin: 50, taux: 0.041 },
  { capitalMin: 100, taux: 0.033 },
  { capitalMin: 150, taux: 0.03 },
  { capitalMin: 200, taux: 0.025 },
  { capitalMin: 300, taux: 0.023 },
];

/** La formule de R03-05, calculée côté test pour comparer. */
export function courbeAttendue(courbe: { A: number; k: number; c: number }, t: number): number {
  return courbe.A * Math.pow(1 - Math.exp(-courbe.k * t), courbe.c);
}

export function m3(volume: number): number {
  return Grandeurs.versM3ParHa(volume);
}

export function volumes(m3ParClasse: number[]): number[] {
  return m3ParClasse.map((v) => Grandeurs.depuisM3ParHa(v));
}

export function surPiedM3(etat: { volumeParClasse: number[] }): number {
  return m3(Croissance.volumeSurPied(etat));
}

/** Une parcelle régulière de test : sur-pied réparti dans les classes données, P donnée. */
export function parcelleReguliere(options: {
  ageAnnees: number;
  m3ParClasse: number[];
  productionTotaleM3: number;
  fertilite?: number;
  traitement?: 'regulier' | 'taillis';
}): EtatParcelleReguliere {
  return {
    traitement: options.traitement ?? 'regulier',
    ageJours: Math.round(options.ageAnnees * 365),
    productionTotale: Grandeurs.depuisM3ParHa(options.productionTotaleM3),
    volumeParClasse: volumes(options.m3ParClasse),
    fertilite: options.fertilite ?? 1,
  };
}

/** Répartit un volume sur pied dans les classes 10 à 40 (25 % chacune). */
export function enQuatreClasses(totalM3: number): number[] {
  const quart = totalM3 / 4;
  return [quart, quart, quart, quart, 0, 0, 0];
}

export const MOIS_DE_31_JOURS = { joursDuMois: 31, effetAnnee: 1 };

/** Tolérance de lecture : le noyau compte en entiers à précision fixe. */
export const TOLERANCE_M3 = 0.01;
