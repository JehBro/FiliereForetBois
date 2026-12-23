// Croissance de la forêt : courbes par âge et volume par classe de diamètre.
//
// Les éclaircies sont dans eclaircie.ts.

import { exponentielle, puissance } from '../calcul/fonctions';
import { depuisM3ParHa, versM3ParHa, type VolumeParHa } from './grandeurs';

// Courbe A × (1 − exp(−k × t))^c, t = âge total en années (R03-05, D-0109, D-0110).
export interface CourbeParAge {
  A: number;
  k: number;
  c: number;
}

// Part de la croissance qui va dans chaque classe de diamètre, pour une
// tranche d'âge (régulier) ou de capital (irrégulier). D-0180, I-0060 D3.
export interface TrancheDeRepartition {
  reference: number;
  parts: number[];
}

export interface EtatParcelleReguliere {
  traitement: 'regulier' | 'taillis';
  ageJours: number;
  productionTotale: VolumeParHa;
  volumeParClasse: VolumeParHa[];
  // Multiplicateur de croissance de la station, 1 = médiane du type (multiplicateurDeCroissance).
  fertilite: number;
  // Volume au premier jour de la partie : le plafond ne descend jamais dessous (D-0284 P1).
  // Absent pour un peuplement né pendant la partie.
  volumeDeDepart?: VolumeParHa;
}

export interface EtatParcelleIrreguliere {
  traitement: 'irregulier';
  groupe: 'feuillus' | 'resineux';
  volumeParClasse: VolumeParHa[];
  fertilite: number;
}

// Lois d'un type de peuplement : toutes leurs valeurs sont des PARAMÈTRES.
export interface LoisDuType {
  courbeSurPied: CourbeParAge;
  courbeProductionTotale: CourbeParAge;
  facteurDensiteMax: number; // D-0124
  seuilSousDensite: number; // D-0121
  densiteOptimale: number; // D-0152 C2
  gainDensiteOptimale: number; // D-0152 C2
  repartitionCroissance: TrancheDeRepartition[];
}

// Taux d'accroissement annuel d'une classe de capital (D-0189 T2).
export interface TauxParCapital {
  capitalMin: number;
  taux: number;
}

// Ce qui change d'un mois à l'autre : sa longueur (D-0183) et l'effet année de la région (D-0152 C1).
export interface MoisDeCroissance {
  joursDuMois: number;
  effetAnnee: number;
}

export interface ResultatDePas<E> {
  etat: E;
  // Volume mort pendant le pas (auto-éclaircie au plafond), versé au bois mort (D-0152).
  mortalite: VolumeParHa;
}

const SECHERESSE_MOYENNE = 0.3989; // constante : moyenne de max(0, −z) pour z en cloche, 1/√(2π) (D-0287)
const JOURS_PAR_AN = 365; // constante : année de jeu de 365 jours, D-0183

// Valeur de la courbe en m³/ha, sans arrondi : sert aux différences d'un mois à l'autre.
function valeurCourbeM3(courbe: CourbeParAge, ageAnnees: number): number {
  if (!Number.isFinite(ageAnnees) || ageAnnees < 0) throw new RangeError(`âge refusé : ${ageAnnees}`);
  const avancement = 1 - exponentielle(-courbe.k * ageAnnees);
  return courbe.A * puissance(avancement, courbe.c);
}

export function volumeCourbe(courbe: CourbeParAge, ageAnnees: number): VolumeParHa {
  return depuisM3ParHa(valeurCourbeM3(courbe, ageAnnees));
}

// D-0284 P2 : une station fertile pousse plus vite, selon l'indice de hauteur (I-0036,
// 1 = médiane du type) et l'exposant mesuré sur l'inventaire pour le type.
export function multiplicateurDeCroissance(indiceDeFertilite: number, exposantDuType: number): number {
  if (!(indiceDeFertilite > 0)) throw new RangeError(`indice de fertilité refusé : ${indiceDeFertilite}`);
  return puissance(indiceDeFertilite, exposantDuType);
}

// D-0284 P1 (amende D-0124) : plafond du volume sur pied propre à l'unité, en m³/ha. Une
// forêt déjà plus dense au départ garde son volume.
export function plafondDeLUnite(
  volumeCourbeM3Ha: number,
  facteurDensiteMax: number,
  multiplicateurFertilite: number,
  volumeDeDepartM3Ha: number,
): number {
  return Math.max(volumeCourbeM3Ha * facteurDensiteMax * multiplicateurFertilite, volumeDeDepartM3Ha);
}

function plafondDeLEtat(etat: EtatParcelleReguliere, lois: LoisDuType, ageAnnees: number): VolumeParHa {
  const plafond = plafondDeLUnite(
    volumeCourbe(lois.courbeSurPied, ageAnnees),
    lois.facteurDensiteMax,
    etat.fertilite,
    etat.volumeDeDepart ?? 0,
  );
  return Math.round(plafond);
}

export function volumeSurPied(etat: { volumeParClasse: VolumeParHa[] }): VolumeParHa {
  return etat.volumeParClasse.reduce((total, volume) => total + volume, 0);
}

// Parts de croissance à un âge (ou un capital) donné : linéaires entre deux
// tranches, celles de la tranche du bord avant la première et après la dernière.
// « Interpolée entre les tranches » est décidé (I-0060 D3) ; la forme linéaire
// est celle que proposent les tests du registre.
export function repartitionA(reference: number, tranches: TrancheDeRepartition[]): number[] {
  if (tranches.length === 0) throw new Error('répartition : aucune tranche');
  const triees = [...tranches].sort((a, b) => a.reference - b.reference);
  const premiere = triees[0];
  const derniere = triees[triees.length - 1];
  if (reference <= premiere.reference) return [...premiere.parts];
  if (reference >= derniere.reference) return [...derniere.parts];
  const indiceSuivante = triees.findIndex((tranche) => tranche.reference > reference);
  const avant = triees[indiceSuivante - 1];
  const apres = triees[indiceSuivante];
  const poids = (reference - avant.reference) / (apres.reference - avant.reference);
  return avant.parts.map((part, classe) => part + (apres.parts[classe] - part) * poids);
}

// Retire un volume en partant des plus petites classes (I-0060 D4).
function retirerParLeBas(volumeParClasse: VolumeParHa[], volume: VolumeParHa): VolumeParHa[] {
  let resteARetirer = volume;
  return volumeParClasse.map((volumeDeLaClasse) => {
    const retire = Math.min(volumeDeLaClasse, resteARetirer);
    resteARetirer -= retire;
    return retire;
  });
}

// Répartit un volume entier entre les classes, en proportion de leurs poids.
// Les arrondis portent sur les sommes cumulées : le total réparti vaut
// exactement le volume demandé, sans perte d'unité.
function repartirEntier(volume: VolumeParHa, poids: number[]): VolumeParHa[] {
  const sommeDesPoids = poids.reduce((somme, p) => somme + p, 0);
  if (!(sommeDesPoids > 0)) throw new Error('répartition impossible : aucun poids positif');
  let poidsCumule = 0;
  let dejaReparti = 0;
  return poids.map((p) => {
    poidsCumule += p;
    const repartiCumule = Math.round((poidsCumule * volume) / sommeDesPoids);
    const part = repartiCumule - dejaReparti;
    dejaReparti = repartiCumule;
    return part;
  });
}

// R03-15 : chaque année, la part tirée du sur-pied meurt ; D-0180 (I-0060 D4) :
// d'abord dans les petites classes. Le volume mort va au bois mort (D-0152).
// `dejaMorts` : morts au plafond de la même année ; seule la plus forte des deux
// mortalités compte (D-0287 P1), donc on ne retire ici que ce qui la complète.
export function mortaliteDeFond<E extends EtatParcelleReguliere | EtatParcelleIrreguliere>(
  etat: E,
  tauxTire: number,
  dejaMorts: VolumeParHa = 0,
): ResultatDePas<E> {
  if (!Number.isFinite(tauxTire) || tauxTire < 0 || tauxTire > 1) {
    throw new RangeError(`taux de mortalité refusé : ${tauxTire}`);
  }
  const mortaliteDuFond = Math.round(volumeSurPied(etat) * tauxTire);
  const mortalite = mortaliteRetenueDeLAnnee(mortaliteDuFond, dejaMorts) - dejaMorts;
  const retire = retirerParLeBas(etat.volumeParClasse, mortalite);
  const volumeParClasse = etat.volumeParClasse.map((v, classe) => v - retire[classe]);
  return { etat: { ...etat, volumeParClasse }, mortalite };
}

// D-0287 P1 : le taux mesuré par l'IGN compte déjà les arbres dominés des peuplements
// denses ; les additionner aux morts au plafond les compterait deux fois.
export function mortaliteRetenueDeLAnnee(mortaliteDeFond: VolumeParHa, mortaliteAuPlafond: VolumeParHa): VolumeParHa {
  return Math.max(mortaliteDeFond, mortaliteAuPlafond);
}

// U-0061, R03-08 : le taillis est coupé à blanc et repousse de souche, sans
// plantation. Tout le sur-pied est récolté ; l'âge et P repartent de zéro.
export function couperTaillisARas(etat: EtatParcelleReguliere): { etat: EtatParcelleReguliere; recolte: VolumeParHa } {
  if (etat.traitement !== 'taillis') throw new Error('coupe rase de taillis refusée : la parcelle n\'est pas un taillis');
  // Le volume de départ était celui du peuplement coupé : la repousse n'en hérite pas.
  const { volumeDeDepart: _coupe, ...reste } = etat;
  return {
    etat: { ...reste, ageJours: 0, productionTotale: 0, volumeParClasse: etat.volumeParClasse.map(() => 0) },
    recolte: volumeSurPied(etat),
  };
}

// D-0131, C-0003 point 17 : au passage en irrégulier, le capital vaut le
// volume sur pied, classe par classe. La parcelle n'a plus d'âge.
export function passerEnIrregulier(
  etat: EtatParcelleReguliere,
  groupe: 'feuillus' | 'resineux',
): EtatParcelleIrreguliere {
  return { traitement: 'irregulier', groupe, volumeParClasse: [...etat.volumeParClasse], fertilite: etat.fertilite };
}

// I-0060 D1 : les tiges se déduisent du volume moyen d'un arbre de chaque classe.
export function tigesParHa(etat: { volumeParClasse: VolumeParHa[] }, volumeMoyenArbreM3: number[]): number {
  const tiges = etat.volumeParClasse.reduce(
    (somme, volume, classe) => somme + versM3ParHa(volume) / volumeMoyenArbreM3[classe],
    0,
  );
  return Math.round(tiges);
}

// D-0199 (R03-14) : facteur de densité en segments de droite, selon la
// densité relative (sur-pied / plafond) :
// - 1 au plafond ;
// - gain_densite_optimale à densite_optimale ;
// - 1 au seuil de sous-densité (seuil_sous_densite × V(âge), soit
//   seuil_sous_densite / facteur_densite_max du plafond) ;
// - sous ce seuil, ralentissement proportionnel (D-0121).
export function facteurDensite(densiteRelative: number, lois: LoisDuType): number {
  const seuil = lois.seuilSousDensite / lois.facteurDensiteMax;
  const optimum = lois.densiteOptimale;
  if (!(seuil > 0 && seuil < optimum && optimum < 1)) {
    throw new Error(`lois de densité incohérentes : seuil ${seuil}, optimum ${optimum}, plafond 1`);
  }
  if (!Number.isFinite(densiteRelative) || densiteRelative < 0) {
    throw new RangeError(`densité relative refusée : ${densiteRelative}`);
  }
  if (densiteRelative < seuil) return densiteRelative / seuil;
  if (densiteRelative <= optimum) {
    return 1 + ((lois.gainDensiteOptimale - 1) * (densiteRelative - seuil)) / (optimum - seuil);
  }
  // Une unité fertile, ou très dense au départ, peut dépasser le plafond du type
  // (D-0284 P1) : on lui applique la valeur du plafond.
  if (densiteRelative >= 1) return 1;
  return lois.gainDensiteOptimale + ((1 - lois.gainDensiteOptimale) * (densiteRelative - optimum)) / (1 - optimum);
}

// Densité relative d'une parcelle à son âge. À l'âge zéro, la courbe V vaut 0
// et il n'y a pas encore de plafond : un taillis qui vient d'être coupé doit
// pouvoir repousser (U-0061), on le compte donc au plafond, sans gêne.
function densiteRelative(surPied: VolumeParHa, plafond: VolumeParHa): number {
  if (plafond === 0) return 1;
  return surPied / plafond;
}

function verifierMois(mois: MoisDeCroissance): void {
  if (!Number.isSafeInteger(mois.joursDuMois) || mois.joursDuMois < 1) {
    throw new RangeError(`longueur de mois refusée : ${mois.joursDuMois}`);
  }
  if (!Number.isFinite(mois.effetAnnee) || mois.effetAnnee < 0) {
    throw new RangeError(`effet année refusé : ${mois.effetAnnee}`);
  }
}

// R03-06 (D-0121, D-0124), R03-14 (D-0199), D-0183 : un pas mensuel en futaie
// régulière ou en taillis.
// 1. P avance selon sa courbe pendant les jours du mois, multipliée par le
//    facteur de densité, la fertilité (D-0176) et l'effet année (D-0152 C1).
// 2. Le sur-pied gagne ce que P gagne, réparti par classe selon l'âge (I-0060 D3).
// 3. Au-dessus du plafond de l'unité (D-0284 P1), l'excédent meurt, d'abord
//    dans les petites classes (I-0060 D4) ; P n'est pas diminuée.
export function pasMensuelRegulier(
  etat: EtatParcelleReguliere,
  lois: LoisDuType,
  mois: MoisDeCroissance,
): ResultatDePas<EtatParcelleReguliere> {
  verifierMois(mois);
  const ageAvant = etat.ageJours / JOURS_PAR_AN;
  const ageApres = (etat.ageJours + mois.joursDuMois) / JOURS_PAR_AN;

  // La densité se mesure au plafond du type, sans la fertilité : celle-ci agit une seule
  // fois, comme multiplicateur (D-0176, D-0285 P2).
  const plafondAvant = Math.round(volumeCourbe(lois.courbeSurPied, ageAvant) * lois.facteurDensiteMax);
  const surPiedAvant = volumeSurPied(etat);
  const facteur = facteurDensite(densiteRelative(surPiedAvant, plafondAvant), lois);
  const avanceeDeLaCourbeM3 =
    valeurCourbeM3(lois.courbeProductionTotale, ageApres) - valeurCourbeM3(lois.courbeProductionTotale, ageAvant);
  const accroissement = depuisM3ParHa(avanceeDeLaCourbeM3 * facteur * etat.fertilite * mois.effetAnnee);

  const gainParClasse =
    accroissement === 0
      ? etat.volumeParClasse.map(() => 0)
      : repartirEntier(accroissement, repartitionA(ageAvant, lois.repartitionCroissance));
  const apresCroissance = etat.volumeParClasse.map((v, classe) => v + gainParClasse[classe]);

  const plafondApres = plafondDeLEtat(etat, lois, ageApres);
  const excedent = Math.max(0, volumeSurPied({ volumeParClasse: apresCroissance }) - plafondApres);
  const morts = retirerParLeBas(apresCroissance, excedent);

  return {
    etat: {
      ...etat,
      ageJours: etat.ageJours + mois.joursDuMois,
      productionTotale: etat.productionTotale + accroissement,
      volumeParClasse: apresCroissance.map((v, classe) => v - morts[classe]),
    },
    mortalite: excedent,
  };
}

// Taux de la classe de capital : la classe dont la borne basse est la plus haute sous le capital.
function tauxDeLaClasse(capitalM3: number, taux: TauxParCapital[]): number {
  const classes = [...taux].sort((a, b) => a.capitalMin - b.capitalMin);
  const classe = classes.filter((c) => c.capitalMin <= capitalM3).pop();
  if (classe === undefined) throw new Error(`aucune classe de capital pour ${capitalM3} m³/ha`);
  return classe.taux;
}

// D-0201 : la tranche de répartition dont la borne basse est la plus haute sous le capital.
function trancheDuCapital(capitalM3: number, tranches: TrancheDeRepartition[]): TrancheDeRepartition {
  const triees = [...tranches].sort((a, b) => a.reference - b.reference);
  const tranche = triees.filter((t) => t.reference <= capitalM3).pop();
  if (tranche === undefined) throw new Error(`aucune tranche de répartition pour ${capitalM3} m³/ha`);
  return tranche;
}

// D-0201 (R03-09, D-0189 T2) : chaque mois, accroissement = capital × taux de
// sa classe de capital actuelle × jours du mois / 365 × fertilité × effet
// année. La classe est relue tous les mois ; les gains se composent.
export function pasMensuelIrregulier(
  etat: EtatParcelleIrreguliere,
  taux: TauxParCapital[],
  tranches: TrancheDeRepartition[],
  mois: MoisDeCroissance,
): ResultatDePas<EtatParcelleIrreguliere> {
  verifierMois(mois);
  const capital = volumeSurPied(etat);
  const capitalM3 = versM3ParHa(capital);
  const accroissement = Math.round(
    (capital * tauxDeLaClasse(capitalM3, taux) * mois.joursDuMois * etat.fertilite * mois.effetAnnee) / JOURS_PAR_AN,
  );
  const gainParClasse =
    accroissement === 0
      ? etat.volumeParClasse.map(() => 0)
      : repartirEntier(accroissement, trancheDuCapital(capitalM3, tranches).parts);
  return {
    etat: { ...etat, volumeParClasse: etat.volumeParClasse.map((v, classe) => v + gainParClasse[classe]) },
    mortalite: 0,
  };
}

// D-0227 F4 : taux de mortalité de fond de l'année. Une parcelle tirée au-dessus
// de la moyenne meurt plus (z de la parcelle) ; une année sèche augmente la
// mortalité (z de la région). Jamais négatif. D-0287 P2 : l'effet de la sécheresse est
// divisé par sa moyenne, pour qu'en moyenne les parcelles meurent au taux de l'IGN.
export function tauxDeMortaliteDeLAnnee(
  tauxDuType: number,
  zParcelle: number,
  zRegion: number,
  p: { cvMortalite: number; sensibMortaliteSecheresse: number },
): number {
  const effetParcelle = 1 + p.cvMortalite * zParcelle;
  const effetMoyen = 1 + p.sensibMortaliteSecheresse * SECHERESSE_MOYENNE;
  const effetSecheresse = (1 + p.sensibMortaliteSecheresse * Math.max(0, -zRegion)) / effetMoyen;
  return Math.max(0, tauxDuType * effetParcelle * effetSecheresse);
}
