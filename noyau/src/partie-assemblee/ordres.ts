// Ordres que les modules de la partie se passent (seul le propriétaire d'un état l'écrit),
// et lectures communes. Chaque fonction cache le nom du module et la forme de l'ordre.

import type { Centimes } from '../argent/argent';
import type { OrdreDePrelever } from '../foret/module-croissance';
import { NOMBRE_DE_MOTS_32 } from '../hasard/mots32';
import type { ContexteDePas } from '../ordonnanceur/ordonnanceur';

// Compte de l'extérieur du bassin : État, marché national, fournisseurs.
export const EXTERIEUR = 'exterieur';

export interface Virement {
  de: string;
  vers: string;
  montant: Centimes;
}

export interface Echeance extends Virement {
  jour: number;
}

export interface EtatDeLEconomie {
  comptes: Record<string, Centimes>;
  // Entrées moins sorties depuis le début de la partie.
  fluxExterieurs: Centimes;
}

export interface EtatDesContrats {
  echeances: Echeance[];
}

export function payer(contexte: ContexteDePas, virement: Virement): void {
  if (virement.montant !== 0) contexte.ordonner('economie', { type: 'virer', ...virement });
}

export function payerPlusTard(contexte: ContexteDePas, delaiJours: number, virement: Virement): void {
  if (virement.montant !== 0) contexte.ordonner('contrats', { type: 'programmer', jour: contexte.jourDeJeu + delaiJours, ...virement });
}

export function prelever(contexte: ContexteDePas, coupe: Omit<OrdreDePrelever, 'type'>): void {
  contexte.ordonner('croissance', { type: 'prelever', ...coupe });
}

export function tresorerie(contexte: ContexteDePas, acteur: string): Centimes {
  return contexte.lire<EtatDeLEconomie>('economie').comptes[acteur];
}

// Paiements déjà promis par un acteur (I-0061 §11 : engagements réservés).
export function engagements(contexte: ContexteDePas, acteur: string): Centimes {
  return contexte.lire<EtatDesContrats>('contrats').echeances.reduce((total, e) => (e.de === acteur ? total + e.montant : total), 0);
}

// Hasard séquentiel de la partie, dans [0, 1[.
export function tirage(contexte: ContexteDePas): { uniforme(): number } {
  return { uniforme: () => contexte.tirerEntier(0, NOMBRE_DE_MOTS_32 - 1) / NOMBRE_DE_MOTS_32 };
}

// Hasard lié à un objet et au jour : le même quel que soit l'ordre des calculs.
export function uniformePour(contexte: ContexteDePas, objet: string): number {
  return contexte.tirerEntierPourObjet(objet, 0, NOMBRE_DE_MOTS_32 - 1) / NOMBRE_DE_MOTS_32;
}
