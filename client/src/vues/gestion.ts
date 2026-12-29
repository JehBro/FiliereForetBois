// Gérer la forêt d'un autre (U-0110) : les offres et le contrat, en phrases et en nombres, sans dessin.

import type { ForetAGerer as ForetDuNoyau, VueDeGestion as GestionDuNoyau } from '../../../noyau/src/partie-assemblee/vue-des-parcelles';
import { dateEnClair, nombreHa, type DateDeJeu } from './bassin';
import { enPourCent, volumeEstime, type Ligne } from './fiche-de-parcelle';

export type ForetAGerer = ForetDuNoyau<DateDeJeu>;
export type VueDeGestion = GestionDuNoyau<DateDeJeu>;

const parcelles = (nombre: number) => `${nombre} parcelle${nombre > 1 ? 's' : ''}`;

export const PHRASE_DE_LA_GESTION = 'Le propriétaire garde sa forêt, paie les travaux et touche l’argent du bois. Vous décidez des coupes, et chaque paiement d’un acheteur vous rapporte votre part.';

export const avertissementDeVolume = ({ volumeMaxParAnM3 }: VueDeGestion): string =>
  `Le propriétaire accepte ${volumeEstime(volumeMaxParAnM3)} vendus par an. Au-delà, il rompt le contrat dès la vente ; vous touchez quand même votre part de cette vente.`;

export function lignesDeLOffre({ unites, surfaceHa, volumeMaxParAnM3, tauxDeRemuneration, dureeAns, preavisMois }: VueDeGestion): Ligne[] {
  return [
    ['Forêt confiée', `${nombreHa(surfaceHa)}, ${parcelles(unites.length)}`],
    ['Volume à ne pas dépasser', `${volumeEstime(volumeMaxParAnM3)} par an`],
    ['Votre part des ventes', enPourCent(tauxDeRemuneration)],
    ['Durée', `${dureeAns} ans, puis d’année en année`],
    ['Pour partir', `${preavisMois} mois de préavis`],
  ];
}

export function lignesDuContrat(gestion: VueDeGestion, { debutLe, finLe, venduCetteAnneeM3, enVenteM3 }: NonNullable<VueDeGestion['contrat']>): Ligne[] {
  return [
    ['Forêt confiée', `${nombreHa(gestion.surfaceHa)}, ${parcelles(gestion.unites.length)}`],
    ['Depuis le', dateEnClair(debutLe)],
    ['Vendu cette année', `${venduCetteAnneeM3 === 0 ? 'rien' : volumeEstime(venduCetteAnneeM3)} sur ${volumeEstime(gestion.volumeMaxParAnM3)}`],
    ...(enVenteM3 === 0 ? [] : [['En vente', volumeEstime(enVenteM3)] as Ligne]),
    ['Votre part des ventes', enPourCent(gestion.tauxDeRemuneration)],
    ...(finLe === null ? [] : [['Fin du contrat', dateEnClair(finLe)] as Ligne]),
  ];
}

// Celles qui permettent le plus de vendre d'abord : le joueur est payé au volume.
export const lesPlusProductivesDAbord = (forets: ForetAGerer[]): ForetAGerer[] => [...forets].sort((a, b) => b.volumeMaxParAnM3 - a.volumeMaxParAnM3 || a.unite - b.unite);

export const ligneDeLaForet = (f: ForetAGerer, nomDeLEssence: string): string[] => [nombreHa(f.surfaceHa), String(f.unites.length), nomDeLEssence, `${volumeEstime(f.volumeMaxParAnM3)} par an`];
