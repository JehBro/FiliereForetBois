// Transformation à la scierie (D-0157, lot FOR-13).
//
// P1 : un billon scié donne sciages, connexes et pertes, selon une répartition qui
// est un paramètre par essence. P2 : séchage à l'air libre ou au séchoir ; le sec et
// le vert restent deux produits. P3 : pas de bois de structure sans marquage CE.
// P4 : un équipement ajouté attend son délai ICPE. P5 : chaque lot garde la
// référence du lot de grumes d'origine.

import type { Volume } from '../foret/grandeurs';

export interface Repartition {
  sciages: number;
  connexes: number;
  pertes: number;
}

export interface Debit {
  sciages: Volume;
  connexes: Volume;
  pertes: Volume;
}

export type Debouche = 'structure' | 'emballage' | 'coffrage' | 'palette';

export interface LotDeSciages {
  id: number;
  volume: Volume;
  etat: 'vert' | 'sec';
  depuisJour: number;
  semainesSechageAir: number;
  referenceOrigine: string;
}

export interface Sechoir {
  capaciteParCycle: Volume;
  dureeCycleJours: number;
}

const JOURS_PAR_SEMAINE = 7; // constante : calendrier
const TOLERANCE_SOMME_DES_PARTS = 1e-9; // constante : erreur d'arrondi des parts lues dans le fichier

// Les sciages et les connexes sont arrondis à l'unité de volume ; les pertes prennent
// le reste, pour que le volume scié soit conservé exactement.
export function scier(volumeBillons: Volume, essence: string, repartitions: Record<string, Repartition>): Debit {
  const repartition = repartitions[essence];
  if (repartition === undefined) {
    throw new RangeError(`aucune répartition de sciage pour l'essence « ${essence} » (D-0157 P1)`);
  }
  verifierRepartition(essence, repartition);
  const sciages = Math.round(volumeBillons * repartition.sciages);
  const connexes = Math.round(volumeBillons * repartition.connexes);
  return { sciages, connexes, pertes: volumeBillons - sciages - connexes };
}

function verifierRepartition(essence: string, r: Repartition): void {
  const parts = [r.sciages, r.connexes, r.pertes];
  const somme = parts.reduce((a, b) => a + b, 0);
  if (parts.some((p) => p < 0) || Math.abs(somme - 1) > TOLERANCE_SOMME_DES_PARTS) {
    throw new RangeError(`répartition de sciage invalide pour « ${essence} » : les trois parts doivent faire 1`);
  }
}

export function secherALAir(lots: LotDeSciages[], jour: number): LotDeSciages[] {
  return lots.map((lot) => {
    const sechageFini = jour - lot.depuisJour >= lot.semainesSechageAir * JOURS_PAR_SEMAINE;
    return lot.etat === 'vert' && sechageFini ? { ...lot, etat: 'sec' } : lot;
  });
}

// Lots entiers, dans l'ordre donné : le cycle s'arrête au premier lot vert qui ne
// tient plus dans la capacité restante, sans le doubler par un lot plus petit.
export function cycleDeSechoir(lots: LotDeSciages[], sechoir: Sechoir): LotDeSciages[] {
  let capaciteRestante = sechoir.capaciteParCycle;
  let plein = false;
  return lots.map((lot) => {
    if (lot.etat === 'sec' || plein) return lot;
    if (lot.volume > capaciteRestante) {
      plein = true;
      return lot;
    }
    capaciteRestante -= lot.volume;
    return { ...lot, etat: 'sec' };
  });
}

export function debouches(marquageCE: boolean): Debouche[] {
  const sansMarquage: Debouche[] = ['emballage', 'coffrage', 'palette'];
  return marquageCE ? ['structure', ...sansMarquage] : sansMarquage;
}

export function enService(jourDuDossier: number, delaiMiseEnServiceJours: number, jour: number): boolean {
  return jour >= jourDuDossier + delaiMiseEnServiceJours;
}
