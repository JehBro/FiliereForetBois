// Combien de jours un bois abattu peut attendre avant de perdre une classe (D-0299 P5).
//
// C'est le délai de la consigne C1 par défaut. Il part du cas le plus défavorable : le dégât
// s'installe dès le premier jour (D-0206 L1), puis progresse à sa vitesse moyenne (L2, L3).

import { longueurDuMois } from '../temps/calendrier';
import { facteurChaleurDuMois, type ParametresDegradation, type SorteDeDegat } from './stocks';

const JOURS_PAR_AN = 365; // constante : année de jeu, D-0183
const MOIS_PAR_AN = 12; // constante : calendrier

export function delaiAvantPerte(essence: string, moisDeDepart: number, p: ParametresDegradation): number {
  const groupe = p.groupeDeLEssence[essence];
  if (groupe === undefined) throw new RangeError(`essence sans groupe de dégradation : ${essence}`);
  const delai = (sorte: SorteDeDegat, seuil: number): number => {
    const { vitesse, acceleration } = p.lois[groupe][sorte];
    let mois = moisDeDepart;
    let jourDuMois = 1;
    let intensite = 0;
    for (let jours = 1; jours <= JOURS_PAR_AN; jours++) {
      intensite += vitesse * facteurChaleurDuMois(groupe, sorte, mois - 1, p) * (1 + acceleration * intensite);
      if (intensite >= seuil) return jours;
      if (++jourDuMois > longueurDuMois(mois)) {
        jourDuMois = 1;
        mois = (mois % MOIS_PAR_AN) + 1;
      }
    }
    return JOURS_PAR_AN;
  };
  return Math.min(delai('coloration', p.seuilsColoration[0]), delai('pourriture', p.seuilsPourriture[0]));
}
