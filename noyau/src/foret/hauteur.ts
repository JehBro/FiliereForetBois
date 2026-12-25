// Hauteur dominante d'un peuplement, en mètres : la tempête en a besoin (D-0230 T3, D-0248 P3).
//
// L'état d'une unité ne garde que son indice de hauteur, rapporté à la médiane de son type. La
// médiane en mètres est mesurée sur les mêmes arbres de l'IGN (extraire-etats-ign.mjs) : par
// dizaine d'années en régulier, par tranche de capital en irrégulier.

import { volumeSurPied } from './croissance';
import { versM3ParHa } from './grandeurs';
import type { TypeDePeuplement } from './lois-du-fichier';
import type { UniteForestiere } from './module-croissance';

// Par loi (« 1r », « 3i »…) : [début de la tranche, hauteur médiane en mètres], dans l'ordre.
export type HauteursMedianes = Record<string, [number, number][]>;

const JOURS_PAR_AN = 365; // constante : année de jeu, D-0183
const MILLIEMES = 1000; // constante : indice de hauteur en millièmes (format de bassin)

export function hauteurMedianeM(type: TypeDePeuplement, irregulier: boolean, repere: number, hauteurs: HauteursMedianes): number {
  const nom = `${type}${irregulier ? 'i' : 'r'}`;
  const tranches = hauteurs[nom];
  if (tranches === undefined || tranches.length === 0) throw new Error(`hauteurs médianes : pas de loi « ${nom} »`);
  // Plus jeune que les relevés : la hauteur croît depuis zéro jusqu'à la première tranche.
  const [premier, premiereHauteur] = tranches[0];
  if (repere < premier) return (premiereHauteur * repere) / premier;
  return tranches.reduce((h, [debut, hauteur]) => (debut <= repere ? hauteur : h), premiereHauteur);
}

export function hauteurDominanteM({ type, peuplement }: Pick<UniteForestiere, 'type' | 'peuplement'>, indiceMilliemes: number, hauteurs: HauteursMedianes): number {
  const irregulier = peuplement.traitement === 'irregulier';
  const repere = irregulier ? versM3ParHa(volumeSurPied(peuplement)) : peuplement.ageJours / JOURS_PAR_AN;
  return (hauteurMedianeM(type, irregulier, repere, hauteurs) * indiceMilliemes) / MILLIEMES;
}
