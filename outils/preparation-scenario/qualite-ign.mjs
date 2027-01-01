// Le sens des classes QUALITE de l'IGN dans le jeu (D-0373 P1). BI n'est plus vendu comme bois d'œuvre.

const CLASSE_DU_JEU = { 'S+': 'Q1', S1: 'Q2', S2: 'Q3', BI: 'bois_industrie' };
const TOUR_MIN_M = 0.705; // l'IGN ne juge pas les arbres plus petits (D-0373 P3)

export const CLASSES_DU_JEU = Object.values(CLASSE_DU_JEU);

export function classeDuJeu(qualite) {
  const classe = CLASSE_DU_JEU[qualite];
  if (classe === undefined) throw new RangeError(`classe de qualité inconnue : « ${qualite} »`);
  return classe;
}

// D-0377 P1 : trop peu de placettes dans la région ne disent rien d'elle, la France en tient lieu.
export const repartitionRetenue = (placettesDansLaRegion, repartitionRegion, repartitionFrance, seuilPlacettes) =>
  (placettesDansLaRegion >= seuilPlacettes ? repartitionRegion : repartitionFrance);

export const qualiteJugee = (circonferenceM) => circonferenceM >= TOUR_MIN_M;
