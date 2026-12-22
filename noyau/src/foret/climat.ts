// Climat : effet année, multiplicateur de croissance par région.
//
// D-0152 C1 (R03-13) : chaque année de jeu, un effet année est tiré par
// région autour de 1, avec la graine de la partie (D-0136).
// D-0200 : loi proche de la normale. On additionne 12 tirages uniformes
// (loi d'Irwin-Hall, moyenne 6, écart-type 1), on centre sur 1 et on met à
// l'échelle de ecart_effet_annee. L'écart à 1 est donc borné à 6 écarts-types.
// Ni trigonométrie ni logarithme : même résultat sur toutes les machines.

import { ecartEnCloche } from '../calcul/cloche';
import { creerHasard, deriverGraine, tirerEntier } from '../hasard/hasard';
import { NOMBRE_DE_MOTS_32 } from '../hasard/mots32';

// La graine ne dépend que de la partie, de la région et de l'année : l'ordre
// dans lequel les régions sont calculées ne change rien.
export function effetAnnee(grainePartie: number, region: string, annee: number, ecartEffetAnnee: number): number {
  if (!Number.isFinite(ecartEffetAnnee) || ecartEffetAnnee < 0) {
    throw new RangeError(`écart de l'effet année refusé : ${ecartEffetAnnee}`);
  }
  let hasard = creerHasard(deriverGraine(grainePartie, `effet_annee:${region}`, annee));
  const uniforme = () => {
    const tirage = tirerEntier(hasard, 0, NOMBRE_DE_MOTS_32 - 1);
    hasard = tirage.etat;
    return tirage.valeur / NOMBRE_DE_MOTS_32;
  };
  return 1 + ecartEffetAnnee * ecartEnCloche(uniforme);
}

// D-0227 F1 : l'effet d'une essence garde le même z que celui de la région
// (z = (effet région − 1) / ecart) et le met à l'échelle de sa sensibilité :
// 1 + z × ecart × sensibilite / 0,08. Comme z × ecart = effet région − 1, on
// n'a pas à diviser par l'écart (qui peut être nul).
const SENSIBILITE_DE_REFERENCE = 0.08; // constante : D-0227 F1, sensibilité qui donne l'effet de la région
export function effetAnneeDeLEssence(
  grainePartie: number,
  region: string,
  annee: number,
  ecartEffetAnnee: number,
  sensibiliteClimat: number,
): number {
  if (!Number.isFinite(sensibiliteClimat) || sensibiliteClimat < 0) {
    throw new RangeError(`sensibilité au climat refusée : ${sensibiliteClimat}`);
  }
  const ecartDeLaRegion = effetAnnee(grainePartie, region, annee, ecartEffetAnnee) - 1;
  return 1 + (ecartDeLaRegion * sensibiliteClimat) / SENSIBILITE_DE_REFERENCE;
}
