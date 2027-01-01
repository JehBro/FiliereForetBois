// Les grosses pannes des lignes de sciage (D-0392 P2) : leurs dates sont tirées au hasard, et la ligne scie un
// peu plus les autres jours, pour que son débit moyen de l'année ne change pas.

import type { ContexteDePas } from '../ordonnanceur/ordonnanceur';
import { lireTable, type Parametres } from '../parametres';
import { debitDesJoursSansPanne, joursPerdusParLesPannes, type PannesParAn } from '../scierie/transformation';
import type { Scierie } from './monde';
import { uniformePour } from './ordres';

export const JOURS_DE_SCIAGE_PAR_AN = (365 * 5) / 7; // constante : du lundi au vendredi, toute l'année

// Ce qu'une panne fait perdre de la journée, en part ; 0 : la ligne tourne.
export function partPerdue(pannes: PannesParAn, uniforme: number): number {
  const { grosse_nombre: grosses, tres_grosse_nombre: tresGrosses } = pannes;
  if (uniforme * JOURS_DE_SCIAGE_PAR_AN < tresGrosses) return Math.min(1, pannes.tres_grosse_duree_jours);
  return uniforme * JOURS_DE_SCIAGE_PAR_AN < tresGrosses + grosses ? Math.min(1, pannes.grosse_duree_jours) : 0;
}

export function creerPannesDeLigne(p: Parametres) {
  // Lu à l'usage : cette valeur privée peut manquer quand la partie s'assemble.
  let lues: PannesParAn | undefined;
  const pannes = () => (lues ??= lireTable(p, 'pannes_ligne_par_an') as unknown as PannesParAn);
  return {
    partPerdueLe: ({ id }: Scierie, contexte: ContexteDePas): number => partPerdue(pannes(), uniformePour(contexte, `panne:${id}`)),
    // Ce que la ligne scie un jour sans panne, au regard de son débit moyen.
    hausseSansPanne: (): number => debitDesJoursSansPanne(1, JOURS_DE_SCIAGE_PAR_AN, joursPerdusParLesPannes(pannes())),
  };
}
