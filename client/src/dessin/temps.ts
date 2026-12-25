// La liste des vitesses du temps, au bandeau et avant de partir (U-0125).

import { vitesseEnClair, vitessesProposees } from '../vues/temps';
import { element } from './elements';

// Un refus remet la vitesse d'avant.
export function choixDeLaVitesse(actuelle: number, minimum: number, maximum: number, regler: (vitesse: number) => Promise<string | null>): HTMLSelectElement {
  let enVigueur = actuelle;
  const liste = element('select', {}, ...vitessesProposees(actuelle, minimum, maximum).map((v) => element('option', { value: String(v), ...(v === actuelle ? { selected: '' } : {}) }, vitesseEnClair(v))));
  liste.addEventListener('change', async () => {
    liste.disabled = true;
    const choisie = Number(liste.value);
    if ((await regler(choisie)) === null) enVigueur = choisie;
    else liste.value = String(enVigueur);
    liste.disabled = false;
  });
  return liste;
}
