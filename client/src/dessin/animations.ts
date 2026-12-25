// Les animations de la carte, que le joueur peut couper (D-0254, D-0276 point 7).

import { pulsationsParSecondeDuRepere } from '../vues/carte';
import { animationsCoupees } from '../vues/compte';
import { lireLeRangement, ranger } from './rangement';

const CLE = 'animations';

export const sansAnimation = (): boolean => animationsCoupees(lireLeRangement(CLE));

// La feuille de style anime les repères à ce rythme ; sans rythme, ils restent fixes.
export function appliquerLesAnimations(coupees = sansAnimation()): void {
  const rythme = pulsationsParSecondeDuRepere(coupees);
  if (rythme === 0) document.documentElement.style.removeProperty('--duree-d-une-pulsation');
  else document.documentElement.style.setProperty('--duree-d-une-pulsation', `${1 / rythme}s`);
}

export function choisirLesAnimations(visibles: boolean): void {
  ranger(CLE, visibles ? 'oui' : 'non');
  appliquerLesAnimations(!visibles);
}
