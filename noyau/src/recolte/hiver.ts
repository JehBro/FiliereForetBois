// Ralentissement d'hiver de l'exploitation (D-0012, R04-10).
//
// Pendant la période de ralentissement, la capacité baisse de taux_reduction_hiver.
// D-0205 G1 : la durée de la période suit une loi uniforme.

export interface PeriodeDeRalentissement {
  premierJour: number;
  dernierJour: number;
}

export interface ParametresReductionHiver {
  tauxReduction: number;
}

export function enRalentissement(jour: number, periode: PeriodeDeRalentissement | null): boolean {
  return periode !== null && jour >= periode.premierJour && jour <= periode.dernierJour;
}

export function facteurCapacite(jour: number, periode: PeriodeDeRalentissement, parametres: ParametresReductionHiver): number {
  if (!(parametres.tauxReduction >= 0 && parametres.tauxReduction <= 1)) {
    throw new RangeError(`taux de réduction d'hiver refusé : ${parametres.tauxReduction}`);
  }
  return enRalentissement(jour, periode) ? 1 - parametres.tauxReduction : 1;
}

export interface ParametresHiver extends ParametresReductionHiver {
  // Jour de l'année (0 à 364) où commence le ralentissement (mois_ralentissement).
  premierJourDansLAnnee: number;
  dureeMinJours: number;
  dureeMaxJours: number;
}

export interface Tirage {
  uniforme(): number;
}

const JOURS_PAR_AN = 365; // constante : D-0183, année de jeu de 365 jours

// D-0205 G1 : durée uniforme en jours entiers, de duree_hiver_min à duree_hiver_max.
export function periodeDeRalentissement(annee: number, parametres: ParametresHiver, tirage: Tirage): PeriodeDeRalentissement {
  const { dureeMinJours, dureeMaxJours } = parametres;
  if (!Number.isSafeInteger(dureeMinJours) || !Number.isSafeInteger(dureeMaxJours) || dureeMinJours < 1 || dureeMaxJours < dureeMinJours) {
    throw new RangeError(`bornes de durée d'hiver refusées : ${dureeMinJours} à ${dureeMaxJours}`);
  }
  const duree = dureeMinJours + Math.floor(tirage.uniforme() * (dureeMaxJours - dureeMinJours + 1));
  const premierJour = annee * JOURS_PAR_AN + parametres.premierJourDansLAnnee;
  return { premierJour, dernierJour: premierJour + duree - 1 };
}
