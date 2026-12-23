// D-0269 : le journal du joueur garde le détail des dernières années de jeu, puis un bilan
// par année.

import { anneeDe } from '../temps/calendrier';
import type { EtatDesForets } from './proprietes';

type Journal = Pick<EtatDesForets, 'nouvelles' | 'bilans'>;

export function resumerLesVieillesAnnees({ nouvelles, bilans }: Journal, jour: number, anneesDetaillees: number): Journal {
  const estAncienne = (date: number) => anneeDe(date) <= anneeDe(jour) - anneesDetaillees;
  const suivants = { ...bilans };
  for (const { nom, jour: date } of nouvelles.filter((n) => estAncienne(n.jour))) {
    const annee = anneeDe(date);
    suivants[annee] = { ...suivants[annee], [nom]: (suivants[annee]?.[nom] ?? 0) + 1 };
  }
  return { bilans: suivants, nouvelles: nouvelles.filter((n) => !estAncienne(n.jour)) };
}
