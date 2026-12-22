// Trésorerie, réputation et joueur absent (D-0184, I-0061 §11, §12, §15).

import { auCentime, type Position } from './moule';

export interface Revente {
  jourAchat: number;
  jourRevente: number;
  prixAchat: number;
  prixRevente: number;
  transforme: boolean;
}

export type CaractereDuJoueur = 'dur' | 'moyen' | 'conciliant';

export interface ReglagesJoueurAbsent {
  limiteEnPartDeLIndice: number;
  espoirEnPartDeLIndice: number;
  caractere: CaractereDuJoueur;
}

// Aucune proposition d'achat ne dépasse ce disponible.
export function disponible(tresorerie: number, plancher: number, engagementsReserves: number): number {
  return Math.max(0, tresorerie - plancher - engagementsReserves);
}

// Sous le plancher, le bot n'achète plus que ce qui évite l'arrêt (urgence de stock à 1).
export function peutAcheter(tresorerie: number, plancher: number, urgenceStock: number): boolean {
  return tresorerie >= plancher || urgenceStock >= 1;
}

// D-0131 point 4 : une manipulation, c'est revendre vite, cher, sans transformer.
export function reventeSuspecte(revente: Revente, delaiReventeSuspect: number, margeReventeSuspecte: number): boolean {
  if (revente.transforme || !(revente.prixAchat > 0)) return false;
  const rapide = revente.jourRevente - revente.jourAchat <= delaiReventeSuspect;
  const marge = (revente.prixRevente - revente.prixAchat) / revente.prixAchat;
  return rapide && marge >= margeReventeSuspecte;
}

export function refuseDeTraiter(note: number, seuilRefus: number): boolean {
  return note < seuilRefus;
}

// I-0061 §15 : le joueur absent passe par le même moule ; ses réglages remplacent les
// paramètres de bot. Son urgence reste calculée comme celle d'un bot.
export function positionDuJoueurAbsent(
  reglages: ReglagesJoueurAbsent,
  indice: number,
  urgence: number,
  caracteres: Record<CaractereDuJoueur, number>,
): Position {
  return {
    limite: auCentime(indice * reglages.limiteEnPartDeLIndice),
    espoir: auCentime(indice * reglages.espoirEnPartDeLIndice),
    urgence,
    caractere: caracteres[reglages.caractere],
  };
}
