// Les contrats d'approvisionnement du joueur (V7, U-0122, D-0144) : textes et nombres, sans dessin.

import type { ContratDuJoueur, ContratPossible } from '../../../noyau/src/partie-assemblee/vue-du-marche';
import { dateEnClair, type DateDeJeu } from './bassin';
import { nomDeLaScierie } from './evenements';
import { nomDeLEssence, type Ligne } from './fiche-de-parcelle';
import { metresCubes, type Marche } from './marche';
import { montantExact } from './montants';

export type Contrat = ContratDuJoueur<DateDeJeu>;

const CENT = 100;

export const CE_QU_EST_UN_CONTRAT = 'Un contrat fixe d’avance un volume de bois à scier par trimestre, livré au bord de la route. Celui qui a un contrat est servi avant les autres.';

export const commentMarcheUnContrat = ({ reglesDesContrats: { revisionEnMois, penaliteEnPart } }: Marche): string =>
  `Le prix est celui du marché le jour de la signature, puis il est revu tous les ${revisionEnMois} mois. Si le vendeur ne livre pas tout dans le trimestre, il paie ${penaliteEnPart * CENT} % de la valeur manquante, et le contrat baisse à ce qu’il a livré. Celui qui rompt paie ${penaliteEnPart * CENT} % de ce qui restait à livrer.`;

export function aucunContratPossible({ monBois }: Marche): string {
  return monBois === null
    ? 'Aucune forêt publique n’a de bois à vous promettre en ce moment.'
    : 'Aucune scierie du bassin ne cherche de contrat en ce moment : celles qui ont déjà un tiers de leur bois sous contrat n’en signent plus.';
}

const prixParQualite = ({ Q1, Q2, Q3 }: Contrat['prixParQualite']): string => `${montantExact(Q1)} en première qualité, ${montantExact(Q2)} en deuxième, ${montantExact(Q3)} en troisième, par m³`;

export const sensDuContrat = ({ jeVends, scierie }: Pick<Contrat, 'jeVends' | 'scierie'>): string =>
  jeVends ? `Vous livrez la ${nomDeLaScierie(scierie).toLowerCase()}` : `Une forêt publique livre votre ${nomDeLaScierie(scierie).toLowerCase()}`;

export const ligneDuContrat = (c: Contrat): string[] => [
  sensDuContrat(c), metresCubes(c.volumeTrimestreM3), metresCubes(Math.min(c.livreM3, c.volumeTrimestreM3)), dateEnClair(c.finDuTrimestreLe), dateEnClair(c.finitLe),
];

export const ceQueCouteLaRupture = ({ penaliteDeRuptureCentimes }: Contrat): string => `Rompre vous coûterait ${montantExact(penaliteDeRuptureCentimes)}.`;

export const nomDuContratPossible = ({ essence, scierie, jeVends, distanceKm }: ContratPossible): string =>
  `${nomDeLEssence(essence)}, ${jeVends ? `pour la ${nomDeLaScierie(scierie).toLowerCase()}` : 'd’une forêt publique'} à ${Math.round(distanceKm)} km`;

export const detailDuContratPossible = (c: ContratPossible): Ligne[] => [
  ['Sens', sensDuContrat(c)],
  ['Au plus', `${metresCubes(c.maxTrimestreM3)} par trimestre`],
  ['Prix aujourd’hui', prixParQualite(c.prixParQualite)],
  ['Distance moyenne', `${Math.round(c.distanceKm)} km`],
];

// Null si le volume est illisible ou dépasse ce que le partenaire accepte.
export function lireVolume(saisie: string, maximum: number): number | null {
  const lu = Number(saisie.replace(/\s/g, ''));
  return Number.isSafeInteger(lu) && lu > 0 && lu <= maximum ? lu : null;
}
