// Ce qu'un acteur peut dépenser aujourd'hui (I-0061 §11, D-0293 P1).

import type { Centimes } from '../argent/argent';

export interface EcheanceAVenir {
  dueDansMois: number;
  montant: Centimes;
}

// Seules les échéances proches sont réservées : un achat payé en quatre fois sur un an
// bloquerait sinon toute la caisse. L'acteur prend le risque de manquer d'argent plus tard.
export function echeancesReservees(echeances: EcheanceAVenir[], horizonMois: number): Centimes {
  return echeances.reduce((total, e) => (e.dueDansMois <= horizonMois ? total + e.montant : total), 0);
}

export function tresorerieDisponible(tresorerie: Centimes, sciagesFactures: Centimes, reservees: Centimes): Centimes {
  return tresorerie + sciagesFactures - reservees;
}
