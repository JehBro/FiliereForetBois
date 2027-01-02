// Le calendrier de coupes (U-0150) : textes et lecture de ce que le joueur saisit, sans dessin. Le serveur fait les
// comptes et vérifie la demande.

import type { CommandeDeForet } from '../../../noyau/src/partie-assemblee/commandes-de-foret';
import type { CoupeDuCalendrier } from '../../../noyau/src/partie-assemblee/propositions-de-coupes';
import type { VueDuCalendrier } from '../../../noyau/src/partie-assemblee/vue-du-calendrier-de-coupes';
import type { DateDeJeu } from './bassin';
import { m3 } from './depot';
import { nomDeLaParcelle, nomDeLaScierie } from './evenements';
import { enPourCent, lireMontant, nomDeLaCoupe, nomDeLEclaircie, volumeEstime } from './fiche-de-parcelle';
import { montantExact } from './montants';
import { nomCourtDuMois, type Previsions } from './previsions';

export type Calendrier = VueDuCalendrier<DateDeJeu>;
export type CoupeAuCalendrier = CoupeDuCalendrier<DateDeJeu>;
export type ForetDuCalendrier = Calendrier['forets'][number];
export type SorteDuCalendrier = 'entretien' | 'finale';

export const COMMENT_MARCHE_LE_CALENDRIER = 'Le premier du mois choisi, le jeu met votre coupe en vente, comme si vous le demandiez ce jour-là. D’ici là, vous pouvez la déplacer ou la retirer. Rien ne se coupe sans votre accord.';
export const AUTOMATIQUE = 'Inscrire seul les coupes de mon plan de gestion';
export const COMMENT_MARCHE_L_AUTOMATIQUE = 'Le jeu inscrit à votre calendrier les coupes de votre plan agréé, et elles seules : chacune se vend l’année prévue, au mois où il se vendra le moins de bois dans le bassin, même pendant votre absence. Une coupe que vous retirez ne revient pas. Une forêt sans expertise attend que vous fixiez son prix.';
export const AUTOMATIQUE_SANS_PLAN = 'Le jeu peut inscrire seul les coupes d’un plan de gestion agréé. Vous n’en avez pas en vigueur.';
export const COMMENT_LIRE_LES_MOIS = 'Chantiers en file : le bois que les entreprises du bassin ont déjà à couper, au rythme d’aujourd’hui. Ventes du bassin : le bois que les autres propriétaires vendront sans doute. Plus il y en a, plus les acheteurs ont le choix.';
export const CALENDRIER_VIDE = 'Aucune coupe à votre calendrier.';
export const RIEN_A_PROPOSER = 'Le jeu n’a aucune coupe à vous proposer pour les mois qui viennent.';
export const COMMENT_SONT_CHOISIES = 'Ces coupes viennent de votre plan de gestion ou, si vous n’en avez pas, de celui qu’un professionnel vous proposerait. Le mois est celui où il se vendra le moins de bois dans le bassin. Changez ce que vous voulez, puis validez.';
export const AUCUNE_FORET_A_COUPER = 'Vous n’avez aucune forêt où prévoir une coupe.';
export const PRIX_MINIMUM_ILLISIBLE = 'Écrivez un prix minimum en euros, par exemple 25 000.';
export const SANS_EXPERTISE = 'Sans expertise, vous ne connaissez pas votre bois : fixez vous-même le prix minimum.';

const vide = (volume: number, ecrire: (v: number) => string): string => (Math.round(volume) === 0 ? '' : ecrire(volume));

export function lignesDesMois({ calendrier, ventes }: Previsions): string[][] {
  return ventes.mois.map((mois, rang) => {
    const { enFileM3, aLivrerM3, aRecevoirM3 } = calendrier.parMois[rang];
    const aVendre = ventes.bois.filter((b) => b.mois === rang).reduce((s, b) => s + b.aScierM3 + b.industrieM3, 0);
    const miennes = calendrier.coupes.filter(({ mois: { le } }) => le.annee === mois.annee && le.mois === mois.mois).map((c) => nomDeLaParcelle(c.unite));
    return [nomCourtDuMois(mois), miennes.join(', '), vide(enFileM3, m3), vide(aLivrerM3, m3), vide(aRecevoirM3, m3), vide(aVendre, volumeEstime)];
  });
}

export function phraseDeLaFile({ attenteMois }: Calendrier): string {
  const mois = Math.round(attenteMois);
  return mois === 0 ? 'Les entreprises du bassin ont de la place : une coupe vendue aujourd’hui commencerait presque tout de suite.' : `Une coupe vendue aujourd’hui attendrait environ ${mois} mois son tour chez les entreprises du bassin.`;
}

export const nomDeLaDemarche = ({ auPlan }: Pick<CoupeAuCalendrier, 'auPlan'>): string => (auPlan ? 'Au plan de gestion' : 'Hors plan : autorisation demandée le mois venu, s’il en faut une');

function nomDeLaVente(vente: CoupeAuCalendrier['vente']): string {
  if ('scierie' in vente) return `Pour la ${nomDeLaScierie(vente.scierie).toLowerCase()}`;
  return `${vente.enSeance ? 'En séance' : 'De gré à gré'}, ${montantExact(vente.prixMinimumCentimes!)} au minimum`;
}

export const volumeDeLaCoupe = ({ volumeM3 }: Pick<CoupeAuCalendrier, 'volumeM3'>): string => (volumeM3 === null ? 'Inconnu sans expertise' : m3(volumeM3));

export const nomDeLaCoupePrevue = ({ sorte, eclaircie }: Pick<CoupeAuCalendrier, 'sorte' | 'eclaircie'>): string =>
  (eclaircie === null ? nomDeLaCoupe(sorte) : `Éclaircie ${nomDeLEclaircie(eclaircie.mode).toLowerCase()}, ${enPourCent(eclaircie.taux)}`);

export const ligneDuCalendrier = (c: CoupeAuCalendrier): string[] => [nomDeLaParcelle(c.unite), nomDeLaCoupePrevue(c), nomCourtDuMois(c.mois.le), nomDeLaVente(c.vente), nomDeLaDemarche(c), volumeDeLaCoupe(c)];

// Les façons de vendre : 'seance', 'gre', ou le rang de sa scierie.
// Du bois d'industrie ne passe pas en séance.
export function choixDeVente(scieries: number[], aMoi: boolean, seanceOuverte: boolean): [valeur: string, nom: string][] {
  return [...(seanceOuverte ? [['seance', 'En séance, aux enchères'] as [string, string]] : []), ['gre', 'De gré à gré'], ...(aMoi ? scieries.map((rang): [string, string] => [String(rang), `Pour la ${nomDeLaScierie(rang).toLowerCase()}`]) : [])];
}

export const venteChoisie = (vente: CoupeAuCalendrier['vente']): string => ('scierie' in vente ? String(vente.scierie) : vente.enSeance ? 'seance' : 'gre');
export const aUnPrixMinimum = (vente: string): boolean => vente === 'seance' || vente === 'gre';

// null : le prix minimum est illisible.
export function demandeDeCoupe(unite: number, coupe: SorteDuCalendrier, mois: number, vente: string, prix: string, choix: { eclaircie?: NonNullable<CoupeAuCalendrier['eclaircie']> } = {}): Extract<CommandeDeForet, { type: 'programmer_une_coupe' }> | null {
  if (!aUnPrixMinimum(vente)) return { type: 'programmer_une_coupe', unite, mois, demande: { type: 'livrer_une_coupe', unite, coupe, scierie: Number(vente), ...choix } };
  const prixMinimum = lireMontant(prix);
  return prixMinimum === null ? null : { type: 'programmer_une_coupe', unite, mois, demande: { type: 'vendre_une_coupe', unite, coupe, enSeance: vente === 'seance', prixMinimum, ...choix } };
}
