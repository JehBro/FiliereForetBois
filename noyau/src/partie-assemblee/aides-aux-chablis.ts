// Les aides de l'État au bois couché par la tempête d'un scénario (D-0369 P3, D-0370 P2 et P5). En partie
// ordinaire, elles n'existent pas.
//
// Transport : dans le bassin, aucun trajet n'atteint la distance minimale, et la grande ligne du dehors
// est trop près. Seuls les négociants, qui portent ce bois jusqu'à un port, y ont droit.

import type { Centimes } from '../argent/argent';
import { aideRuptureDeCharge, aidesChablisEnVigueur, aideStockageChablis, aideTransportChablisParTonne, tonnesEnM3, type AideAuTransportDesChablis } from '../etat/aides-et-cotisations';
import { lireNombre, lireTable, type Parametres } from '../parametres';
import type { Monde } from './monde';

const JOURS_PAR_AN = 365; // constante : année de jeu, D-0183
const KG_PAR_TONNE = 1000; // constante : unité de masse

export function creerAidesAuxChablis(monde: () => Monde, p: Parametres) {
  const transport = lireTable(p, 'aide_transport_chablis') as unknown as AideAuTransportDesChablis;
  const ruptureDeChargeParTonne = lireNombre(p, 'aide_rupture_charge_chablis');
  const tauxDuStockage = lireNombre(p, 'taux_aide_stockage_chablis');
  const plafondDuStockageParTonne = lireNombre(p, 'plafond_aide_stockage_chablis_t');
  const dureeAns = lireNombre(p, 'duree_aides_chablis_ans');

  // Elles s'ouvrent quelques semaines après la tempête, mais leur durée se compte depuis elle.
  function ouvertes(jour: number): boolean {
    const { scenario } = monde();
    return scenario !== undefined && jour >= scenario.aidesLe && aidesChablisEnVigueur((jour - scenario.tempete.le) / JOURS_PAR_AN, dureeAns);
  }

  const m3ParTonne = (essence: string): number => tonnesEnM3(1, monde().essences[essence].densiteKgM3 / KG_PAR_TONNE);

  return {
    // Par m³ de grumes mené au port par la route, puis chargé sur un bateau. `mortLe` : le jour où l'arbre est tombé.
    jusquAuPortM3(essence: string, mortLe: number | undefined, distanceKm: number, jour: number): Centimes {
      if (!ouvertes(jour) || mortLe !== monde().scenario!.tempete.le) return 0;
      const parTonne = aideTransportChablisParTonne(distanceKm, false, transport) + aideRuptureDeCharge(1, false, ruptureDeChargeParTonne);
      return Math.round(parTonne / m3ParTonne(essence));
    },

    // Pour tout dépôt arrosé, sans taille minimale. Le terrain n'est pas aidé. Les tonnes sont celles que
    // la place peut tenir, dans l'essence du scénario.
    auStockage(coutDeLAmenagement: Centimes, capaciteM3: number, jour: number): Centimes {
      if (!ouvertes(jour)) return 0;
      const tonnes = capaciteM3 / m3ParTonne(monde().scenario!.fichier.essenceDeReference);
      return aideStockageChablis(coutDeLAmenagement, tonnes, tauxDuStockage, plafondDuStockageParTonne);
    },
  };
}
