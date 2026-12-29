// L'aide de l'État au transport du bois couché par la tempête d'un scénario (D-0369 P3). En partie
// ordinaire, elle n'existe pas.
//
// Dans le bassin, aucun trajet n'atteint la distance minimale, et la grande ligne du dehors est trop
// près : seuls les négociants, qui portent ce bois jusqu'à un port, y ont droit.

import type { Centimes } from '../argent/argent';
import { aideRuptureDeCharge, aidesChablisEnVigueur, aideTransportChablisParTonne, tonnesEnM3, type AideAuTransportDesChablis } from '../etat/aides-et-cotisations';
import { lireNombre, lireTable, type Parametres } from '../parametres';
import type { Monde } from './monde';

const JOURS_PAR_AN = 365; // constante : année de jeu, D-0183
const KG_PAR_TONNE = 1000; // constante : unité de masse

export function creerAidesAuxChablis(monde: () => Monde, p: Parametres) {
  const transport = lireTable(p, 'aide_transport_chablis') as unknown as AideAuTransportDesChablis;
  const ruptureDeChargeParTonne = lireNombre(p, 'aide_rupture_charge_chablis');
  const dureeAns = lireNombre(p, 'duree_aides_chablis_ans');

  return {
    // Par m³ de grumes mené au port par la route, puis chargé sur un bateau. `mortLe` : le jour où l'arbre est tombé.
    jusquAuPortM3(essence: string, mortLe: number | undefined, distanceKm: number, jour: number): Centimes {
      const { scenario, essences } = monde();
      if (scenario === undefined || mortLe !== scenario.tempete.le) return 0;
      if (!aidesChablisEnVigueur((jour - mortLe) / JOURS_PAR_AN, dureeAns)) return 0;
      const parTonne = aideTransportChablisParTonne(distanceKm, false, transport) + aideRuptureDeCharge(1, false, ruptureDeChargeParTonne);
      return Math.round(parTonne / tonnesEnM3(1, essences[essence].densiteKgM3 / KG_PAR_TONNE));
    },
  };
}
