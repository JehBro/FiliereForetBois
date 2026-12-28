// Ce qui entre dans le patrimoine du joueur (D-0308 P7, D-0309).

import type { Centimes } from '../argent/argent';

// D-0308 P7 : sans vente comparable, une forêt compte pour sa propre estimation.
export const valeurDUneForet = (moyenneDesVentesComparables: Centimes | null, estimation: Centimes): Centimes => moyenneDesVentesComparables ?? estimation;

// D-0309 P12 : une vente signée compte dès la signature, avant d'être payée.
export function creancesDeVentes(ventes: { montant: Centimes; signee: boolean; payee: boolean }[]): Centimes {
  return ventes.reduce((somme, v) => (v.signee && !v.payee ? somme + v.montant : somme), 0);
}

// D-0309 P10 : la banque vend la forêt saisie ; le reste de la dette court, le surplus revient au joueur.
export function venteDeLaForetSaisie(prixDeVente: Centimes, dette: Centimes): { resteDu: Centimes; surplusAuJoueur: Centimes } {
  return { resteDu: Math.max(0, dette - prixDeVente), surplusAuJoueur: Math.max(0, prixDeVente - dette) };
}

// D-0309 P11 : tonnes de CO2 gardées par les arbres sur pied.
export const scoreCarboneS1 = (volumeSurPiedM3: number, co2ParM3: number): number => volumeSurPiedM3 * co2ParM3;

// D-0337 P6 : couper est un coût, seule la vente est un gain.
export const valeurDuBoisCoupeInvendu = (cout: Centimes, valeurDeVente: Centimes): Centimes => Math.min(cout, valeurDeVente);
