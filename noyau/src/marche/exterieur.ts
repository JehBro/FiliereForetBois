// Le bassin n'est pas une île (D-0321) : un seul « extérieur », sans carte ni visage, vend du bois
// rond aux scieries, prend leurs sciages, et reprend des résineux dont personne ne veut.

import { appliquerTaux, tauxEnDixMilliemes, type Centimes } from '../argent/argent';

// D-0322 P2 : rendu bord de route, donc abattu et débardé, puis transporté.
export const prixDAchatALExterieur = (prixExterieur: Centimes, abattageEtDebardage: Centimes, transport: Centimes): Centimes => prixExterieur + abattageEtDebardage + transport;

// D-0339 P5 : le prix du scénario est déjà un prix au bord de la route.
export const prixDAchatDehorsAvecLaSerie = (prixDuScenario: Centimes, transport: Centimes): Centimes => prixDuScenario + transport;

// D-0322 P1 : dehors aussi, le bois se vend en lots mélangés. Les parts font 1 en tout.
export const lotsAchetesDehors = (volumeM3: number, melange: Record<string, number>): Record<string, number> => Object.fromEntries(Object.entries(melange).map(([sorte, part]) => [sorte, volumeM3 * part]));

// D-0321 P2 : dans l'année, au plus une part de ce que la scierie peut scier.
export const volumeAchetableALExterieur = (capaciteAnnuelleM3: number, dejaAcheteDehorsM3: number, partMax: number): number => Math.max(0, capaciteAnnuelleM3 * partMax - dejaAcheteDehorsM3);

// D-0321 P3 : transport déduit, sans limite de volume.
export const prixDeVenteDesSciagesALExterieur = (prixDeDepart: Centimes, ecartExport: number): Centimes => appliquerTaux(prixDeDepart, tauxEnDixMilliemes(ecartExport));

export interface LotEnFinDeVente {
  resineux: boolean;
  sciable: boolean;
  invendu: boolean;
}

// D-0321 P4 : la grande ligne restée hors du bassin n'achète qu'en dernier recours ; null pour un autre lot.
export const rachatParLaGrandeLigneExterieure = ({ resineux, sciable, invendu }: LotEnFinDeVente, prixExterieur: Centimes, transport: Centimes): Centimes | null =>
  (resineux && sciable && invendu ? prixExterieur - transport : null);
