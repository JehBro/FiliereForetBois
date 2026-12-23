// Les coupes que le joueur peut faire chez lui (U-0018) : celle que ferait un gestionnaire
// aujourd'hui, ou la coupe finale, à la date de son choix.

import { volumeSurPied } from '../foret/croissance';
import type { UniteForestiere } from '../foret/module-croissance';
import type { Parametres } from '../parametres';
import { coupePossible, type Coupe } from './coupes';
import type { Monde } from './monde';

export type SorteDeCoupe = 'entretien' | 'finale';
export const SORTES_DE_COUPE: SorteDeCoupe[] = ['entretien', 'finale'];

// null : rien à couper ainsi. Une futaie irrégulière n'a pas de coupe finale (R03-09).
export function coupeDuJoueur(sorte: SorteDeCoupe, unite: UniteForestiere, monde: Monde, p: Parametres): Coupe | null {
  const { peuplement } = unite;
  if (sorte === 'finale') {
    if (peuplement.traitement === 'irregulier' || volumeSurPied(peuplement) === 0) return null;
    return { prelevement: [...peuplement.volumeParClasse], repartDeZero: true };
  }
  const coupe = coupePossible(unite, monde, p);
  return coupe === null || coupe.repartDeZero ? null : coupe;
}
