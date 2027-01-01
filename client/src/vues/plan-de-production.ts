// Le plan de production d'une scierie (U-0141) : textes et nombres, sans dessin. Le serveur dit le bois, la
// capacité et la proposition ; ici, on lit ce que le joueur saisit.

import type { LigneDuPlan, NiveauDuPlan, SorteDeGrumes } from '../../../noyau/src/partie-assemblee/plan-de-production';
import type { SemaineAPlanifier } from '../../../noyau/src/partie-assemblee/vue-du-plan-de-production';
import { dateEnClair, type DateDeJeu } from './bassin';
import { nomDeLEssence } from './fiche-de-parcelle';
import { NOMS_DES_FAMILLES } from './marche';
import { volume, type MaScierie } from './scieries';

export type Plan = MaScierie['plan'];
export type Semaine = SemaineAPlanifier<DateDeJeu>;

export const NIVEAUX: { niveau: NiveauDuPlan; nom: string; aide: string }[] = [
  { niveau: 'automatique', nom: 'Automatique', aide: 'La ligne scie tout votre bois, du plus ancien au plus récent.' },
  { niveau: 'assiste', nom: 'Assisté', aide: 'Le jeu propose chaque semaine ; vous validez ou vous corrigez.' },
  { niveau: 'manuel', nom: 'À la main', aide: 'Vous remplissez chaque semaine vous-même.' },
];

export const SANS_PLAN = 'Une semaine que vous n’avez pas fixée se scie en automatique, comme pendant votre absence.';
export const CE_QUE_DEVIENT_LE_PLAN = 'La ligne scie un peu plus ou un peu moins que prévu. Une sorte de bois qui manque au parc n’est pas remplacée par une autre ; si elle arrive avant la fin de la semaine, la ligne rattrape son retard.';
export const AUCUNE_COMMANDE = 'Aucune commande acceptée n’attend de sciages.';
export const AUCUN_BOIS = 'Aucun bois au parc ni en route.';
export const AUCUNE_SEMAINE_FIXEE = 'Aucune de vos dernières semaines n’était fixée par vous.';
export const SAISIE_ILLISIBLE = 'Écrivez des mètres cubes entiers, sans dépasser ce que la ligne peut scier.';

const cle = ({ essence, classe, famille }: SorteDeGrumes) => `${essence}|${classe}|${famille}`;
const nomDuProduit = ({ essence, famille }: Pick<SorteDeGrumes, 'essence' | 'famille'>) => `${nomDeLEssence(essence)}, ${NOMS_DES_FAMILLES[famille].toLowerCase()}`;
const diametre = ({ classe }: SorteDeGrumes) => (classe === null ? 'inconnu' : `${classe} cm`);

export interface LigneASaisir {
  sorte: SorteDeGrumes;
  // Produit, diamètre, au parc, en route.
  texte: string[];
  // Ce qui est déjà inscrit dans le champ.
  saisie: string;
}

// Le bois disponible, puis ce que le joueur avait fixé et qui n'est plus là.
export function lignesASaisir({ niveau, bois }: Plan, { lignes, proposition }: Semaine): LigneASaisir[] {
  const inscrites = lignes ?? (niveau === 'assiste' ? proposition : []);
  const voulu = new Map(inscrites.map((l) => [cle(l), Math.floor(l.volumeM3)]));
  const connues = new Set(bois.map(cle));
  const absentes = inscrites.filter((l) => !connues.has(cle(l))).map((l) => ({ ...l, auParcM3: 0, enRouteM3: 0 }));
  return [...bois, ...absentes].map(({ essence, classe, famille, auParcM3, enRouteM3 }) => {
    const sorte = { essence, classe, famille };
    return { sorte, texte: [nomDuProduit(sorte), diametre(sorte), volume(auParcM3), volume(enRouteM3)], saisie: String(voulu.get(cle(sorte)) || '') };
  });
}

// null : un champ est illisible. Un champ vide ou à zéro ne se scie pas.
export function lireLesLignes(saisies: { sorte: SorteDeGrumes; saisie: string }[]): LigneDuPlan[] | null {
  const lues = saisies.map(({ sorte, saisie }) => {
    const texte = saisie.replace(/[\s\u00a0\u202f]/g, '');
    return { ...sorte, volumeM3: /^\d*$/.test(texte) ? Number(texte) : NaN };
  });
  return lues.some((l) => Number.isNaN(l.volumeM3)) ? null : lues.filter((l) => l.volumeM3 > 0);
}

export const totalSaisi = (lignes: LigneDuPlan[]): number => lignes.reduce((s, l) => s + l.volumeM3, 0);
export const tientDansLaSemaine = (lignes: LigneDuPlan[], { capaciteM3 }: Semaine): boolean => totalSaisi(lignes) <= Math.ceil(capaciteM3);

export const phraseDuTotal = (lignes: LigneDuPlan[], semaine: Semaine): string =>
  `${volume(totalSaisi(lignes))} à scier, sur ${volume(Math.ceil(semaine.capaciteM3))} que la ligne peut scier cette semaine-là${tientDansLaSemaine(lignes, semaine) ? '.' : ' : c’est trop.'}`;

export const intituleDeLaSemaine = ({ du, lignes }: Semaine): string => `Semaine du ${dateEnClair(du)}${lignes === null ? '' : ' (fixée)'}`;

export const lignesDesCommandes = ({ commandes }: Plan): string[][] => commandes.map((c) => [nomDuProduit(c), volume(c.boisM3), dateEnClair(c.echeanceLe)]);

export const lignesRealisees = ({ lignes }: Plan['realise'][number]): string[][] => lignes.map((l) => [nomDuProduit(l), diametre(l), volume(l.volumeM3), volume(l.scieM3)]);
