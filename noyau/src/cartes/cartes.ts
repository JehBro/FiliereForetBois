// Cartes à collectionner (SP-10, D-0117, D-0237).

import type { Centimes } from '../argent/argent';

export type Rarete = 'commune' | 'rare' | 'tres_rare';

// D-0237 K2 : prix_carte par rareté, en euros du jeu (PARAMÈTRE).
export type PrixDesCartes = Record<Rarete, Centimes>;

// R10-05 : cartes_par_jour cartes à la première connexion d'un jour réel.
// D-0237 K1 : les jours d'absence ne sont pas rattrapés.
export function gainALaConnexion(dernierJourDeGain: number | null, jourReel: number, cartesParJour: number): number {
  if (dernierJourDeGain !== null && dernierJourDeGain >= jourReel) return 0;
  return cartesParJour;
}

export type NiveauDeFiche = 'sensibilisation' | 'college' | 'bts' | 'master';

// D-0329 P3 : plus une fiche va loin, plus sa carte est rare.
export function rareteDUneCarte({ niveaux }: { notionDuLexique: boolean; niveaux: NiveauDeFiche[] }): Rarete {
  if (niveaux.includes('master')) return 'tres_rare';
  return niveaux.includes('bts') ? 'rare' : 'commune';
}

export const collectionDUneCarte = ({ theme }: { theme: string }): string => theme;

// D-0329 P3 : une seule carte par fiche, à la première des deux occasions.
export const carteGagnee = (_evenement: 'lecture_jusqu_au_bout' | 'action_de_la_fiche', carteDejaGagneeParCetteFiche: boolean): boolean => !carteDejaGagneeParCetteFiche;

export function creerCartes(prix: PrixDesCartes) {
  return {
    prixCarte(rarete: Rarete): Centimes {
      return prix[rarete];
    },
    // D-0237 K3 : une collection complète rembourse la somme des prix d'achat de ses cartes.
    creditDeCollection(cartes: Rarete[]): Centimes {
      return cartes.reduce((total, rarete) => total + prix[rarete], 0);
    },
  };
}
