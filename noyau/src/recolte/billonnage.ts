// Diamètre fin bout et tronçonnage d'une tige en billons.
//
// D-0008 (R04-12) : décroissance linéaire depuis 1,30 m, moins deux épaisseurs d'écorce.
// D-0009 : le scieur choisit les longueurs ; elles décident du diamètre fin bout de chaque billon.

export interface ProfilDeTige {
  decroissanceCmParM: number;
  // Épaisseur d'écorce d'un côté, en cm.
  ecorceCm: number;
}

export interface BillonDecoupe {
  longueurM: number;
  distanceFinBoutDepuis130M: number;
  diametreFinBoutSousEcorceCm: number;
}

const HAUTEUR_DE_MESURE_M = 1.3; // constante : le diamètre de référence se mesure à 1,30 m
const COTES_D_ECORCE = 2; // constante : le diamètre traverse l'écorce deux fois

export function diametreFinBoutSousEcorce(diametre130Cm: number, distanceDepuis130M: number, profil: ProfilDeTige): number {
  return diametre130Cm - profil.decroissanceCmParM * distanceDepuis130M - COTES_D_ECORCE * profil.ecorceCm;
}

// La hauteur de souche est un argument : sa valeur n'est pas décidée dans le registre.
export function decouper(
  diametre130Cm: number,
  longueursM: number[],
  hauteurSoucheM: number,
  profil: ProfilDeTige,
): BillonDecoupe[] {
  if (!(hauteurSoucheM >= 0)) throw new RangeError(`hauteur de souche refusée : ${hauteurSoucheM}`);
  let hauteurDuFinBout = hauteurSoucheM;
  return longueursM.map((longueurM) => {
    if (!(longueurM > 0)) throw new RangeError(`longueur de billon refusée : ${longueurM}`);
    hauteurDuFinBout += longueurM;
    const distance = hauteurDuFinBout - HAUTEUR_DE_MESURE_M;
    return {
      longueurM,
      distanceFinBoutDepuis130M: distance,
      diametreFinBoutSousEcorceCm: diametreFinBoutSousEcorce(diametre130Cm, distance, profil),
    };
  });
}
