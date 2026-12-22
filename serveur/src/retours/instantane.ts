// Instantané de la partie au moment d'un feedback (D-0210).
//
// S1 : profondeur complète par référence (jour, photo qui précède, position dans le
// journal) ; l'état se recalcule à l'identique (D-0136, D-0138).
// S2 : largeur lisible par copie : la vue du joueur, rien de ce qu'il n'a pas le droit de voir.

import type { Noyau, Partie, Photo } from '../partie/serveur-de-partie';

export interface ReferenceEtat {
  jourCalcule: number;
  jourPhoto: number;
  // Nombre de commandes du journal prises en compte à cet instant.
  positionJournal: number;
}

export interface Instantane<V> {
  reference: ReferenceEtat;
  extrait: V;
}

export function prendre<E, V>(partie: Partie<E>, acteur: string, noyau: Noyau<E, V>): Instantane<V> {
  return {
    reference: {
      jourCalcule: partie.jourCalcule,
      jourPhoto: photoQuiPrecede(partie.photos, partie.jourCalcule).jour,
      positionJournal: partie.journal.length,
    },
    extrait: noyau.vue(acteur, partie.etat),
  };
}

// Outil de l'administrateur (S3) : la photo, puis les seules commandes connues à cet instant.
export function recalculer<E, V>(partie: Partie<E>, reference: ReferenceEtat, noyau: Noyau<E, V>): E {
  const photo = partie.photos.find((p) => p.jour === reference.jourPhoto);
  if (photo === undefined) throw new Error(`photo du jour ${reference.jourPhoto} absente : l'état ne peut plus être recalculé`);
  const journal = partie.journal.slice(0, reference.positionJournal);
  let { etat } = photo;
  for (let jour = photo.jour + 1; jour <= reference.jourCalcule; jour++) {
    etat = noyau.avancerUnJour(etat, jour, journal.filter((c) => c.jour === jour));
  }
  return etat;
}

// Garde les `garder` dernières photos et toutes celles qu'une référence protège.
export function purgerPhotos<E>(partie: Partie<E>, garder: number, protegees: ReferenceEtat[]): Partie<E> {
  const dernieres = [...partie.photos].sort((a, b) => a.jour - b.jour).slice(-garder);
  const jours = new Set([...dernieres.map((p) => p.jour), ...protegees.map((r) => r.jourPhoto)]);
  return { ...partie, photos: partie.photos.filter((p) => jours.has(p.jour)) };
}

function photoQuiPrecede<E>(photos: Photo<E>[], jour: number): Photo<E> {
  const avant = photos.filter((p) => p.jour <= jour);
  if (avant.length === 0) throw new Error(`aucune photo au jour ${jour} ou avant`);
  return avant.reduce((a, b) => (b.jour > a.jour ? b : a));
}
