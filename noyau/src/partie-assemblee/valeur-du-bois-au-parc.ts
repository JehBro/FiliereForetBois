// Ce que rapporte un m³ de bois rond une fois arrivé à la scierie : ses sciages et ses connexes, sciage payé.

import type { Parametres } from '../parametres';
import type { LireModule } from './commandes-de-foret';
import { creerMarcheDesSciages } from './marche-des-sciages';
import { coutDuTrajet, type Monde, type Scierie } from './monde';
import type { EtatDesScieries } from './sciage';
import type { QualiteSciable } from './valeurs';

export function creerValeurDuBoisAuParc(monde: () => Monde, p: Parametres) {
  const marcheDesSciages = creerMarcheDesSciages(monde, p);

  return {
    valeurAuParcM3(essence: string, qualite: QualiteSciable, scierie: Scierie, certifie: boolean, lire: LireModule): number {
      const scie = monde().essences[essence].scie!;
      const { prixM3 } = marcheDesSciages.debouche(scie, qualite, certifie, lire<EtatDesScieries>('scierie').sciages);
      return scie.partSciee * prixM3 - scie.partTransformee * scierie.coutTransformationM3 + scie.connexesM3;
    },

    transportM3: (essence: string, distanceM: number): number => coutDuTrajet(monde(), distanceM) / monde().essences[essence].chargeCamionM3,
  };
}
