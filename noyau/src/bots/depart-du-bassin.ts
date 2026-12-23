// État de départ des bots d'un bassin (D-0285 P5 et P6).

import type { Centimes } from '../argent/argent';
import { lireNombre, type Parametres } from '../parametres/lecture';

export type TailleDeScierie = 'grande' | 'moyenne' | 'petite';

export function creerDepartDuBassin(parametres: Parametres) {
  const moisDeCharges = lireNombre(parametres, 'tresorerie_depart_bot_mois');
  const joursDeStock = lireNombre(parametres, 'stock_depart_scierie_jours');
  const grandesAuPlus = lireNombre(parametres, 'grandes_lignes_max_par_bassin');

  return {
    // P5 : de quoi tenir quelques mois sans rien vendre.
    tresorerieDeDepartDuBot(chargesMensuelles: Centimes): Centimes {
      return Math.round(chargesMensuelles * moisDeCharges);
    },

    // P5 : le parc se remplit d'abord, le reste attend au bord de la route.
    stockDeDepartDeLaScierie(consommationJournaliereM3: number, capaciteDuParcM3: number): { parcM3: number; bordDeRouteM3: number } {
      const stock = consommationJournaliereM3 * joursDeStock;
      const parcM3 = Math.min(stock, capaciteDuParcM3);
      return { parcM3, bordDeRouteM3: stock - parcM3 };
    },

    // P6 : des grandes lignes (une au plus), puis des moyennes, tant que le reste à couvrir
    // les remplit ; les petites finissent, la dernière peut dépasser la consommation.
    scieriesBotsDeDepart(consommationDuBassinM3: number, capaciteParTaille: Record<TailleDeScierie, number>): TailleDeScierie[] {
      if (Object.values(capaciteParTaille).some((c) => !(c > 0))) throw new RangeError('capacité de scierie refusée : elle doit être positive');
      const scieries: TailleDeScierie[] = [];
      let resteACouvrir = consommationDuBassinM3;
      const ajouter = (taille: TailleDeScierie, nombre: number) => {
        for (let i = 0; i < nombre; i++) scieries.push(taille);
        resteACouvrir -= nombre * capaciteParTaille[taille];
      };
      ajouter('grande', Math.min(grandesAuPlus, Math.floor(resteACouvrir / capaciteParTaille.grande)));
      ajouter('moyenne', Math.floor(resteACouvrir / capaciteParTaille.moyenne));
      ajouter('petite', Math.ceil(resteACouvrir / capaciteParTaille.petite));
      return scieries;
    },
  };
}
