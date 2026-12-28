// Les cartes à collectionner (V13, U-0107, D-0274 point 3) : textes et nombres, sans dessin.

import type { Rarete } from '../../../noyau/src/cartes/cartes';
import type { VueDesCartes } from '../../../noyau/src/partie-assemblee/cartes-du-joueur';
import { montantExact } from './montants';

export type Cartes = VueDesCartes & { enAttente: string[] };
export type Collection = Cartes['collections'][number];
export type Carte = Collection['cartes'][number];

export const NOMS_DES_RARETES: Record<Rarete, string> = { commune: 'Commune', rare: 'Rare', tres_rare: 'Très rare' };

export const commentGagnerDesCartes = ({ cartesParJour }: Cartes): string =>
  `Chaque fiche de l’encyclopédie a sa carte. Vous la gagnez en lisant la fiche jusqu’au bout, ou en faisant pour la première fois ce dont elle parle. Vous en recevez aussi ${cartesParJour === 1 ? 'une' : cartesParJour} au hasard chaque jour où vous jouez. Une carte qui manque peut aussi s’acheter.`;

export const nombreDeGagnees = ({ cartes }: Collection): number => cartes.filter((c) => c.gagnee).length;
export const avancement = (collection: Collection): string => `${nombreDeGagnees(collection)} sur ${collection.cartes.length}`;

export const estComplete = (collection: Collection): boolean => nombreDeGagnees(collection) === collection.cartes.length;
export const recompense = (collection: Collection): string =>
  estComplete(collection) ? `Collection complète : vous avez reçu ${montantExact(collection.creditCentimes)}.` : `Collection complète : ${montantExact(collection.creditCentimes)} à recevoir.`;

export type EtatDeLaCarte = 'gagnee' | 'en_attente' | 'a_acheter' | 'trop_chere';
export function etatDeLaCarte({ fiche, gagnee, prixCentimes }: Carte, { enAttente, disponibleCentimes }: Cartes): EtatDeLaCarte {
  if (gagnee) return 'gagnee';
  if (enAttente.includes(fiche)) return 'en_attente';
  return prixCentimes > disponibleCentimes ? 'trop_chere' : 'a_acheter';
}
