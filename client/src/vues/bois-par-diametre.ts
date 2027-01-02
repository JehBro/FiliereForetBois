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

export function barresDeDiametre({ classes, volumesM3, tropGros }: BoisParDiametre): BarreDeDiametre[] {
  const signalees = new Set(tropGros.flatMap((t) => t.classes));
  return classes.map((classe, rang) => ({ repere: nomDeLaClasse(classe, classes), valeur: volumesM3[rang], texte: volumeEstime(volumesM3[rang]), signalee: signalees.has(classe) }));
}

export const phrasesDesTropGros = ({ classes, tropGros }: BoisParDiametre): string[] =>
  tropGros.map(({ scierie, limiteCm, classes: grosses, volumeM3 }) =>
    `Au-delà de la limite de votre ${nomDeLaScierie(scierie).toLowerCase()}, ${limiteCm} cm au petit bout : ${volumeEstime(volumeM3)}, dans les arbres de ${grosses.join(', ')} cm${grosses.at(-1) === classes.at(-1) ? ' et plus' : ''}.`);
