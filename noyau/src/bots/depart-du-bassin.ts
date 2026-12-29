// État de départ des bots d'un bassin (D-0285 P5 et P6, D-0318).

import type { Centimes } from '../argent/argent';
import { lireNombre, type Parametres } from '../parametres/lecture';

export type TailleDeScierie = 'grande' | 'moyenne' | 'petite';

// D-0318 P1 : les scieries du bassin scient au plus ce que scie leur région, à surface de forêt égale,
// et une marge.
export const capaciteDeSciageMaxDuBassin = (productionRegionaleM3: number, surfaceForestiereRegionHa: number, surfaceForestiereBassinHa: number, marge: number): number =>
  (productionRegionaleM3 / surfaceForestiereRegionHa) * surfaceForestiereBassinHa * marge;

export const grandeLigneDansLeBassin = (capaciteDejaPlaceeM3: number, capaciteDeLaGrandeLigneM3: number, capaciteMaxM3: number): boolean =>
  capaciteDejaPlaceeM3 + capaciteDeLaGrandeLigneM3 <= capaciteMaxM3;

// D-0320 P4 : pas plus de scieries que la capacité n'en porte, même toutes petites.
export const nombreDeScieriesDuBassin = (nombrePrevu: number, capaciteMaxM3: number, capaciteDUnePetiteLigneM3: number): number =>
  Math.min(nombrePrevu, Math.floor(capaciteMaxM3 / capaciteDUnePetiteLigneM3));

// D-0318 P1 : le nombre de scieries est donné ; beaucoup de petites lignes, et de plus grosses tant
// qu'elles tiennent dans la capacité.
export function taillesDesScieries(nombre: number, capaciteMaxM3: number, capaciteParTaille: Record<TailleDeScierie, number>, grandesAuPlus: number): TailleDeScierie[] {
  const { grande, moyenne, petite } = capaciteParTaille;
  const tailles: TailleDeScierie[] = Array.from({ length: nombre }, () => 'petite');
  let placee = nombre * petite;
  let rang = 0;
  for (; rang < Math.min(grandesAuPlus, nombre) && grandeLigneDansLeBassin(placee - petite, grande, capaciteMaxM3); rang++) {
    tailles[rang] = 'grande';
    placee += grande - petite;
  }
  for (; rang < nombre && placee - petite + moyenne <= capaciteMaxM3; rang++) {
    tailles[rang] = 'moyenne';
    placee += moyenne - petite;
  }
  return tailles;
}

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
