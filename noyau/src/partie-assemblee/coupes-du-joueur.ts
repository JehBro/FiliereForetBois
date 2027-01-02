// Les coupes que le joueur peut faire chez lui (U-0018) : celle que ferait un gestionnaire
// aujourd'hui, ou la coupe finale, à la date de son choix.

import { chablisAVendre } from '../foret/chablis';
import { volumeSurPied } from '../foret/croissance';
import type { UniteForestiere } from '../foret/module-croissance';
import type { Parametres } from '../parametres';
import { COUPE_DES_CHABLIS, coupePossible, type ChoixDEclaircie, type Coupe } from './coupes';
import type { Monde } from './monde';

// Les chablis d'abord : leur bois perd de sa valeur chaque mois.
export type SorteDeCoupe = 'chablis' | 'entretien' | 'finale';
export const SORTES_DE_COUPE: SorteDeCoupe[] = ['chablis', 'entretien', 'finale'];

export const sorteDeLaCoupe = ({ chablis, repartDeZero }: Pick<Coupe, 'chablis' | 'repartDeZero'>): SorteDeCoupe => (chablis ? 'chablis' : repartDeZero ? 'finale' : 'entretien');

// D-0405 P1 : une forêt mûre n'a plus que sa coupe finale.
export const estUneCoupeDEntretien = (coupe: Pick<Coupe, 'repartDeZero'>): boolean => !coupe.repartDeZero;

// null : rien à couper ainsi. Une futaie irrégulière n'a pas de coupe finale (R03-09), sauf celle
// qui la fait passer en régulier (D-0233 X2).
export function coupeDuJoueur(sorte: SorteDeCoupe, unite: UniteForestiere, monde: Monde, p: Parametres, eclaircie?: ChoixDEclaircie): Coupe | null {
  const { peuplement } = unite;
  if (sorte === 'chablis') return chablisAVendre(unite).length > 0 ? COUPE_DES_CHABLIS : null;
  if (sorte === 'finale') {
    const resteIrreguliere = peuplement.traitement === 'irregulier' && unite.conversion !== 'regulier';
    if (resteIrreguliere || volumeSurPied(peuplement) === 0) return null;
    return { prelevement: [...peuplement.volumeParClasse], repartDeZero: true };
  }
  const coupe = coupePossible(unite, monde, p, eclaircie);
  return coupe !== null && estUneCoupeDEntretien(coupe) ? coupe : null;
}
