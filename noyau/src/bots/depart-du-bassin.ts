// État de départ des bots d'un bassin (D-0285 P5 et P6, D-0318).

import type { Centimes } from '../argent/argent';
import { lireNombre, type Parametres } from '../parametres/lecture';

export type TailleDeScierie = 'grande' | 'moyenne' | 'petite';

// D-0318 P1 : ce que scie la région, à surface de forêt égale.
export const productionReelleRapporteeAuBassin = (productionRegionaleM3: number, surfaceForestiereRegionHa: number, surfaceForestiereBassinHa: number): number =>
  (productionRegionaleM3 / surfaceForestiereRegionHa) * surfaceForestiereBassinHa;

// D-0358 P1. Rend le rang de la combinaison retenue ; à écart égal, la première.
export function combinaisonLaPlusProche(productionRapporteeM3: number, combinaisons: { nombreDeScieries: number; capaciteM3: number }[], nombreMax: number): number {
  let retenue = -1;
  let ecartRetenu = Infinity;
  combinaisons.forEach(({ nombreDeScieries, capaciteM3 }, rang) => {
    const ecart = Math.abs(capaciteM3 - productionRapporteeM3);
    if (nombreDeScieries > nombreMax || ecart >= ecartRetenu) return;
    retenue = rang;
    ecartRetenu = ecart;
  });
  return retenue;
}

// D-0318 P1 : le nombre est donné ; beaucoup de petites lignes, et de plus grosses tant qu'elles tiennent
// dans la capacité. D-0320 P4 : pas plus de scieries que la capacité n'en porte, même toutes petites.
// La partie n'applique pas encore D-0358 P1, qui retirerait des scieries à trois régions (R-73).
export function taillesDesScieries(nombrePrevu: number, capaciteMaxM3: number, capaciteParTaille: Record<TailleDeScierie, number>, grandesAuPlus: number): TailleDeScierie[] {
  const { grande, moyenne, petite } = capaciteParTaille;
  // Un petit bassin d'essai garde toujours une scierie.
  const nombre = Math.max(1, Math.min(nombrePrevu, Math.floor(capaciteMaxM3 / petite)));
  const tailles: TailleDeScierie[] = Array.from({ length: nombre }, () => 'petite');
  let placee = nombre * petite;
  let rang = 0;
  for (; rang < Math.min(grandesAuPlus, nombre) && placee - petite + grande <= capaciteMaxM3; rang++) {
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
