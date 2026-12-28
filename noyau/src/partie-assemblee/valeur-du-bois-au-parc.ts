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
    valeurAuParcM3(essence: string, qualite: QualiteSciable, scierie: Scierie, lire: LireModule): number {
      const scie = monde().essences[essence].scie!;
      const { prixM3 } = marcheDesSciages.debouche(scie, qualite, lire<EtatDesScieries>('scierie').sciages);
      return scie.partSciee * prixM3 - scie.partTransformee * scierie.coutTransformationM3 + scie.connexesM3;
    },

    transportM3: (essence: string, distanceM: number): number => coutDuTrajet(monde(), distanceM) / monde().essences[essence].chargeCamionM3,
  };
}

// D-0243 P1 : la grande ligne ne scie que des résineux.
export const scieCetteEssence = ({ ligne }: Scierie, essence: string, monde: Monde): boolean =>
  monde.essences[essence].scie !== undefined && (ligne !== 'grande_canter' || monde.essences[essence].groupe === 'resineux');
