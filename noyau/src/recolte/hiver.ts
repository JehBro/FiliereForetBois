// Ralentissement d'hiver de l'exploitation (D-0012, R04-10).
//
// Pendant la période de ralentissement, la capacité baisse de taux_reduction_hiver.
// La loi qui tire la durée de la période n'est pas décidée : remontée R-7.

export interface PeriodeDeRalentissement {
  premierJour: number;
  dernierJour: number;
}

export interface ParametresReductionHiver {
  tauxReduction: number;
}

export function facteurCapacite(jour: number, periode: PeriodeDeRalentissement, parametres: ParametresReductionHiver): number {
  if (!(parametres.tauxReduction >= 0 && parametres.tauxReduction <= 1)) {
    throw new RangeError(`taux de réduction d'hiver refusé : ${parametres.tauxReduction}`);
  }
  const pendant = jour >= periode.premierJour && jour <= periode.dernierJour;
  return pendant ? 1 - parametres.tauxReduction : 1;
}
