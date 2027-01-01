// Le bassin n'est pas une île (D-0321) : un seul « extérieur », sans carte ni visage, vend du bois
// rond aux scieries, prend leurs sciages, et reprend les lots dont personne ne veut.

import { appliquerTaux, tauxEnDixMilliemes, type Centimes } from '../argent/argent';

// D-0322 P2 : rendu bord de route, donc abattu et débardé, puis transporté.
export const prixDAchatALExterieur = (prixExterieur: Centimes, abattageEtDebardage: Centimes, transport: Centimes): Centimes => prixExterieur + abattageEtDebardage + transport;

// D-0339 P5 : le prix du scénario est déjà un prix au bord de la route.
export const prixDAchatDehorsAvecLaSerie = (prixDuScenario: Centimes, transport: Centimes): Centimes => prixDuScenario + transport;

// D-0370 P1 : une droite entre deux années connues ; hors de la série, son année la plus proche.
export function prixDuDehorsParAnnee(serie: Record<string, number>, annee: number): number {
  const connues = Object.keys(serie).map(Number).sort((a, b) => a - b);
  const avant = connues.filter((a) => a <= annee).at(-1) ?? connues[0];
  const apres = connues.find((a) => a >= annee) ?? avant;
  if (apres <= avant) return serie[avant];
  return serie[avant] + ((serie[apres] - serie[avant]) * (annee - avant)) / (apres - avant);
}

// D-0374 P2 : un bois qui se perd ne vaut pas plus, s'il reste invendu, que ce que le dehors en paie.
export const prixPourLaValeurDuBoisMenace = (prixAffiche: Centimes, prixDuDehors: Centimes): Centimes => Math.min(prixAffiche, prixDuDehors);

// D-0322 P1 : dehors aussi, le bois se vend en lots mélangés. Les parts font 1 en tout.
export const lotsAchetesDehors = (volumeM3: number, melange: Record<string, number>): Record<string, number> => Object.fromEntries(Object.entries(melange).map(([sorte, part]) => [sorte, volumeM3 * part]));

// D-0321 P2 : dans l'année, au plus une part de ce que la scierie peut scier.
export const volumeAchetableALExterieur = (capaciteAnnuelleM3: number, dejaAcheteDehorsM3: number, partMax: number): number => Math.max(0, capaciteAnnuelleM3 * partMax - dejaAcheteDehorsM3);

// D-0321 P3 : transport déduit, sans limite de volume.
export const prixDeVenteDesSciagesALExterieur = (prixDeDepart: Centimes, ecartExport: number): Centimes => appliquerTaux(prixDeDepart, tauxEnDixMilliemes(ecartExport));

// D-0321 P4, D-0360 P2 : la grande ligne restée hors du bassin n'achète qu'en dernier recours, toutes
// essences ; null pour un lot encore en vente, ou sans bois d'œuvre (D-0363 P3).
export const rachatParLaGrandeLigneExterieure = ({ invendu, sciable }: { invendu: boolean; sciable: boolean }, prixExterieur: Centimes, transport: Centimes): Centimes | null =>
  (invendu && sciable ? prixExterieur - transport : null);

// D-0378 P1 : la série d'un scénario historique est un prix payé en forêt. L'acheteur y a déjà compté son
// transport. Tout autre prix du dehors est celui du dehors : le transport reste à payer.
export const offreDuDehorsSurPied = ({ scenarioHistorique, essenceDeLaSerie, valeurDeLaSerie, prixExterieur, transportExterieur }: { scenarioHistorique: boolean; essenceDeLaSerie: boolean; valeurDeLaSerie: Centimes; prixExterieur: Centimes; transportExterieur: Centimes }): Centimes =>
  (scenarioHistorique && essenceDeLaSerie ? valeurDeLaSerie : prixExterieur - transportExterieur);

// D-0369 P2 : un lot de bois couché de gré à gré reste proposé tant qu'il vaut quelque chose. Sans
// attendre la fin de sa vente, elle fait son offre à chaque séance.
export const grandeLigneOffreALaSeanceSurUnGreAGre = (boisCouche: boolean): boolean => boisCouche;

// D-0360 P2 : à sa limite pile, il accepte.
export const rachatAccepteParLeProprietaire = (offre: Centimes, limiteDuProprietaire: Centimes): boolean => offre >= limiteDuProprietaire;
