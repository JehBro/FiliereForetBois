// Un programme tenu semaine par semaine (D-0160 S7, U-0147) : à la main, assisté ou automatique.
//
// D-0392, D-0394 P1 : une semaine que le joueur n'a pas fixée se joue en automatique, comme pendant son absence.

import type { Parametres } from '../parametres';
import { jourDeLaSemaine } from '../temps/calendrier';

export const NIVEAUX_DU_PLAN = ['manuel', 'assiste', 'automatique'] as const;
export type NiveauDuPlan = (typeof NIVEAUX_DU_PLAN)[number];

export type PlanALaSemaine = 'production' | 'achats' | 'chantiers' | 'camions';

export interface Programme<Ligne> {
  niveau: NiveauDuPlan;
  semaines: { lundi: number; lignes: Ligne[] }[];
}

export const SEMAINES_A_PLANIFIER = 4; // constante : D-0394 P1
const SEMAINES_DE_CAMIONS = 3; // constante : D-0394 P1, un camion se réserve au plus 28 jours avant
export const JOURS_PAR_SEMAINE = 7; // constante : calendrier

export const AUTOMATIQUE: Programme<never> = { niveau: 'automatique', semaines: [] };

export const estUnNiveau = (recu: unknown): recu is NiveauDuPlan => NIVEAUX_DU_PLAN.includes(recu as NiveauDuPlan);

// Repasser en automatique oublie les semaines fixées.
export const choisirLeNiveau = <L>({ semaines }: Programme<L>, niveau: NiveauDuPlan): Programme<L> => ({ niveau, semaines: niveau === 'automatique' ? [] : semaines });

// null : la semaine revient à l'automatique.
export function fixerLaSemaine<L>({ niveau, semaines }: Programme<L>, lundi: number, lignes: L[] | null): Programme<L> {
  const autres = semaines.filter((s) => s.lundi !== lundi);
  return { niveau: niveau === 'automatique' ? 'manuel' : niveau, semaines: lignes === null ? autres : [...autres, { lundi, lignes }].sort((a, b) => a.lundi - b.lundi) };
}

export const sansLesSemainesFinies = <L>({ niveau, semaines }: Programme<L>, jour: number): Programme<L> => ({ niveau, semaines: semaines.filter((s) => s.lundi + JOURS_PAR_SEMAINE > jour) });

// Ce que le joueur a fixé pour cette semaine ; null : elle se joue en automatique.
export const lignesDeLaSemaine = <L>(programme: Programme<L> | undefined, lundi: number): L[] | null => programme?.semaines.find((s) => s.lundi === lundi)?.lignes ?? null;

export const lundiDe = (jour: number, p: Parametres): number => jour - jourDeLaSemaine(jour, p);

export const prochainLundi = (jour: number, p: Parametres): number => jour + ((JOURS_PAR_SEMAINE - jourDeLaSemaine(jour, p)) % JOURS_PAR_SEMAINE);

// `semainesDAvance` : 1 pour la première semaine qui n'a pas commencé.
export const semainePeutEtreFixee = (plan: PlanALaSemaine, semainesDAvance: number): boolean => semainesDAvance >= 1 && semainesDAvance <= (plan === 'camions' ? SEMAINES_DE_CAMIONS : SEMAINES_A_PLANIFIER);

export const lundisAPlanifier = (plan: PlanALaSemaine, jour: number, p: Parametres): number[] =>
  Array.from({ length: SEMAINES_A_PLANIFIER }, (_, rang) => rang).filter((rang) => semainePeutEtreFixee(plan, rang + 1)).map((rang) => prochainLundi(jour, p) + rang * JOURS_PAR_SEMAINE);

// Ce que le joueur voit d'une semaine à venir.
export interface SemaineAFixer<Ligne, Date = number> {
  // Son lundi, pour le joueur et pour le serveur.
  du: Date;
  lundi: number;
  // Ce que le joueur a fixé ; null : elle se jouera en automatique.
  lignes: Ligne[] | null;
  // Mode assisté : ce que ferait l'automatique.
  proposition: Ligne[];
}

export interface PlanAFixer<Ligne, Date = number> {
  niveau: NiveauDuPlan;
  semaines: SemaineAFixer<Ligne, Date>[];
}
