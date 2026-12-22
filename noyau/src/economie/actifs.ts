// Actifs du joueur : départ, entretien, amortissement et revente (SP-08, D-0234).

import { appliquerTaux, tauxEnDixMilliemes, type Centimes } from '../argent/argent';

export type CategorieDActif = 'camion' | 'ligne_scierie' | 'batiment' | 'desserte' | 'foret' | 'foncier';

// D-0234 A1 : durées d'amortissement par catégorie, en années (PARAMÈTRES) ;
// les forêts et le foncier ne s'amortissent pas.
export type DureesDAmortissement = Record<Exclude<CategorieDActif, 'foret' | 'foncier'>, number>;

// R08-01 : le joueur démarre sans aucun actif, avec son crédit initial.
export function departDuJoueur(creditInitial: Centimes): { tresorerie: Centimes; actifs: unknown[] } {
  return { tresorerie: creditInitial, actifs: [] };
}

// R08-04 : chaque actif coûte un entretien fixe par période.
export function entretienDeLaPeriode(actifs: { entretienParPeriode: Centimes }[]): Centimes {
  return actifs.reduce((total, actif) => total + actif.entretienParPeriode, 0);
}

export function creerAmortissement(durees: DureesDAmortissement) {
  return {
    dureeDAmortissement(categorie: CategorieDActif): number | null {
      if (categorie === 'foret' || categorie === 'foncier') return null;
      return durees[categorie];
    },
  };
}

// D-0234 A1 : amortissement linéaire ; ce qui ne s'amortit pas garde sa valeur d'achat.
export function valeurComptable(prixDAchat: Centimes, dureeAnnees: number | null, ageAnnees: number): Centimes {
  if (dureeAnnees === null) return prixDAchat;
  if (ageAnnees >= dureeAnnees) return 0;
  return Math.round((prixDAchat * (dureeAnnees - ageAnnees)) / dureeAnnees);
}

// D-0234 A3 : l'acheteur d'occasion abstrait paie la valeur comptable × (1 − decote_occasion).
export function prixDOccasion(valeurComptableRestante: Centimes, decoteOccasion: number): Centimes {
  return appliquerTaux(valeurComptableRestante, tauxEnDixMilliemes(1 - decoteOccasion));
}

// D-0234 A3 : l'écart avec la valeur comptable entre dans le résultat.
export function plusValue(prixObtenu: Centimes, valeurComptableRestante: Centimes): Centimes {
  return prixObtenu - valeurComptableRestante;
}
