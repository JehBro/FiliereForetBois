// Certification et chaîne de contrôle (R07-16, D-0353 P2).

import { depuisEuros, type Centimes } from '../argent/argent';
import { valeurDeLaTable } from '../parametres';

// La mention « certifié » ne passe à l'acheteur que s'il est certifié en chaîne de contrôle.
export function mentionTransmise(lotCertifie: boolean, acheteurCertifieChaineDeControle: boolean): boolean {
  return lotCertifie && acheteurCertifieChaineDeControle;
}

export type CasDeCoupeRase = 'general' | 'montagne' | 'taillis_peupleraie_plantation_resineuse';

export const surfaceMaxCoupeRaseCertifiee = (cas: CasDeCoupeRase, table: Record<string, number>): number => valeurDeLaTable(table, cas, 'surface_max_coupe_rase_certifiee_ha');

// D-0353 P2 : le seuil le plus strict l'emporte quand une forêt cumule deux cas.
export function surfaceMaxCoupeRasePourUneForet(enMontagne: boolean, taillisPeupleraieOuPlantationResineuse: boolean, table: Record<string, number>): number {
  const cas: CasDeCoupeRase[] = [];
  if (enMontagne) cas.push('montagne');
  if (taillisPeupleraieOuPlantationResineuse) cas.push('taillis_peupleraie_plantation_resineuse');
  if (cas.length === 0) cas.push('general');
  return Math.min(...cas.map((c) => surfaceMaxCoupeRaseCertifiee(c, table)));
}

// Un bois malade ou tombé se coupe sans compter.
export const compteDansLaLimiteDeCoupeRase = (coupeSanitaire: boolean): boolean => !coupeSanitaire;

export const certificationSuspendue = (anneesDepuisLInfraction: number, dureeSuspensionAns: number): boolean => anneesDepuisLInfraction < dureeSuspensionAns;

export interface TrancheDeCotisation {
  ca_min_meur: number;
  ca_max_meur: number | null;
  base_eur: number;
  variable_eur_par_meur: number;
}

const EUROS_PAR_MILLION = 1_000_000; // constante : unité du barème

// D-0365 P1 : base + (chiffre d'affaires − début de la tranche) × part variable. L'audit se paie à part.
export function cotisationChaineDeControle(chiffreDAffairesBoisAnneePasseeEuros: number, bareme: TrancheDeCotisation[]): Centimes {
  const caMeur = chiffreDAffairesBoisAnneePasseeEuros / EUROS_PAR_MILLION;
  const tranche = bareme.find((t) => caMeur >= t.ca_min_meur && (t.ca_max_meur === null || caMeur < t.ca_max_meur));
  if (tranche === undefined) throw new RangeError(`chiffre d'affaires hors du barème : ${chiffreDAffairesBoisAnneePasseeEuros}`);
  return depuisEuros(tranche.base_eur + (caMeur - tranche.ca_min_meur) * tranche.variable_eur_par_meur);
}

// D-0365 P2.
export const scierieBotCertifieeChaineDeControle = (nAchetteQueDuCertifie: boolean): boolean => nAchetteQueDuCertifie;

// D-0365 P3 : ceux qui achètent du bois pour le revendre, scié ou non.
export const peutSeCertifierEnChaineDeControle = (metier: 'scierie' | 'exploitant' | 'negociant' | 'proprietaire' | 'transporteur'): boolean =>
  metier === 'scierie' || metier === 'exploitant' || metier === 'negociant';

// D-0365 P4 : la scierie du joueur compte comme les autres.
export const sertLaDemandeCertifiee = (scierieCertifiee: boolean): boolean => scierieCertifiee;

// D-0368 P1.
export const coutAnnuelDeLaChaineDeControle = (cotisation: Centimes, coutAudit: Centimes): Centimes => cotisation + coutAudit;

const MOIS_COMPTES = 12; // constante : D-0368 P3, douze derniers mois

export interface VenteDeBois {
  montant: Centimes;
  coupeSurPied: boolean;
  ilYAMois: number;
}

// D-0368 P3 : une coupe vendue sur pied est une vente de forestier.
export const chiffreDAffairesCompte = (ventes: VenteDeBois[]): Centimes =>
  ventes.filter((v) => !v.coupeSurPied && v.ilYAMois < MOIS_COMPTES).reduce((s, { montant }) => s + montant, 0);

// D-0368 P3 : le bois venu du dehors n'a pas de mention.
export const mentionDuBoisAchete = (lotCertifie: boolean, achateHorsDuBassin: boolean): boolean => lotCertifie && !achateHorsDuBassin;

export const peutServirLaCommande = (sciageCertifie: boolean, commandeCertifiee: boolean): boolean => sciageCertifie || !commandeCertifiee;

// D-0368 P4 : pour janvier, aucune source ne dit lesquels se certifient.
export const botCertifie = (_metier: 'exploitant' | 'negociant'): boolean => false;
