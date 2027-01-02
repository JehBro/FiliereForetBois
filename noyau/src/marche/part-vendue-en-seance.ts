// D-0393 P2 : une partie des lots présentés en séance ne trouve pas preneur. La part qui se vend d'ordinaire se
// mesure sur les mois passés de la partie, et sert à la prévision des ventes.

import { MOIS_REGARDES } from '../supply/attente';

export interface MoisDeSeances {
  presenteM3: number;
  venduM3: number;
}

export interface SuiviDesSeances {
  // Les mois finis, du plus ancien au plus récent.
  passes: MoisDeSeances[];
  enCours: MoisDeSeances;
}

const AUCUNE_SEANCE: MoisDeSeances = { presenteM3: 0, venduM3: 0 };

// Rapport des sommes, comme pour le bois en attente (D-0392 P3). Tant que rien n'est mesuré, tout lot présenté compte.
export function partDesLotsPresentesQuiSeVend(passes: MoisDeSeances[]): number {
  const derniers = passes.slice(-MOIS_REGARDES);
  const presente = derniers.reduce((s, m) => s + m.presenteM3, 0);
  return presente === 0 ? 1 : derniers.reduce((s, m) => s + m.venduM3, 0) / presente;
}

// Le premier jour du mois, avant toute séance.
export function fermerLeMoisDesSeances(suivi: SuiviDesSeances | undefined): SuiviDesSeances {
  return { passes: suivi === undefined ? [] : [...suivi.passes, suivi.enCours].slice(-MOIS_REGARDES), enCours: AUCUNE_SEANCE };
}

export function noterUneSeance({ passes, enCours }: SuiviDesSeances, { presenteM3, venduM3 }: MoisDeSeances): SuiviDesSeances {
  return { passes, enCours: { presenteM3: enCours.presenteM3 + presenteM3, venduM3: enCours.venduM3 + venduM3 } };
}
