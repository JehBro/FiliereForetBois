// Taxes et contributions (D-0162, R08-12 bis), arrondies au centime le plus proche (D-0204).

import { appliquerTaux, tauxEnDixMilliemes } from '../argent/argent';

export type StadeDeVente = 'sur_pied' | 'bord_de_route' | 'rendu_usine' | 'energie';
export type GroupePlante = 'peuplier' | 'resineux' | 'feuillus';

export interface ParametresImpotSocietes {
  tauxReduit: number;
  plafondTauxReduitCentimes: number;
  tauxNormal: number;
}

const JOURS_PAR_AN = 365; // constante : D-0183, année de jeu de 365 jours

// CVO payée par le propriétaire : le taux dépend du stade de la vente.
export function cvoProprietaire(montantVenteCentimes: number, stade: StadeDeVente, taux: Record<StadeDeVente, number>): number {
  return appliquerTaux(montantVenteCentimes, tauxEnDixMilliemes(taux[stade]));
}

// Une PME paie le taux réduit jusqu'au plafond, le taux normal au-delà ; pas d'impôt sur une perte.
// Chaque taux appliqué à sa tranche s'arrondit (D-0204).
export function impotSocietes(beneficeAnnuelCentimes: number, pme: boolean, parametres: ParametresImpotSocietes): number {
  if (beneficeAnnuelCentimes <= 0) return 0;
  const tauxNormal = tauxEnDixMilliemes(parametres.tauxNormal);
  if (!pme) return appliquerTaux(beneficeAnnuelCentimes, tauxNormal);
  const trancheReduite = Math.min(beneficeAnnuelCentimes, parametres.plafondTauxReduitCentimes);
  return (
    appliquerTaux(trancheReduite, tauxEnDixMilliemes(parametres.tauxReduit)) +
    appliquerTaux(beneficeAnnuelCentimes - trancheReduite, tauxNormal)
  );
}

// Taxe foncière exonérée pendant une durée propre au groupe planté, à compter de la plantation.
export function taxeFonciereDue(
  jour: number,
  plantation: { jour: number; groupe: GroupePlante } | null,
  exonerationAnnees: Record<GroupePlante, number>,
  montantAnnuelCentimes: number,
): number {
  if (plantation === null) return montantAnnuelCentimes;
  const finExoneration = plantation.jour + exonerationAnnees[plantation.groupe] * JOURS_PAR_AN;
  return jour < finExoneration ? 0 : montantAnnuelCentimes;
}

export interface ComptesDeLAnnee {
  recettes: number;
  depenses: number;
  amortissements: number;
  variationDesStocks: number;
}

// D-0293 P9 : un investissement se déduit sur sa durée, un stock qui grossit n'est pas une perte.
export function beneficeImposable({ recettes, depenses, amortissements, variationDesStocks }: ComptesDeLAnnee): number {
  return recettes - depenses - amortissements + variationDesStocks;
}
