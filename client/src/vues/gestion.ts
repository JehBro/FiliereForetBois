// Gérer la forêt d'un autre (U-0110) ou confier les siennes (U-0111) : en phrases et en nombres, sans dessin.

import type { ForetAGerer as ForetDuNoyau, VueDeGestion as GestionDuNoyau, VueDuGestionnaire as GestionnaireDuNoyau } from '../../../noyau/src/partie-assemblee/vue-des-parcelles';
import { dateEnClair, nombreHa, type DateDeJeu } from './bassin';
import { enPourCent, volumeEstime, type Ligne } from './fiche-de-parcelle';

export type ForetAGerer = ForetDuNoyau<DateDeJeu>;
export type VueDuGestionnaire = GestionnaireDuNoyau<DateDeJeu>;
export type VueDeGestion = GestionDuNoyau<DateDeJeu>;

const parcelles = (nombre: number) => `${nombre} parcelle${nombre > 1 ? 's' : ''}`;

export const PHRASE_DE_LA_GESTION = 'Le propriétaire garde sa forêt, paie les travaux et touche l’argent du bois. Vous décidez des coupes, et chaque paiement d’un acheteur vous rapporte votre part.';

export const avertissementDeVolume = ({ volumeMaxM3 }: VueDeGestion): string =>
  `Le propriétaire accepte ${volumeEstime(volumeMaxM3)} vendus sur la durée du contrat. Au-delà, il rompt le contrat dès la vente ; vous touchez quand même votre part de cette vente.`;

export function lignesDeLOffre({ unites, surfaceHa, volumeMaxM3, tauxDeRemuneration, dureeAns, preavisMois }: VueDeGestion): Ligne[] {
  return [
    ['Forêt confiée', `${nombreHa(surfaceHa)}, ${parcelles(unites.length)}`],
    ['Volume à ne pas dépasser', `${volumeEstime(volumeMaxM3)} en ${dureeAns} ans, quand vous voulez`],
    ['Votre part des ventes', enPourCent(tauxDeRemuneration)],
    ['Durée', `${dureeAns} ans, puis d’année en année`],
    ['Pour partir', `${preavisMois} mois de préavis`],
  ];
}

export function lignesDuContrat(gestion: VueDeGestion, { debutLe, finLe, venduM3, enVenteM3 }: NonNullable<VueDeGestion['contrat']>): Ligne[] {
  return [
    ['Forêt confiée', `${nombreHa(gestion.surfaceHa)}, ${parcelles(gestion.unites.length)}`],
    ['Depuis le', dateEnClair(debutLe)],
    ['Vendu depuis le début', `${venduM3 === 0 ? 'rien' : volumeEstime(venduM3)} sur ${volumeEstime(gestion.volumeMaxM3)}`],
    ...(enVenteM3 === 0 ? [] : [['En vente', volumeEstime(enVenteM3)] as Ligne]),
    ['Votre part des ventes', enPourCent(gestion.tauxDeRemuneration)],
    ...(finLe === null ? [] : [['Fin du contrat', dateEnClair(finLe)] as Ligne]),
  ];
}

// Celles qui permettent le plus de vendre d'abord : le joueur est payé au volume.
export const lesPlusProductivesDAbord = (forets: ForetAGerer[]): ForetAGerer[] => [...forets].sort((a, b) => b.volumeMaxM3 - a.volumeMaxM3 || a.unite - b.unite);

export const ligneDeLaForet = (f: ForetAGerer, nomDeLEssence: string): string[] => [nombreHa(f.surfaceHa), String(f.unites.length), nomDeLEssence, volumeEstime(f.volumeMaxM3)];

// ---------------------------------------------------------------- confier ses forêts (U-0111)

export const PHRASE_DU_GESTIONNAIRE = 'Il choisit les coupes comme un propriétaire dont la forêt a la même taille, et les vend. Vous gardez le reste : travaux après coupe, traitement, assurance. Pour vendre une coupe vous-même, il faut d’abord reprendre vos forêts.';

export const lignesDuGestionnaireAChercher = ({ nombreDeParcelles, surfaceHa, dureeAns, preavisMois }: VueDuGestionnaire): Ligne[] => [
  ['Forêts confiées', `toutes les vôtres : ${nombreHa(surfaceHa)}, ${parcelles(nombreDeParcelles)}`],
  ['Durée', `${dureeAns} ans, puis d’année en année`],
  ['Pour les reprendre', `${preavisMois} mois de préavis`],
];

export const lignesDuGestionnaire = ({ nombreDeParcelles, surfaceHa }: VueDuGestionnaire, { taux, volumeMaxM3, venduM3, enVenteM3, debutLe, finLe }: NonNullable<VueDuGestionnaire['contrat']>): Ligne[] => [
  ['Forêts confiées', `${nombreHa(surfaceHa)}, ${parcelles(nombreDeParcelles)}`],
  ['Depuis le', dateEnClair(debutLe)],
  ['Vendu par lui', `${venduM3 === 0 ? 'rien' : volumeEstime(venduM3)} sur ${volumeEstime(volumeMaxM3)}`],
  ...(enVenteM3 === 0 ? [] : [['En vente', volumeEstime(enVenteM3)] as Ligne]),
  ['Sa part des ventes', enPourCent(taux)],
  ...(finLe === null ? [] : [['Vous les reprenez le', dateEnClair(finLe)] as Ligne]),
];

// Des m³ entiers ; null si ce n'est pas un nombre.
export function lireVolume(saisie: string): number | null {
  const texte = saisie.replace(/\s|m³/g, '');
  return /^[1-9]\d{0,8}$/.test(texte) ? Number(texte) : null;
}
