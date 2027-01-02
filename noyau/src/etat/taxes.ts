// Taxes et contributions (D-0162, R08-12 bis), arrondies au centime le plus proche (D-0204).

import { appliquerTaux, depuisEuros, tauxEnDixMilliemes, type Centimes } from '../argent/argent';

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

// D-0403 P3 : la taxe foncière n'est qu'une part de l'impôt forfaitaire ; l'exonération ne porte que sur elle.
export function impotForfaitaireDu(
  jour: number,
  plantation: { jour: number; groupe: GroupePlante } | null,
  exonerationAnnees: Record<GroupePlante, number>,
  p: { impotForfaitaireHaCentimes: Centimes; surfaceHa: number; partTaxeFonciere: number },
): Centimes {
  const impot = Math.round(p.impotForfaitaireHaCentimes * p.surfaceHa);
  const taxeFonciere = appliquerTaux(impot, tauxEnDixMilliemes(p.partTaxeFonciere));
  return impot - taxeFonciere + taxeFonciereDue(jour, plantation, exonerationAnnees, taxeFonciere);
}

export type PeuplementImpose =
  | { traitement: 'futaie_reguliere'; essences: { groupe: GroupePlante; partSurface: number; ageAns: number }[] }
  | { traitement: 'taillis' }
  | { traitement: 'futaie_irreguliere' };

// D-0405 P2 et P3 : l'exonération suit l'âge du peuplement, planté ou régénéré, essence par essence. En futaie
// irrégulière, sa période se renouvelle d'elle-même (D-0406) : elle ne finit qu'avec ce traitement.
export function partExonereeDeLaTaxeFonciere(peuplement: PeuplementImpose, exonerationAnnees: Record<GroupePlante, number>, irreguliere: { part: number }): number {
  if (peuplement.traitement === 'taillis') return 0;
  if (peuplement.traitement === 'futaie_irreguliere') return irreguliere.part;
  return peuplement.essences.reduce((s, { groupe, partSurface, ageAns }) => (ageAns < exonerationAnnees[groupe] ? s + partSurface : s), 0);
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

export interface ReportDesDeficits {
  plafond_annuel_euros: number;
  part_du_benefice_au_dela: number;
}

// D-0331 P6 : une perte s'impute sur les bénéfices suivants, sans limite de durée, mais une
// grosse année paie toujours quelque chose.
export function deductionDesDeficits(beneficeAvantReport: Centimes, deficitsReportes: Centimes, p: ReportDesDeficits): { deduction: Centimes; resteAReporter: Centimes } {
  const benefice = Math.max(0, beneficeAvantReport);
  const plafond = depuisEuros(p.plafond_annuel_euros);
  const deductible = Math.min(benefice, plafond) + appliquerTaux(Math.max(0, benefice - plafond), tauxEnDixMilliemes(p.part_du_benefice_au_dela));
  const deduction = Math.min(deductible, deficitsReportes);
  return { deduction, resteAReporter: deficitsReportes - deduction };
}

// D-0331 P6 : l'âge du matériel d'un prestataire du bassin n'est pas suivi ; il s'amortit
// comme s'il était toujours remplacé à temps.
export const amortissementDuMaterielDUnPrestataire = (valeurNeuve: Centimes, dureeAnnees: number, _ageAnnees: number): Centimes => Math.round(valeurNeuve / dureeAnnees);
