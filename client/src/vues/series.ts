// Les séries de forêts du joueur (U-0167, D-0384 P2) : textes et nombres, sans dessin.

import type { SorteDeCoupe } from '../../../noyau/src/partie-assemblee/coupes-du-joueur';
import { nombreHa } from './bassin';
import { nomDeLaParcelle } from './evenements';
import { choixDeGarantie, nomDeLEssence, nomDeLaCoupe, type VueDeParcelle } from './fiche-de-parcelle';
import { montantExact } from './montants';

type SerieDeLaParcelle = NonNullable<VueDeParcelle['serie']>;
export type SerieDuJoueur = NonNullable<SerieDeLaParcelle['actuelle']>;

export const A_QUOI_SERT_UNE_SERIE = 'Une série réunit des forêts que vous gérez de la même façon, même éloignées. Un seul ordre suffit alors pour vendre leurs coupes, les assurer ou les débroussailler. Chaque forêt garde son âge et son bois.';
export const COMMENT_SE_VEND_UNE_SERIE = 'Chaque coupe est vendue à part, avec un prix minimum tiré de son expertise. Une forêt sans expertise, déjà en vente ou en chantier reste de côté. Si une autorisation est nécessaire, elle est demandée, et la vente attend la réponse. Une coupe qui ne donne que du bois d’industrie se vend toujours de gré à gré.';
export const SERIE_A_COMPLETER = 'Cochez au moins une autre forêt.';

const nombreDeForets = (n: number) => `${n} forêt${n > 1 ? 's' : ''}`;

export const nomDeLaForetLibre = ({ unite, surfaceHa, essencePrincipale }: SerieDeLaParcelle['libres'][number]): string => `${nomDeLaParcelle(unite)}, ${nomDeLEssence(essencePrincipale).toLowerCase()}, ${nombreHa(surfaceHa)}`;
export const compositionDeLaSerie = ({ unites }: SerieDuJoueur): string => `${nombreDeForets(unites.length)} : ${unites.map(nomDeLaParcelle).join(', ')}.`;
export const choixDeCoupe = ({ sorte, forets, prixMinimumCentimes }: { sorte: SorteDeCoupe; forets: number; prixMinimumCentimes: number }): string =>
  `${nomDeLaCoupe(sorte)} : ${nombreDeForets(forets)}, ${montantExact(prixMinimumCentimes)} au minimum`;
export const choixDeGarantieDeSerie = ({ forets, ...garantie }: SerieDuJoueur['garanties'][number]): string => `${choixDeGarantie(garantie)}, pour ${nombreDeForets(forets)}`;
export const boutonDuDebroussaillement = ({ forets, premierPassageCentimes }: NonNullable<SerieDuJoueur['debroussaillement']>): string => `Débroussailler ${nombreDeForets(forets)} pour ${montantExact(premierPassageCentimes)}`;
