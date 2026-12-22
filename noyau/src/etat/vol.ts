// Vol de bois (R09-10, D-0099, D-0238).
//
// Pas encore construit, faute de forme dans le registre (remontée R-13) :
// l'attrait d'une parcelle pour un réseau (V1) et la chance de vol en bord de
// route selon la durée et l'éloignement (V3).

const CAMIONS_MIN_D_UN_VOL = 1; // constante : D-0238 V1, 1 à 3 camions
const CAMIONS_MAX_D_UN_VOL = 3; // constante : D-0238 V1

export interface ParametresVol {
  probabiliteVol: number; // probabilite_vol
  reductionSurveillance: number;
}

// R09-10 : aucune protection possible en forêt ; la surveillance payante réduit
// le risque d'un lot stocké (dépôt, et bord de route d'après D-0238 V3).
export function probabiliteDeVol(lieu: 'foret' | 'bord_de_route' | 'depot', surveillance: boolean, p: ParametresVol): number {
  if (lieu === 'foret' || !surveillance) return p.probabiliteVol;
  return p.probabiliteVol * (1 - p.reductionSurveillance);
}

// D-0238 V1 : 1 à 3 camions, chaque nombre avec la même chance.
export function volumeDUnVolSurPied(tirage: number, chargeCamionM3: number): number {
  const nombreDeValeurs = CAMIONS_MAX_D_UN_VOL - CAMIONS_MIN_D_UN_VOL + 1;
  const camions = CAMIONS_MIN_D_UN_VOL + Math.min(nombreDeValeurs - 1, Math.floor(tirage * nombreDeValeurs));
  return camions * chargeCamionM3;
}

// D-0238 V2 : jusqu'à depassement_contrat_max du lot, chaque part avec la même chance.
export function depassementDeContrat(tirage: number, volumeDuLot: number, depassementMax: number): number {
  return tirage * depassementMax * volumeDuLot;
}

// D-0238 V2 : le dépassement n'est vu que si le lot a été martelé ou vérifié à la réception.
export function depassementVu(lotMartele: boolean, verifieALaReception: boolean): boolean {
  return lotMartele || verifieALaReception;
}

// D-0238 V4 : aucune assurance ne couvre un vol (S-0053).
export function volAssurable(): boolean {
  return false;
}
