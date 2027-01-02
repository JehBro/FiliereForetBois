// Le sec et le vert sont deux produits (D-0348 P2, D-0182).

import type { Centimes } from '../argent/argent';
import { estUnMoisDeChauffe } from '../bots/debouches-exterieurs';
import { valeurDeLaTable } from '../parametres';

export const partDemandeSechee = (famille: string, table: Record<string, number>): number => valeurDeLaTable(table, famille, 'part_demande_sechee');

export type VoieDeSechage = 'sechoir' | 'secheur_du_dehors' | 'air' | 'vert';

// D-0362 P3, P5 : ce qui ne se demande pas sec ne passe jamais au séchoir, ni ici ni dehors.
export function voiesPourDesSciages(famille: string, table: Record<string, number>, placeAuSechoir: boolean): VoieDeSechage[] {
  if (partDemandeSechee(famille, table) === 0) return ['vert', 'air'];
  return placeAuSechoir ? ['sechoir', 'air'] : ['secheur_du_dehors', 'air'];
}

// D-0405 P1 : la saison de chauffe, selon le mois où le bois est mis à l'air.
export const saisonDuSechageALAir = (mois: number): 'ete' | 'hiver' => (estUnMoisDeChauffe(mois) ? 'hiver' : 'ete');

// D-0403 P4 : en semaines, selon la saison où le bois est mis à sécher. Dehors, il n'attend ni cellule ni chaudière.
export const dureeDuSechageALAir = (groupe: 'resineux' | 'feuillus', saison: 'ete' | 'hiver', table: Record<string, number>): number =>
  valeurDeLaTable(table, `${groupe}_${saison}`, 'duree_sechage_air_semaines');

const JOURS_PAR_AN = 365; // constante : année de jeu, D-0183

// D-0352 P2 : au départ, sécher ne rapporte que ce que l'énergie et le séchoir coûtent ; ensuite, chaque
// produit a son marché.
export const indiceDeDepartDuSec = (prixDeReferenceVert: Centimes, coutEnergieSechageM3: Centimes, coutDuSechoirM3: Centimes): Centimes =>
  prixDeReferenceVert + coutEnergieSechageM3 + coutDuSechoirM3;

export const coutDuSechoirAuM3 = (prixSechoir: Centimes, dureeAmortissementAns: number, tauxEntretienAnnuel: number, volumeSecheParCelluleParAnM3: number): Centimes =>
  Math.round((prixSechoir / dureeAmortissementAns + prixSechoir * tauxEntretienAnnuel) / volumeSecheParCelluleParAnM3);

// D-0352 P3 : une famille qui ne se demande que sèche se vend verte à un sécheur, hors du bassin.
export const prixDuVertVenduAuSecheur = (prixDuSec: Centimes, coutEnergieSechageM3: Centimes, coutDuSechoirM3: Centimes): Centimes =>
  prixDuSec - coutEnergieSechageM3 - coutDuSechoirM3;

// Un séchoir tourne jour et nuit, week-end compris.
export const volumeSecheParCelluleParAn = (capaciteSechoirM3: number, dureeCycleJours: number): number => (capaciteSechoirM3 * JOURS_PAR_AN) / dureeCycleJours;

// D-0352 P1 : une scierie part avec les cellules qu'il lui faut.
export const cellulesDeSechoirAuDepart = (volumeSecheParAnM3: number, volumeSecheParCelluleM3: number): number => Math.ceil(volumeSecheParAnM3 / volumeSecheParCelluleM3);
