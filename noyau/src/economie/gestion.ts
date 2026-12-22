// Gestion déléguée (D-0065) et frais de garderie des forêts communales (D-0101).

import { appliquerTaux, tauxEnDixMilliemes, type Centimes } from '../argent/argent';

export interface ParametresGarderie {
  taux: number;
  tauxMontagne: number;
  parHaCentimes: Centimes;
}

// D-0065 : un pourcentage des ventes de bois de la forêt gérée (taux_remuneration_gestion).
export function remunerationDuGestionnaire(ventesDeBoisCentimes: Centimes, taux: number): Centimes {
  return appliquerTaux(ventesDeBoisCentimes, tauxEnDixMilliemes(taux));
}

// D-0101 : un taux sur les ventes, réduit en montagne, plus un montant par hectare (S-0116).
export function fraisDeGarderie(ventesCentimes: Centimes, surfaceHa: number, montagne: boolean, p: ParametresGarderie): Centimes {
  const taux = montagne ? p.tauxMontagne : p.taux;
  return appliquerTaux(ventesCentimes, tauxEnDixMilliemes(taux)) + Math.round(p.parHaCentimes * surfaceHa);
}
