// Les aides de l'État au bois de la crise d'un scénario : couché par la tempête (D-0369 P3, D-0370 P2 et
// P5) ou tué par les scolytes (D-0216 P5). En partie ordinaire, elles n'existent pas.
//
// Transport : dans le bassin, aucun trajet n'atteint la distance minimale, et la grande ligne du dehors
// est trop près. Y a droit qui porte ce bois jusqu'à un port : les négociants et le joueur (D-0382 P3).

import type { Centimes } from '../argent/argent';
import { aideRuptureDeCharge, aidesChablisEnVigueur, aideStockageDUnDepot, aideTransportChablisParTonne, tonnesEnM3, type AideAuTransportDesChablis } from '../etat/aides-et-cotisations';
import { lireNombre, lireTable, type Parametres } from '../parametres';
import type { DepartApresKlaus, DepartDuScenario } from './depart-du-scenario';
import type { Monde } from './monde';

// `mortLe` : le jour où l'arbre est tombé ou mort. `attaque` : par des scolytes.
export interface BoisDeLaCrise {
  essence: string;
  mortLe?: number;
  attaque?: boolean;
}

const KG_PAR_TONNE = 1000; // constante : unité de masse

export function creerAidesAuxChablis(monde: () => Monde, p: Parametres) {
  const transport = lireTable(p, 'aide_transport_chablis') as unknown as AideAuTransportDesChablis;
  const ruptureDeChargeParTonne = lireNombre(p, 'aide_rupture_charge_chablis');
  const tauxDuStockage = lireNombre(p, 'taux_aide_stockage_chablis');
  const plafondDuStockageParTonne = lireNombre(p, 'plafond_aide_stockage_chablis_t');
  const dureeAns = lireNombre(p, 'duree_aides_chablis_ans');

  function ouvertes(scenario: DepartDuScenario | undefined, jour: number): scenario is DepartApresKlaus {
    return scenario?.nom === 'klaus' && aidesChablisEnVigueur({ tempeteLe: scenario.tempete.le, ouvertesLe: scenario.aidesLe }, jour, dureeAns);
  }

  const m3ParTonne = (essence: string): number => tonnesEnM3(1, monde().essences[essence].densiteKgM3 / KG_PAR_TONNE);

  return {
    // Par m³ de grumes mené au port par la route, puis chargé sur un bateau.
    jusquAuPortM3({ essence, mortLe, attaque }: BoisDeLaCrise, distanceKm: number, jour: number): Centimes {
      const { scenario } = monde();
      // D-0216 P5 : un montant par m³, jusqu'à la fin du scénario.
      if (scenario?.nom === 'scolytes') {
        const { fichier: { essenceDeReference, aideTransportHorsBassin }, aidesLe, finLe } = scenario;
        return attaque === true && essence === essenceDeReference && jour >= aidesLe && jour <= finLe ? aideTransportHorsBassin.montantM3 : 0;
      }
      if (!ouvertes(scenario, jour) || mortLe !== scenario.tempete.le) return 0;
      const parTonne = aideTransportChablisParTonne(distanceKm, false, transport) + aideRuptureDeCharge(1, false, ruptureDeChargeParTonne);
      return Math.round(parTonne / m3ParTonne(essence));
    },

    // Les tonnes sont celles que la place peut tenir, dans l'essence du scénario.
    auStockage(arrose: boolean, coutAmenagement: Centimes, capaciteM3: number, jour: number): Centimes {
      const { scenario } = monde();
      if (!ouvertes(scenario, jour)) return 0;
      const capaciteT = capaciteM3 / m3ParTonne(scenario.fichier.essenceDeReference);
      return aideStockageDUnDepot({ arrose, capaciteT, coutAmenagement }, tauxDuStockage, plafondDuStockageParTonne);
    },
  };
}
