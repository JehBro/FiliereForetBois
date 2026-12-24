// Estimation d'un lot sur pied (R04-14, D-0176).
//
// Volume annoncé = volume vrai × (1 + e). D-0205 G2 : e = erreur_estimation ×
// tirage en cloche (D-0200), donc borné à 6 écarts-types.

import { ecartEnCloche } from '../calcul/cloche';
import { depuisM3, versM3, type Volume } from '../foret/grandeurs';
import { lireNombre, type Parametres } from '../parametres';

export interface Tirage {
  uniforme(): number;
}

export function volumeAnnonce(volumeVrai: Volume, ecartType: number, tirage: Tirage): Volume {
  if (!(ecartType >= 0)) throw new RangeError(`écart-type d'estimation refusé : ${ecartType}`);
  const erreur = ecartType * ecartEnCloche(() => tirage.uniforme());
  return depuisM3(versM3(volumeVrai) * (1 + erreur));
}

// D-0302, D-0304 P4 : sans expertise, un acheteur part du niveau succinct et se trompe davantage.
export function creerEstimation(p: Parametres) {
  const facteur = lireNombre(p, 'facteur_erreur_sans_expertise');
  return {
    facteurErreurSansExpertise: (): number => facteur,
    ecartTypeDEstimation: (ecartTypeDeBase: number, avecExpertise: boolean): number => (avecExpertise ? ecartTypeDeBase : ecartTypeDeBase * facteur),
  };
}
