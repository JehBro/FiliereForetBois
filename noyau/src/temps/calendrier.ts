// Calendrier de jeu : dates, mois, semaines, années.
//
// Une date de jeu est un nombre entier de jours depuis le 1er janvier de
// l'année 1 de la partie (jour 0).
//
// D-0183 : calendrier réel, mois de 28 à 31 jours, sans année bissextile ;
// semaines continues d'une année à l'autre ; année affichée réglable par scénario.
// Ces longueurs sont celles du calendrier, pas des paramètres du jeu.

import { lireEntier, type Parametres } from '../parametres/lecture';

/** Une date de jeu : jours entiers depuis le 1er janvier de l'année 1 de la partie. */
export type JourDeJeu = number;

export interface PositionCalendrier {
  /** 1 à 12 */
  mois: number;
  /** 1 à 31 */
  jourDuMois: number;
}

const LONGUEURS_DES_MOIS: readonly number[] = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]; // constante : calendrier réel sans 29 février, D-0183
const JOURS_PAR_ANNEE = 365; // constante : somme des longueurs des mois, D-0183
const JOURS_PAR_SEMAINE = 7; // constante : calendrier

/** Reste toujours positif, même quand le dividende est négatif. */
export function moduloPositif(dividende: number, diviseur: number): number {
  return ((dividende % diviseur) + diviseur) % diviseur;
}

function verifierJour(jour: JourDeJeu): void {
  if (!Number.isSafeInteger(jour) || jour < 0) {
    throw new RangeError(`date de jeu refusée : ${jour} (un nombre entier de jours, à partir de 0, est attendu)`);
  }
}

export function joursParAnnee(): number {
  return JOURS_PAR_ANNEE;
}

export function positionDansLAnnee(jour: JourDeJeu): PositionCalendrier {
  verifierJour(jour);
  let joursRestants = jour % JOURS_PAR_ANNEE;
  let mois = 1;
  for (const longueur of LONGUEURS_DES_MOIS) {
    if (joursRestants < longueur) break;
    joursRestants -= longueur;
    mois += 1;
  }
  return { mois, jourDuMois: joursRestants + 1 };
}

export function anneeDe(jour: JourDeJeu): number {
  verifierJour(jour);
  return Math.floor(jour / JOURS_PAR_ANNEE) + 1;
}

// Le 1er janvier de cette année de la partie, comptée depuis 1.
export const debutDeLAnnee = (annee: number): JourDeJeu => (annee - 1) * joursParAnnee();

export function estPremierJourDuMois(jour: JourDeJeu): boolean {
  return positionDansLAnnee(jour).jourDuMois === 1;
}

export function premierJourDuMois(jour: JourDeJeu): JourDeJeu {
  return jour - positionDansLAnnee(jour).jourDuMois + 1;
}

export function estPremierJourDeLAnnee(jour: JourDeJeu): boolean {
  verifierJour(jour);
  return jour % JOURS_PAR_ANNEE === 0;
}

/** Nombre de jours du mois qui contient cette date (28 à 31). */
export function joursDuMois(jour: JourDeJeu): number {
  const { mois } = positionDansLAnnee(jour);
  return LONGUEURS_DES_MOIS[mois - 1];
}

// Jour de la semaine, 0 = lundi … 6 = dimanche.
// D-0183 : (jour de jeu + jour_semaine_depart) modulo 7, donc les semaines
// continuent d'une année à l'autre.
export function jourDeLaSemaine(jour: JourDeJeu, parametres: Parametres): number {
  verifierJour(jour);
  const depart = lireEntier(parametres, 'jour_semaine_depart');
  if (depart < 0 || depart >= JOURS_PAR_SEMAINE) {
    throw new RangeError(`paramètre « jour_semaine_depart » hors de 0 à 6 : ${depart}`);
  }
  return (jour + depart) % JOURS_PAR_SEMAINE;
}

/** D-0183 : année montrée au joueur = annee_affichee_depart + année de la partie - 1. */
export function anneeAffichee(jour: JourDeJeu, parametres: Parametres): number {
  return lireEntier(parametres, 'annee_affichee_depart') + anneeDe(jour) - 1;
}

// Même jour du mois, `mois` mois plus tard : un 15 mars plus 12 mois donne le 15 mars suivant. Quand le
// mois d'arrivée est trop court, son dernier jour.
export function moisPlusTard(jour: JourDeJeu, mois: number): JourDeJeu {
  let premier = premierJourDuMois(jour);
  for (let m = 0; m < mois; m++) premier += joursDuMois(premier);
  return premier + Math.min(positionDansLAnnee(jour).jourDuMois, joursDuMois(premier)) - 1;
}

/** Nombre de jours du mois (1 à 12), hors de toute date. */
export function longueurDuMois(mois: number): number {
  if (!Number.isSafeInteger(mois) || mois < 1 || mois > LONGUEURS_DES_MOIS.length) {
    throw new RangeError(`mois refusé : ${mois}`);
  }
  return LONGUEURS_DES_MOIS[mois - 1];
}
