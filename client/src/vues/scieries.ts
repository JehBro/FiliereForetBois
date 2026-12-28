// Les scieries du bassin et celles du joueur (V4, D-0271, U-0099) : textes et nombres, sans
// dessin. Tout est calculé par le serveur.

import type { Goulot, MaScierie as MaScierieDuNoyau, ScierieDuBassin as ScierieDuNoyau } from '../../../noyau/src/partie-assemblee/vue-des-scieries';
import { dateEnClair, nomDuMois, type DateDeJeu } from './bassin';
import { nomDeLEssence, type Ligne } from './fiche-de-parcelle';
import { ecart, montantExact } from './montants';

export type ScierieDuBassin = ScierieDuNoyau<DateDeJeu>;
export type MaScierie = MaScierieDuNoyau<DateDeJeu>;

export interface Scieries {
  scieries: ScierieDuBassin[];
  // Dans l'ordre d'achat.
  miennes: MaScierie[];
  demandeEnAttente: boolean;
}

const LIGNES: Record<ScierieDuBassin['ligne'], string> = {
  petite_ruban: 'Petite scierie à ruban',
  moyenne: 'Scierie moyenne',
  grande_canter: 'Grande scierie à canters',
};

// D-0329 P5 : à l'achat d'une coupe, avec plusieurs scieries, le joueur dit pour laquelle.
export function scierieALAchat(scieriesDuJoueur: string[]): { aChoisir: string[] } | { scierie: string } | null {
  if (scieriesDuJoueur.length === 0) return null;
  return scieriesDuJoueur.length === 1 ? { scierie: scieriesDuJoueur[0] } : { aChoisir: scieriesDuJoueur };
}

export const nomDeLaLigne = (ligne: ScierieDuBassin['ligne']) => LIGNES[ligne];

export const volume = (m3: number) => `${m3.toLocaleString('fr-FR', { maximumFractionDigits: m3 < 100 ? 1 : 0 })} m³`;
const pourCent = (part: number) => `${Math.round(part * 100)} %`;

// ---------------------------------------------------------------- une scierie à vendre

export function lignesDeLOffre({ aVendre, encheres, ligne, ageDeLaLigneAnnees, capaciteM3ParJour, seuilDiametreCm }: ScierieDuBassin): Ligne[] {
  return [
    ['Taille', nomDeLaLigne(ligne)],
    ['Âge de la ligne', ageEnClair(ageDeLaLigneAnnees)],
    ['Sciage au plus', `${volume(capaciteM3ParJour)} de bois par jour`],
    ['Diamètre des bois', `${seuilDiametreCm} cm au plus`],
    ...(aVendre === null ? [] : [['Valeur comptable', montantExact(aVendre.valeurComptableCentimes)], [encheres === null ? 'Prix demandé' : 'Prix de repère', montantExact(aVendre.prixDemandeCentimes)]] as Ligne[]),
  ];
}

export const ageEnClair = (annees: number) => (annees < 1 ? 'Moins d’un an' : `${Math.floor(annees)} an${annees >= 2 ? 's' : ''}`);

// Ce qu'on lit d'abord dans la liste.
export function etatDeLaScierie({ fermee, encheres, aVendre }: ScierieDuBassin): string {
  if (fermee) return 'Fermée';
  if (encheres !== null) return 'Aux enchères';
  return aVendre === null ? '' : montantExact(aVendre.prixDemandeCentimes);
}

export function phraseDesEncheres({ motif, clotureLe, offreCentimes }: NonNullable<ScierieDuBassin['encheres']>): string {
  const cause = motif === 'saisie' ? 'La banque a saisi cette scierie.' : 'Son dirigeant s’en va sans repreneur : sans offre, elle fermera.';
  const offre = offreCentimes === null ? 'La meilleure offre l’emporte, sans prix minimum.' : `Vous avez proposé ${montantExact(offreCentimes)}. Une nouvelle offre la remplace.`;
  return `${cause} Les enchères se terminent le ${dateEnClair(clotureLe)}. ${offre}`;
}

// D-0314 P1 : le joueur est prévenu avant de signer.
export function phraseDuBesoinDeTresorerie({ achatsDeBoisMensuelsCentimes: parMois }: AVendre): string {
  const achats = parMois === 0 ? 'Cette scierie n’a pas acheté de bois depuis un an.' : `Cette scierie achète environ ${montantExact(parMois)} de bois par mois.`;
  return `${achats} Les premières ventes arrivent plusieurs mois après le premier achat : sans argent d’avance, elle s’arrête.`;
}

export const intituleDuCredit = ({ creditDeTresorerie: { montantCentimes, mois } }: AVendre) =>
  `Prendre aussi un crédit de trésorerie de ${montantExact(montantCentimes)}, à rembourser en ${mois} mois`;

type AVendre = NonNullable<ScierieDuBassin['aVendre']>;

export function phraseDeLaReponse({ negociation }: AVendre): string | null {
  if (negociation === null) return null;
  const { jour, offreCentimes, contrePropositionCentimes: contre } = negociation;
  const offre = `Votre offre de ${montantExact(offreCentimes)} le ${dateEnClair(jour)}`;
  return contre === null ? `${offre} a été refusée.` : `${offre} : le vendeur demande ${montantExact(contre)}.`;
}

export function alerteDeSaisie({ saisieVendueLe }: Pick<MaScierie, 'saisieVendueLe'>): string | null {
  return saisieVendueLe === null ? null : `La banque a saisi votre scierie et la vend aux enchères le ${dateEnClair(saisieVendueLe)}. Elle finit de scier le bois de son parc, sans en racheter.`;
}

export function phraseDuPretPourLaScierie({ pretMaximumCentimes }: AVendre): string {
  if (pretMaximumCentimes === 0) return 'La banque ne prête pas pour cet achat.';
  return `La banque prête jusqu’à ${montantExact(pretMaximumCentimes)} : la scierie achetée sert de garantie. Sans remboursement, elle peut la saisir.`;
}

export const CE_QUI_VIENT_AVEC = 'Le vendeur part avec son bois : le parc est vide le premier jour. Les contrats d’approvisionnement de la scierie, eux, passent à votre nom. Gardez de quoi acheter du bois et payer les chantiers avant vos premières ventes.';

// ---------------------------------------------------------------- la scierie du joueur

export interface Etape {
  goulot: Goulot;
  nom: string;
  valeur: string;
  precision: string;
  // Ce qui part vers l'étape suivante.
  versLaSuite: string | null;
}

export function schemaDuFlux({ flux, parc }: MaScierie): Etape[] {
  const { sciage } = flux;
  return [
    { goulot: 'achats', nom: 'Bois acheté', valeur: volume(flux.enForetM3), precision: 'encore en forêt', versLaSuite: 'abattage' },
    { goulot: 'transport', nom: 'Bord de route', valeur: volume(flux.auBordDeLaRouteM3), precision: 'à transporter', versLaSuite: `${volume(flux.recuM3)} arrivés ce jour` },
    { goulot: 'ligne', nom: 'Parc', valeur: volume(flux.auParcM3), precision: `sur ${volume(parc.capaciteM3)}, ${parc.joursDeSciage} jour${parc.joursDeSciage > 1 ? 's' : ''} de sciage`, versLaSuite: sciage === null ? 'rien encore' : `${volume(sciage.scieM3)} le ${dateEnClair(sciage.jour)}` },
    { goulot: 'ligne', nom: 'Ligne de sciage', valeur: sciage === null ? 'À l’arrêt' : volume(sciage.scieM3), precision: sciage === null ? 'elle n’a pas encore scié pour vous' : `sur ${volume(sciage.prevuM3)} prévus`, versLaSuite: null },
  ];
}

// Où va le bois scié le dernier jour.
export function sortiesDeLaLigne({ flux: { sciage } }: MaScierie): { nom: string; valeur: string }[] {
  return [
    { nom: 'Sciages vendus', valeur: volume(sciage?.sciagesM3 ?? 0) },
    { nom: 'Connexes vendus', valeur: volume(sciage?.connexesM3 ?? 0) },
  ];
}

const GOULOTS: Record<Goulot, string> = {
  achats: 'Ce qui limite votre scierie : les achats de bois. Le parc manque de bois, et rien n’attend au bord des routes ni en forêt.',
  coupe: 'Ce qui limite votre scierie : les chantiers. Du bois est acheté, mais il est encore en forêt.',
  transport: 'Ce qui limite votre scierie : le transport. Du bois attend au bord des routes et le parc manque.',
  ligne: 'Ce qui limite votre scierie : la ligne. Le parc a de quoi la faire tourner à plein.',
};

export const phraseDuGoulot = ({ flux: { goulot } }: MaScierie) => GOULOTS[goulot];

export function reglagesDeLaLigne({ ligne, ageDeLaLigneAnnees, reglages: r, prixDAchatCentimes, valeurComptableCentimes, acheteeLe }: MaScierie): Ligne[] {
  return [
    ['Taille', nomDeLaLigne(ligne)],
    ['Âge de la ligne', ageEnClair(ageDeLaLigneAnnees)],
    ['Sciage au plus', `${volume(r.capaciteM3ParJour)} de bois par jour`],
    ['Diamètre des bois', `${r.seuilDiametreCm} cm au plus`],
    ['Jours travaillés', `${r.joursTravaillesParAn} par an`],
    ['Coût du sciage', `${montantExact(r.coutTransformationM3Centimes)} par m³ transformé, énergie comprise, salaires à part`],
    ['Salaires', `${montantExact(r.salairesMensuelsCentimes)} par mois, même sans bois à scier`],
    ['Entretien', `${montantExact(r.entretienMensuelCentimes)} par mois`],
    ['Achetée', `${montantExact(prixDAchatCentimes)} le ${dateEnClair(acheteeLe)}`],
    ['Valeur comptable', montantExact(valeurComptableCentimes)],
  ];
}

export const rendementsEnClair = ({ reglages }: MaScierie): Ligne[] => reglages.rendements.map(({ essence, part }) => [nomDeLEssence(essence), pourCent(part)]);

export const boisAuParc = ({ parc }: MaScierie): string[][] =>
  parc.bois.map((b) => [nomDeLEssence(b.essence), volume(b.volumeM3), `${b.plusVieuxJours} jours`, b.declasseM3 === 0 ? 'aucun' : volume(b.declasseM3)]);

// Un bois déclassé se vend moins cher une fois scié.
export function alerteDuParc({ parc }: MaScierie): string | null {
  const declasse = parc.bois.reduce((s, b) => s + b.declasseM3, 0);
  return declasse === 0 ? null : `${volume(declasse)} ont perdu en qualité en attendant : leurs sciages se vendent moins cher.`;
}

export const remplissageDuParc = ({ flux, parc }: MaScierie) => Math.min(1, flux.auParcM3 / parc.capaciteM3);

export type BilanDuMois = MaScierie['mois'][number];

export function moisDeProduction({ mois, scieM3, sciagesM3, coutM3Centimes: cout, prixDeVenteM3Centimes: prix }: BilanDuMois): string[] {
  const debut = [`${nomDuMois(mois)}, année ${mois.annee}`, volume(scieM3), volume(sciagesM3)];
  if (cout === null || prix === null) return [...debut, '', '', ''];
  return [...debut, montantExact(cout.total), montantExact(prix), ecart(prix - cout.total)];
}

// Le mois le plus récent qui a vu scier du bois.
export const dernierMoisDeSciage = ({ mois }: MaScierie): BilanDuMois | null => mois.find((m) => m.coutM3Centimes !== null) ?? null;

export function detailDuCout({ coutM3Centimes: cout, prixDeVenteM3Centimes: prix }: BilanDuMois): Ligne[] {
  if (cout === null || prix === null) return [];
  return [
    ['Bois, rendu à la scierie', montantExact(cout.bois)],
    ['Sciage', montantExact(cout.transformation)],
    ['Salaires', montantExact(cout.salaires)],
    ['Entretien', montantExact(cout.entretien)],
    ['Connexes vendus', ecart(-cout.connexes)],
    ['Coût de revient', montantExact(cout.total)],
    ['Prix de vente moyen', montantExact(prix)],
  ];
}

export function lignesDesAchats({ achats }: MaScierie): string[][] {
  return (achats.lignes ?? []).map((l) => [nomDeLEssence(l.essence), `${l.classe} cm`, `${l.volumeM3ParSemaine} m³`, montantExact(l.prixMaximalCentimesM3), volume(Math.max(0, l.resteM3))]);
}

export function phraseDesAchats({ achats }: MaScierie): string {
  return achats.lignes === null
    ? 'Votre scierie achète seule : elle vise de quoi tourner et ne paie que ce que ses sciages rapportent. Pour choisir les bois et les prix, réglez la consigne « Achats de ma scierie ».'
    : 'Votre scierie n’achète que les bois ci-dessous, sans dépasser vos prix. Dans un lot mélangé, le reste est payé au prix du bois d’industrie.';
}

// D-0321 P2.
export function phraseDuBoisDuDehors({ achats: { lignes, horsDuBassin: { acheteM3, maximumM3 } } }: MaScierie): string {
  const bilan = `Depuis le 1er janvier : ${volume(acheteM3)}, sur ${volume(maximumM3)} au plus dans l’année.`;
  return lignes === null
    ? `Quand le bassin ne lui fournit pas assez de bois, elle en fait venir de l’extérieur, transport compris dans le prix. ${bilan}`
    : `Avec votre consigne, elle n’achète que dans le bassin. ${bilan}`;
}

export const CE_QUE_LA_SCIERIE_GARDE = 'Avant d’acheter, elle garde en caisse de quoi payer les prochains mois de prêt, de salaires et d’entretien. Si votre caisse est trop basse, elle n’achète pas.';

// Ses scieries ont la même caisse : ce qu'il doit est compté pour toutes.
export function phraseDuBoisAPayer({ achats: { boisAPayerCentimes: du } }: MaScierie): string {
  return du === 0 ? 'Vous ne devez rien à vos vendeurs de bois.' : `Vous devez encore ${montantExact(du)} à vos vendeurs de bois. Ces paiements partent à leur date.`;
}
