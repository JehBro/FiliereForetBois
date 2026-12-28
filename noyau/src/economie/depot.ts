// Ce que coûte et ce que vaut un dépôt de bois : un terrain et un peu d'équipement (D-0333 P1).

import type { Centimes } from '../argent/argent';
import { valeurComptable } from './actifs';

export type TerrainDeDepot = 'parcelle_du_joueur' | 'agricole' | 'zone_activite';
export type ReliefDUnePlace = 'plaine' | 'colline' | 'montagne';

export interface PrixDUnDepot {
  prixFoncierAgricoleHa: Centimes;
  prixFoncierZoneActiviteM2: Centimes;
  coutEmpierrementM2: Centimes;
}

const M2_PAR_HA = 10_000; // constante : unité de surface

export function prixDuTerrain(surfaceM2: number, terrain: TerrainDeDepot, { prixFoncierAgricoleHa, prixFoncierZoneActiviteM2 }: PrixDUnDepot): Centimes {
  if (terrain === 'parcelle_du_joueur') return 0;
  return Math.round(terrain === 'agricole' ? (surfaceM2 * prixFoncierAgricoleHa) / M2_PAR_HA : surfaceM2 * prixFoncierZoneActiviteM2);
}

export const coutDUnDepot = (surfaceM2: number, terrain: TerrainDeDepot, p: PrixDUnDepot): { foncier: Centimes; equipement: Centimes } => ({
  foncier: prixDuTerrain(surfaceM2, terrain, p),
  equipement: Math.round(surfaceM2 * p.coutEmpierrementM2),
});

// Le terrain garde son prix ; l'équipement s'use.
export const valeurComptableDUnDepot = (foncier: Centimes, equipement: Centimes, ageAnnees: number, dureeAmortissementAnnees: number): Centimes =>
  foncier + valeurComptable(equipement, dureeAmortissementAnnees, ageAnnees);

export const surfaceProductiveApresUnePlace = (surfaceDeLaParcelleHa: number, surfaceDeLaPlaceM2: number): number => surfaceDeLaParcelleHa - surfaceDeLaPlaceM2 / M2_PAR_HA;

// D-0334 P4 : un terrain voisin en vente attendra une version suivante.
export type ReserveFonciere = 'propre_parcelle' | 'reserve_achetee_au_depart' | 'terrain_voisin_en_vente';
export const agrandissementPossible = (reserve: ReserveFonciere | null): boolean => reserve === 'propre_parcelle' || reserve === 'reserve_achetee_au_depart';

// D-0334 P6 : stock_par_m2_place_depot.
export const capaciteDUnePlaceSelonSaSurface = (surfaceM2: number, stockParM2: number): number => surfaceM2 * stockParM2;

// D-0333 P2 : capacite_place_depot_m3.
export const capaciteDUnePlaceDeDepot = (relief: ReliefDUnePlace, table: Record<ReliefDUnePlace, number>): number => table[relief];
