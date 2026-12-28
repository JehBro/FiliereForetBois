// Les offres que le joueur a faites lui-même sur des coupes du marché (V7, D-0142, D-0273).

import type { Centimes } from '../argent/argent';
import type { LireModule } from './commandes-de-foret';

export interface OffreDeCoupe {
  lot: number;
  prix: Centimes;
  // Rang de sa scierie qui recevra le bois ; null s'il n'en a pas (D-0329 P5).
  pour: number | null;
  // Jour de la séance où l'enveloppe est partie ; null tant qu'elle attend.
  enSeanceLe: number | null;
}

export interface NegociationDeCoupe {
  lot: number;
  jour: number;
  offre: Centimes;
  // Contre-propositions déjà reçues ; null : le vendeur a refusé, il faut attendre.
  echanges: number | null;
  contreProposition: Centimes | null;
}

export interface EtatDesOffresDeCoupe {
  offres: OffreDeCoupe[];
  negociations: NegociationDeCoupe[];
}

export const MODULE_DES_OFFRES = 'offres_du_joueur';

const lireLesOffres = (lire: LireModule) => lire<EtatDesOffresDeCoupe>(MODULE_DES_OFFRES);

// L'argent d'une offre sous pli est réservé jusqu'au résultat : le joueur pourrait la gagner.
export const promisEnSeance = (lire: LireModule): Centimes => lireLesOffres(lire).offres.reduce((s, o) => s + o.prix, 0);

// Sa scierie n'achète pas d'elle-même une coupe dont le joueur s'occupe.
export function suiviParLeJoueur(lire: LireModule, lot: number): boolean {
  const { offres, negociations } = lireLesOffres(lire);
  return offres.some((o) => o.lot === lot) || negociations.some((n) => n.lot === lot && n.contreProposition !== null);
}
