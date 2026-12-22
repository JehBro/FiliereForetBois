// Marché des forêts tenu par les bots (I-0061 §10, D-0061, D-0224).

import { appliquerTaux, tauxEnDixMilliemes } from '../argent/argent';
import { puissance } from '../calcul/fonctions';
import { auCentime, type Tirage } from './moule';

export type ArchetypeProprietaire = 'A1' | 'A2' | 'A3' | 'A4' | 'public';

export interface CoupeAVenir {
  dansAnnees: number;
  montant: number;
}

export interface ParametresMarcheDesForets {
  droitsMutationForet: number; // droits_mutation_foret (S-0287)
  fraisNotairePct: number; // frais_notaire_pct
  fraisVentePct: number; // frais_vente_pct
  urgenceMutation: number; // urgence_mutation
  delaiVenteMutationAnnees: number; // delai_vente_mutation
  urgenceRendement: number;
  tauxRendementCibleA4: number; // taux_rendement_cible_A4 (S-0288)
}

const HORIZON_IRREGULIER_ANNEES = 30; // constante : D-0224 V1, valeur d'avenir sur 30 ans en irrégulier
const ANNEES_SOUS_LA_CIBLE_POUR_VENDRE = 2; // constante : D-0224 V5, deux ans de suite

// I-0061 §10 : A1 et A2 vendent sur un événement de vie, tiré chaque année.
export function vendSurEvenementDeVie(archetype: ArchetypeProprietaire, tauxMutationAnnuel: number, tirage: Tirage): boolean {
  if (archetype !== 'A1' && archetype !== 'A2') return false;
  return tirage.uniforme() < tauxMutationAnnuel;
}

// D-0224 V5 : (recettes nettes moyennes sur 5 ans + hausse annuelle moyenne de l'estimation) / estimation.
export function rendementA4(recettesNettesMoyennes: number, hausseAnnuelleMoyenne: number, estimationActuelle: number): number {
  if (!(estimationActuelle > 0)) throw new RangeError(`estimation refusée : ${estimationActuelle}`);
  return (recettesNettesMoyennes + hausseAnnuelleMoyenne) / estimationActuelle;
}

// D-0224 V5 : A4 met en vente si son rendement reste sous la cible deux ans de suite.
export function a4Vend(rendementsParAn: number[], p: ParametresMarcheDesForets): boolean {
  const derniers = rendementsParAn.slice(-ANNEES_SOUS_LA_CIBLE_POUR_VENDRE);
  return derniers.length === ANNEES_SOUS_LA_CIBLE_POUR_VENDRE && derniers.every((r) => r < p.tauxRendementCibleA4);
}

// I-0061 §10 et §13 : A4 et les bots intégrés achètent des forêts.
export function peutAcheterUneForet(archetype: ArchetypeProprietaire | 'scierie' | 'autre', integre: boolean): boolean {
  return archetype === 'A4' || integre;
}

// D-0224 V1 : coupes du traitement par défaut actualisées au taux de l'acteur ;
// en irrégulier, sur 30 ans seulement. Arrondi une fois, sur la somme.
export function valeurDAvenir(coupes: CoupeAVenir[], tauxActualisation: number, irregulier: boolean): number {
  const retenues = irregulier ? coupes.filter((c) => c.dansAnnees <= HORIZON_IRREGULIER_ANNEES) : coupes;
  const somme = retenues.reduce((total, c) => total + c.montant / puissance(1 + tauxActualisation, c.dansAnnees), 0);
  return auCentime(somme);
}

// D-0224 V1 : fonds + le plus grand de la valeur de consommation et de la valeur d'avenir.
export function estimation(prixFondsHa: number, surfaceHa: number, valeurDeConsommation: number, valeurDAvenirDuPeuplement: number): number {
  return auCentime(prixFondsHa * surfaceHa) + Math.max(valeurDeConsommation, valeurDAvenirDuPeuplement);
}

// D-0224 V2, V4 : l'acheteur paie au plus un prix tel que prix + droits + notaire = estimation.
export function limiteAcheteur(estimationDeLaForet: number, p: ParametresMarcheDesForets): number {
  return auCentime(estimationDeLaForet / (1 + p.droitsMutationForet + p.fraisNotairePct));
}

// D-0224 V4 : droits et notaire, proportionnels au prix, à la charge de l'acheteur.
export function coutPourLAcheteur(prix: number, p: ParametresMarcheDesForets): number {
  return prix + appliquerTaux(prix, tauxEnDixMilliemes(p.droitsMutationForet)) + appliquerTaux(prix, tauxEnDixMilliemes(p.fraisNotairePct));
}

// D-0224 V4 : le vendeur paie frais_vente_pct.
export function netPourLeVendeur(prix: number, p: ParametresMarcheDesForets): number {
  return prix - appliquerTaux(prix, tauxEnDixMilliemes(p.fraisVentePct));
}

// D-0224 V3 : espoir = estimation × (1 + ecart_espoir).
export function espoirVendeur(estimationDeLaForet: number, ecartEspoir: number): number {
  return auCentime(estimationDeLaForet * (1 + ecartEspoir));
}

// D-0224 V3 : après un événement de vie, de urgence_mutation à 1 en delai_vente_mutation ;
// pour rendement insuffisant, une urgence fixe.
export function urgenceVendeur(
  motif: 'evenement_de_vie' | 'rendement_insuffisant',
  anneesDepuisLeMotif: number,
  p: ParametresMarcheDesForets,
): number {
  if (motif === 'rendement_insuffisant') return p.urgenceRendement;
  const avancement = Math.min(1, Math.max(0, anneesDepuisLeMotif / p.delaiVenteMutationAnnees));
  return p.urgenceMutation + (1 - p.urgenceMutation) * avancement;
}
