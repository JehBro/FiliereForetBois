// Climat : effet année, multiplicateur de croissance par région.
//
// D-0152 C1 (R03-13) : chaque année de jeu, un effet année est tiré par
// région autour de 1, avec la graine de la partie (D-0136).
// D-0200 : loi proche de la normale. On additionne 12 tirages uniformes
// (loi d'Irwin-Hall, moyenne 6, écart-type 1), on centre sur 1 et on met à
// l'échelle de ecart_effet_annee. L'écart à 1 est donc borné à 6 écarts-types.
// Ni trigonométrie ni logarithme : même résultat sur toutes les machines.

import { creerHasard, deriverGraine, tirerEntier } from '../hasard/hasard';
import { NOMBRE_DE_MOTS_32 } from '../hasard/mots32';

const NOMBRE_DE_TIRAGES = 12; // constante : D-0200, 12 tirages uniformes
const MOYENNE_DE_LA_SOMME = 6; // constante : moyenne de 12 tirages uniformes sur [0, 1[

// La graine ne dépend que de la partie, de la région et de l'année : l'ordre
// dans lequel les régions sont calculées ne change rien.
export function effetAnnee(grainePartie: number, region: string, annee: number, ecartEffetAnnee: number): number {
  if (!Number.isFinite(ecartEffetAnnee) || ecartEffetAnnee < 0) {
    throw new RangeError(`écart de l'effet année refusé : ${ecartEffetAnnee}`);
  }
  let hasard = creerHasard(deriverGraine(grainePartie, `effet_annee:${region}`, annee));
  let somme = 0;
  for (let i = 0; i < NOMBRE_DE_TIRAGES; i++) {
    const tirage = tirerEntier(hasard, 0, NOMBRE_DE_MOTS_32 - 1);
    somme += tirage.valeur / NOMBRE_DE_MOTS_32;
    hasard = tirage.etat;
  }
  return 1 + ecartEffetAnnee * (somme - MOYENNE_DE_LA_SOMME);
}
