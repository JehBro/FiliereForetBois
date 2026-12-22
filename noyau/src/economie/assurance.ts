// Assurance forêt, optionnelle (D-0163 J2, S-0206).
//
// Deux formules : incendie seul, ou incendie, tempête et neige. Les scolytes et la
// sécheresse ne sont couverts par aucune. Indemnité = capital par hectare choisi ×
// surface sinistrée.

import type { Centimes } from '../argent/argent';

export type FormuleAssurance = 'incendie' | 'incendie_tempete_neige';
export type NatureDeSinistre = 'incendie' | 'tempete' | 'neige' | 'scolytes' | 'secheresse';

const SINISTRES_COUVERTS: Record<FormuleAssurance, NatureDeSinistre[]> = {
  incendie: ['incendie'],
  incendie_tempete_neige: ['incendie', 'tempete', 'neige'],
};

export function indemnite(
  formule: FormuleAssurance,
  capitalParHaCentimes: Centimes,
  nature: NatureDeSinistre,
  surfaceSinistreeHa: number,
): Centimes {
  if (capitalParHaCentimes < 0 || surfaceSinistreeHa < 0) throw new RangeError('indemnité : capital ou surface négatifs');
  if (!SINISTRES_COUVERTS[formule].includes(nature)) return 0;
  return Math.round(capitalParHaCentimes * surfaceSinistreeHa);
}
