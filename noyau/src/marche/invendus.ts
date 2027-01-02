// Prix d'une coupe que personne n'a encore achetée, et minimum proposé au joueur.

import { appliquerTaux, tauxEnDixMilliemes, type Centimes } from '../argent/argent';

// D-0307 P2 : chaque séance sans acheteur retire la même part au prix de la précédente,
// jamais sous la limite du vendeur.
export function prixDemandeApresInvendus(prixInitial: Centimes, seancesSansAcheteur: number, limiteDuVendeur: Centimes, baisse: number): Centimes {
  const taux = tauxEnDixMilliemes(baisse);
  let prix = prixInitial;
  for (let seance = 0; seance < seancesSansAcheteur && prix > limiteDuVendeur; seance++) prix -= appliquerTaux(prix, taux);
  return Math.max(prix, limiteDuVendeur);
}

// D-0404 P1 : une offre suffisante tombée faute de place ou d'argent dit que le prix était bon.
export const seanceSansAcheteur = (offres: { atteintLePrix: boolean }[]): boolean => !offres.some((o) => o.atteintLePrix);

// D-0308 P9.
export const prixMinimumParDefaut = (estimation: Centimes, part: number): Centimes => appliquerTaux(estimation, tauxEnDixMilliemes(part));
