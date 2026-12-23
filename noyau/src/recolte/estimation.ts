// Estimation d'un lot sur pied (R04-14, D-0176).
//
// Volume annoncé = volume vrai × (1 + e). D-0205 G2 : e = erreur_estimation ×
// tirage en cloche (D-0200), donc borné à 6 écarts-types.

import { ecartEnCloche } from '../calcul/cloche';
import { depuisM3, versM3, type Volume } from '../foret/grandeurs';

export interface Tirage {
  uniforme(): number;
}

export function volumeAnnonce(volumeVrai: Volume, ecartType: number, tirage: Tirage): Volume {
  if (!(ecartType >= 0)) throw new RangeError(`écart-type d'estimation refusé : ${ecartType}`);
  const erreur = ecartType * ecartEnCloche(() => tirage.uniforme());
  return depuisM3(versM3(volumeVrai) * (1 + erreur));
}

// D-0302 : sans expertise, un acheteur part du niveau succinct et se trompe davantage. Le
// registre ne fixe que l'ordre (R-31). Faute de chiffre : deux erreurs indépendantes de même
// taille, celle de l'expert et celle de qui déduit le bois de ce qui se voit du chemin.
export function ecartTypeDEstimation(ecartTypeDeBase: number, avecExpertise: boolean): number {
  return avecExpertise ? ecartTypeDeBase : ecartTypeDeBase * Math.sqrt(1 + 1);
}
