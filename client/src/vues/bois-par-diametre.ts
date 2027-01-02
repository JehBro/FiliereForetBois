// Le bois d'une coupe par classe de diamètre, et ce qui dépasse la limite des scieries du joueur (U-0022).

import type { BoisParDiametre } from '../../../noyau/src/partie-assemblee/bois-par-diametre';
import { nomDeLaScierie } from './evenements';
import { volumeEstime } from './fiche-de-parcelle';

export type { BoisParDiametre };

export interface BarreDeDiametre {
  repere: string;
  valeur: number;
  texte: string;
  // Au moins une scierie du joueur n'en veut pas.
  signalee: boolean;
}

// La dernière classe réunit aussi les arbres plus gros.
const nomDeLaClasse = (classe: string, classes: string[]): string => (classe === classes.at(-1) ? `${classe} et +` : classe);

// Sous un mètre cube, autant dire rien.
const aSignaler = ({ tropGros }: BoisParDiametre) => tropGros.filter(({ volumeM3 }) => volumeM3 >= 1);

export function barresDeDiametre(bois: BoisParDiametre): BarreDeDiametre[] {
  const { classes, volumesM3 } = bois;
  const signalees = new Set(aSignaler(bois).flatMap((t) => t.classes));
  return classes.map((classe, rang) => ({ repere: nomDeLaClasse(classe, classes), valeur: volumesM3[rang], texte: volumeEstime(volumesM3[rang]), signalee: signalees.has(classe) }));
}

export const phrasesDesTropGros = (bois: BoisParDiametre): string[] =>
  aSignaler(bois).map(({ scierie, limiteCm, classes: grosses, volumeM3 }) =>
    `Au-delà de la limite de votre ${nomDeLaScierie(scierie).toLowerCase()}, ${limiteCm} cm au petit bout : ${volumeEstime(volumeM3)}, dans les arbres de ${grosses[0]} cm et plus.`);
