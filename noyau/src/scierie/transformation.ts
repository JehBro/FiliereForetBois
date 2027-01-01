// Transformation à la scierie (D-0157, lot FOR-13).
//
// P1 : un billon scié donne sciages, connexes et pertes, selon une répartition qui
// est un paramètre par essence. P2 : séchage à l'air libre ou au séchoir ; le sec et
// le vert restent deux produits. P3 : pas de bois de structure sans marquage CE.
// P4 : un équipement ajouté attend son délai ICPE. P5 : chaque lot garde la
// référence du lot de grumes d'origine.

import type { Volume } from '../foret/grandeurs';
import { appliquerTaux, tauxEnDixMilliemes, type Centimes } from '../argent/argent';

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

// ------------------------------------------------------------ valeurs de D-0243

export type RegimeICPE = 'aucun' | 'declaration' | 'enregistrement';

export interface SeuilsICPE {
  declaration: number;
  enregistrement: number;
}

// delai_mise_en_service_icpe_mois : délai selon le régime ; l'enregistrement passe
// par le CODERST avec une chance de chance_coderst, et prend alors plus longtemps.
export interface DelaisICPE {
  declaration: number;
  enregistrement: number;
  enregistrementCoderst: number;
}

// D-0243 P7 : sous le seuil de déclaration, aucun dossier ; jusqu'au seuil
// d'enregistrement compris, déclaration ; au-delà, enregistrement.
export function regimeICPE(puissanceCumuleeKw: number, seuils: SeuilsICPE): RegimeICPE {
  if (puissanceCumuleeKw < seuils.declaration) return 'aucun';
  if (puissanceCumuleeKw <= seuils.enregistrement) return 'declaration';
  return 'enregistrement';
}

export function delaiICPEMois(regime: RegimeICPE, tirage: number, chanceCoderst: number, delais: DelaisICPE): number {
  if (regime === 'aucun') return 0;
  if (regime === 'declaration') return delais.declaration;
  return tirage < chanceCoderst ? delais.enregistrementCoderst : delais.enregistrement;
}

export interface VolumesDuSciage {
  billonsSurEcorce: number;
  ecorce: number;
  scie: number;
  perteDeParc: number;
}

export interface RepartitionDesConnexes {
  plaquettes: number;
  sciures: number;
}

// D-0243 P5 : l'écorce part en écorces ; le reste non scié se partage selon
// repartition_connexes ; la perte de parc part en plaquettes. Rien ne se perd.
export function connexesDuSciage(
  v: VolumesDuSciage,
  repartition: RepartitionDesConnexes,
): { ecorces: number; plaquettes: number; sciures: number } {
  const reste = v.billonsSurEcorce - v.ecorce - v.scie - v.perteDeParc;
  if (!(reste >= 0)) throw new RangeError(`sciage impossible : écorce, sciages et perte dépassent les billons (${reste})`);
  return {
    ecorces: v.ecorce,
    plaquettes: reste * repartition.plaquettes + v.perteDeParc,
    sciures: reste * repartition.sciures,
  };
}

// D-0243 P4 : gros bois hors seuil revendu au marché abstrait, décoté de taux_decote_gros_bois.
export function prixDuGrosBois(prixDuLotCentimes: Centimes, tauxDecote: number): Centimes {
  return prixDuLotCentimes - appliquerTaux(prixDuLotCentimes, tauxEnDixMilliemes(tauxDecote));
}

// D-0243 P4, D-0241 R10 : délai tiré uniformément, en jours entiers, entre les deux
// bornes de delai_revente_gros_bois_semaines, bornes comprises.
export function delaiDeReventeGrosBoisJours(tirage: number, bornesSemaines: [number, number]): number {
  if (!(tirage >= 0 && tirage < 1)) throw new RangeError(`tirage refusé : ${tirage}`);
  const minimum = bornesSemaines[0] * JOURS_PAR_SEMAINE;
  const maximum = bornesSemaines[1] * JOURS_PAR_SEMAINE;
  return minimum + Math.floor(tirage * (maximum - minimum + 1));
}

// D-0243 P8, D-0344 P4 : ce qui manque à l'échéance coûte penalite_retard × sa valeur.
export function penaliteDeRetard(valeurManquanteCentimes: Centimes, taux: number): Centimes {
  return appliquerTaux(valeurManquanteCentimes, tauxEnDixMilliemes(taux));
}

export interface RendementsDeLaLigne {
  parc: number;
  sciage: number;
  tri: number;
}

// D-0243 P2.
export function sciagesEtiquetesParAn(debitM3Jour: number, jours: number, rendements: RendementsDeLaLigne): number {
  return debitM3Jour * jours * rendements.parc * rendements.sciage * rendements.tri;
}

// D-0364 P1 et P2 : l'ancienne ligne ne se revend pas, ni le bâtiment quand la nouvelle est plus petite.
export function prixDuChangementDeLigne(prixNouvelleLigne: Centimes, memeTaille: boolean, { batiment, parc, terrain }: { batiment: Centimes; parc: Centimes; terrain: Centimes }): Centimes {
  return memeTaille ? prixNouvelleLigne : prixNouvelleLigne + Math.max(0, batiment) + Math.max(0, parc) + Math.max(0, terrain);
}

export type EtatDuChangementDeLigne = 'ancienne_ligne' | 'arret' | 'nouvelle_ligne';

// D-0364 P3 : l'arrêt commence le lendemain de la fin du délai ICPE.
export function etatPendantLeChangementDeLigne(memeTaille: boolean, jourDuDossier: number, delaiICPEJours: number, arretSemaines: number, jour: number): EtatDuChangementDeLigne {
  if (memeTaille) return 'nouvelle_ligne';
  const finDuDelai = jourDuDossier + delaiICPEJours;
  if (jour <= finDuDelai) return 'ancienne_ligne';
  return jour <= finDuDelai + arretSemaines * JOURS_PAR_SEMAINE ? 'arret' : 'nouvelle_ligne';
}

export const activitesPendantLArret = (): { scie: boolean; paieSesSalaires: boolean; livreSonStock: boolean } => ({ scie: false, paieSesSalaires: true, livreSonStock: true });

export const salariesPayes = (effectifAncien: number, effectifNouveau: number, etat: EtatDuChangementDeLigne): number => (etat === 'nouvelle_ligne' ? effectifNouveau : effectifAncien);

// D-0368 P5 : sans dossier, l'arrêt commence le lendemain.
export const dossierICPEPourLeChangement = (puissanceAncienneKw: number, puissanceNouvelleKw: number): boolean => puissanceNouvelleKw > puissanceAncienneKw;

export const puissancePourLeDossier = (puissanceLigneKw: number, puissancesSechoirsKw: number[]): number => puissancesSechoirsKw.reduce((s, kw) => s + kw, puissanceLigneKw);

// D-0243 P1, D-0368 P2 : à canters, au joueur comme aux bots.
export const grandeLigneScie = (essenceResineuse: boolean): boolean => essenceResineuse;

export interface PannesParAn {
  grosse_nombre: number;
  grosse_duree_jours: number;
  tres_grosse_nombre: number;
  tres_grosse_duree_jours: number;
}

// D-0392 P2 : les pannes d'une heure n'y sont pas, elles restent dans l'écart de débit de la semaine.
export const joursPerdusParLesPannes = (pannes: PannesParAn): number =>
  pannes.grosse_nombre * pannes.grosse_duree_jours + pannes.tres_grosse_nombre * pannes.tres_grosse_duree_jours;

// D-0392 P2 : le débit connu d'une ligne contient déjà ses pannes ; un jour sans panne, elle scie un peu plus.
export const debitDesJoursSansPanne = (debitMoyen: number, joursDeSciageParAn: number, joursPerdus: number): number =>
  (debitMoyen * joursDeSciageParAn) / (joursDeSciageParAn - joursPerdus);
