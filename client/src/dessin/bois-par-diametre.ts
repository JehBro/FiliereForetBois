// Dessin d'une coupe par classe de diamètre (U-0022).

import { barresDeDiametre, phrasesDesTropGros, type BoisParDiametre } from '../vues/bois-par-diametre';
import { element } from './elements';
import { histogramme } from './graphiques';

// Rien quand ce bois n'est pas connu.
export function dessinerLesDiametres(bois: BoisParDiametre | null): HTMLElement[] {
  if (bois === null) return [];
  return [
    histogramme('Volume par diamètre', 'diamètre des arbres à 1,30 m, en cm', barresDeDiametre(bois)),
    ...phrasesDesTropGros(bois).map((phrase) => element('p', { class: 'fiche-reponse' }, phrase)),
  ];
}
