// Champs de saisie communs à plusieurs écrans.

import { element } from './elements';

export const choixDeLaDuree = (min: number, max: number): HTMLSelectElement =>
  element('select', {}, ...Array.from({ length: max - min + 1 }, (_, i) => element('option', { value: String(min + i) }, `${min + i} ans`)));
