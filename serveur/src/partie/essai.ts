// Un monde d'essai (D-0139, U-0050, U-0109) : la partie d'un administrateur, à part de la sienne,
// où les paramètres du jeu se règlent. Chaque réglage garde sa date, pour rejouer l'essai.

import type { FichierParametres } from '../../../noyau/src/parametres/fichier';
import type { IdCompte } from '../comptes/comptes';

export interface ReglageDEssai {
  nom: string;
  ancienneValeur: unknown;
  valeur: unknown;
  auteur: IdCompte;
  instantReelMs: number;
  // Premier jour de jeu calculé avec cette valeur.
  jourDeJeu: number;
}

export interface ParametreDuJeu {
  nom: string;
  unite: string;
  valeurDuFichier: unknown;
  valeur: unknown;
}

export function parametresDuMonde(fichier: FichierParametres, reglages: ReglageDEssai[]): ParametreDuJeu[] {
  return fichier.entrees
    .map(({ nom, unite, valeur }) => ({ nom, unite, valeurDuFichier: valeur, valeur: valeurActuelle(reglages, nom, valeur) }))
    .sort((a, b) => (a.nom < b.nom ? -1 : 1));
}

function valeurActuelle(reglages: ReglageDEssai[], nom: string, duFichier: unknown): unknown {
  const dernier = reglages.filter((r) => r.nom === nom).at(-1);
  return dernier === undefined ? duFichier : dernier.valeur;
}

// Un réglage garde la forme de la valeur qu'il remplace : mêmes clés, même longueur, un nombre
// pour un nombre. Sinon, une faute de frappe arrêterait le calcul de la partie.
export function memeForme(modele: unknown, valeur: unknown): boolean {
  if (typeof modele === 'number') return typeof valeur === 'number' && Number.isFinite(valeur);
  if (typeof modele !== 'object' || modele === null) return typeof modele === typeof valeur;
  if (typeof valeur !== 'object' || valeur === null || Array.isArray(modele) !== Array.isArray(valeur)) return false;
  const cles = Object.keys(modele);
  return cles.length === Object.keys(valeur).length && cles.every((c) => c in valeur && memeForme((modele as Record<string, unknown>)[c], (valeur as Record<string, unknown>)[c]));
}
