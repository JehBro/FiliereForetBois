// Le dépôt de bois du joueur (V5, D-0105, D-0330) : textes et nombres, sans dessin. Tout est
// calculé par le serveur ; ici, on ne fait que multiplier un tarif par la taille choisie.

import type { CoutsDUnDepot, VueDuDepot } from '../../../noyau/src/partie-assemblee/vue-du-depot';
import type { SorteDeDepot } from '../../../noyau/src/partie-assemblee/depot-du-joueur';
import type { Consigne } from '../../../noyau/src/supply/consignes';
import { dateEnClair, type DateDeJeu } from './bassin';
import type { Ligne } from './fiche-de-parcelle';
import { montantExact, prixUnitaire } from './montants';

export type Depot = VueDuDepot<DateDeJeu> & { demandeEnAttente: boolean };
export type MonDepot = NonNullable<Depot['depot']>;
type Lieu = { x: number; y: number };

export const SORTES: SorteDeDepot[] = ['sec', 'arrose'];
export const NOM_DE_LA_SORTE: Record<SorteDeDepot, string> = { sec: 'Dépôt sec', arrose: 'Dépôt arrosé' };

export const POURQUOI_UN_DEPOT = 'L’hiver, les camions ne passent plus sur les pistes : le bois coupé reste bloqué en forêt. Un dépôt, au bord d’une route, se remplit avant et se vide toute l’année. Il est gardé, personne n’y vole.';

export const phraseDeLaSorte = (sorte: SorteDeDepot, { conservationArroseAns }: Pick<Depot, 'conservationArroseAns'>): string =>
  (sorte === 'sec' ? 'Moins cher, mais le bois s’y abîme comme au bord de la route.' : `Le bois, tenu mouillé, n’y vieillit pas pendant ${conservationArroseAns} ans.`);

const m3 = (volume: number) => `${volume.toLocaleString('fr-FR', { maximumFractionDigits: 0 })} m³`;

// Un nombre entier de m³, ou null.
export function lireLaTaille(texte: string, max: number): number | null {
  const propre = texte.replace(/[\s\u202f\u00a0]|m³/g, '');
  const taille = /^\d+$/.test(propre) ? Number(propre) : 0;
  return taille >= 1 && taille <= max ? taille : null;
}

export function lignesDuProjet({ constructionCentimesM3, entreeCentimesM3, gardeCentimesM3An, sortieCentimesM3 }: CoutsDUnDepot, tailleM3: number | null): Ligne[] {
  return [
    ['Construction, terrain compris', tailleM3 === null ? `${montantExact(constructionCentimesM3)} par m³ de place` : montantExact(constructionCentimesM3 * tailleM3)],
    ['Poser le bois à la grue', `${prixUnitaire(entreeCentimesM3)} par m³`],
    ['Garder le bois', `${prixUnitaire(gardeCentimesM3An)} par m³ et par an`],
    ['Reprendre le bois', `${prixUnitaire(sortieCentimesM3)} par m³`],
  ];
}

export const phraseDeLAutorisation = ({ auDelaDeM3, mois }: Depot['autorisation'], tailleM3: number | null): string =>
  (tailleM3 !== null && tailleM3 > auDelaDeM3 ? `Cette taille demande une autorisation : le dépôt ouvrira dans ${mois} mois.` : `Jusqu’à ${m3(auDelaDeM3)}, le dépôt ouvre tout de suite. Au-delà, il faut une autorisation, et ${mois} mois d’attente.`);

export function lignesDeMonDepot({ sorte, capaciteM3, volumeM3, ouvreLe, prixPayeCentimes, kmDeMaScierie }: MonDepot): Ligne[] {
  return [
    ['Type', NOM_DE_LA_SORTE[sorte]],
    ['Ouverture', ouvreLe === null ? 'Ouvert' : `Le ${dateEnClair(ouvreLe)}, une fois autorisé`],
    ['Bois stocké', `${m3(volumeM3)} sur ${m3(capaciteM3)}`],
    ['Prix payé', montantExact(prixPayeCentimes)],
    ...(kmDeMaScierie === null ? [] : [['Distance de ma scierie', `${kmDeMaScierie.toLocaleString('fr-FR', { maximumFractionDigits: 0 })} km`] as Ligne]),
  ];
}

export const phraseDesCamions = ({ enlevements, aUneScierie }: Pick<Depot, 'enlevements' | 'aUneScierie'>): string => {
  if (enlevements.destination === 'depot') return `Les camions portent votre bois coupé au dépôt, tant qu’il a de la place.${aUneScierie ? ' Votre scierie se sert au dépôt dès que son parc a de la place.' : ''}`;
  return aUneScierie ? 'Les camions portent votre bois coupé droit à votre scierie. Elle finit aussi le bois du dépôt.' : 'Votre bois coupé attend au bord de la route : aucun camion ne le porte au dépôt.';
};

export const reglageDesCamions = (priorite: string, destination: 'scierie' | 'depot'): { type: 'regler_consigne'; consigne: Consigne } =>
  ({ type: 'regler_consigne', consigne: { code: 'C4', active: true, parametres: { priorite, destination } } });

export const DEPOT_VIDE = 'Le dépôt est vide.';
export const COMMENT_SE_VEND_LE_DEPOT = 'Vendu au prix du jour. La reprise du bois à la grue est à votre charge, le camion à celle de l’acheteur. Une scierie qui a déjà trop de bois n’en prend pas.';
export const OU_POSER_LE_DEPOT = 'Déplacez la souris : le dépôt se pose au bord d’une route, en zone agricole ou d’activité. Cliquez pour choisir.';

// L'emplacement possible le plus proche d'un point de la carte.
export function emplacementLePlusProche(emplacements: Lieu[], { x, y }: Lieu): number | null {
  let proche: number | null = null;
  let distance = Infinity;
  emplacements.forEach((lieu, rang) => {
    const d = (lieu.x - x) ** 2 + (lieu.y - y) ** 2;
    if (d < distance) [proche, distance] = [rang, d];
  });
  return proche;
}
