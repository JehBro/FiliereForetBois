// Ordres que les modules de la partie se passent (seul le propriétaire d'un état l'écrit),
// et lectures communes. Chaque fonction cache le nom du module et la forme de l'ordre.

import type { Centimes } from '../argent/argent';
import { echeancesReservees, tresorerieDisponible } from '../economie/tresorerie';
import type { OrdreDePrelever } from '../foret/module-croissance';
import type { Monde } from './monde';
import type { MouvementsDuJoueur } from './mouvements-du-joueur';
import type { Nouvelle } from './proprietes';
import { NOMBRE_DE_MOTS_32 } from '../hasard/mots32';
import { creerHasard, deriverGraine, tirerEntier } from '../hasard/hasard';
import { caractereALaCreation } from '../bots/moule';
import { depuisM3, versM3 } from '../foret/grandeurs';
import { lireNombre, lireTable, valeurDeLaTable, type Parametres } from '../parametres';
import { creerEstimation, volumeAnnonce } from '../recolte/estimation';
import type { ContexteDePas } from '../ordonnanceur/ordonnanceur';

// Compte de l'extérieur du bassin : État, marché national, fournisseurs.
export const EXTERIEUR = 'exterieur';

// Pourquoi le joueur paie ou encaisse (V8, D-0270 point 2).
export type Poste = 'vente_de_bois' | 'commission_de_gestion' | 'remuneration_du_gestionnaire' | 'contributions' | 'replantation' | 'aide_a_la_replantation' | 'achat_de_foret' | 'frais_d_achat' | 'expertise' | 'impots'
  | 'achat_de_scierie' | 'achat_de_ligne' | 'vente_de_scierie' | 'aide_au_depart' | 'achat_de_bois' | 'travaux_en_foret' | 'transport' | 'sciage' | 'sechage' | 'salaires' | 'entretien'
  | 'achat_de_machines' | 'vente_de_machines' | 'vente_de_camion' | 'licenciements' | 'aide_aux_machines' | 'achat_de_camion' | 'achat_de_terrain' | 'vente_de_terrain' | 'achat_de_depot' | 'vente_de_depot' | 'aide_au_stockage' | 'renforcement_de_desserte' | 'entretien_de_la_desserte' | 'depot' | 'vente_de_voyages' | 'frais_des_camions'
  | 'vente_de_sciages' | 'vente_de_connexes' | 'vente_de_bois_d_industrie' | 'relance'
  | 'vente_de_bois_abattu' | 'cvo_de_la_scierie' | 'impot_sur_les_societes' | 'degagement' | 'amende' | 'prime_d_assurance' | 'debroussaillement' | 'certification' | 'plan_de_gestion' | 'chaine_de_controle' | 'indemnite_d_assurance' | 'penalite_de_retard' | 'penalite_de_contrat' | 'penalite_de_commande' | 'achat_de_sciages' | 'achat_de_carte' | 'collection_complete'
  | 'vente_de_foret' | 'frais_de_vente' | 'pret_recu' | 'echeance_de_pret' | 'remboursement_de_pret';

export interface Motif {
  poste: Poste;
  unite?: number;
}

export interface Virement {
  de: string;
  vers: string;
  montant: Centimes;
  // Obligatoire dès que le joueur paie ou encaisse ; inutile entre bots.
  motif?: Motif;
}

export interface Echeance extends Virement {
  jour: number;
}

export interface EtatDeLEconomie {
  // Trésoreries dans l'ordre de monde.comptes : un tableau se recopie bien plus vite
  // qu'un objet de plusieurs milliers de noms, et chaque paiement le recopie.
  soldes: Centimes[];
  // Entrées moins sorties depuis le début de la partie.
  fluxExterieurs: Centimes;
  mouvements: MouvementsDuJoueur;
}

export interface EtatDesContrats {
  echeances: Echeance[];
}

export function payer(contexte: ContexteDePas, virement: Virement): void {
  if (virement.montant !== 0) contexte.ordonner('economie', { type: 'virer', ...virement });
}

export function payerPlusTard(contexte: ContexteDePas, delaiJours: number, virement: Virement): void {
  if (virement.montant !== 0) contexte.ordonner('contrats', { type: 'programmer', jour: contexte.jourDeJeu + delaiJours, ...virement });
}

export function prelever(contexte: ContexteDePas, coupe: Omit<OrdreDePrelever, 'type'>): void {
  contexte.ordonner('croissance', { type: 'prelever', ...coupe });
}

// Une nouvelle pour le joueur, datée du jour.
export function annoncer(contexte: ContexteDePas, nouvelle: Omit<Nouvelle, 'jour'>): void {
  contexte.ordonner('forets', { type: 'annoncer', nouvelle: { ...nouvelle, jour: contexte.jourDeJeu } });
}

export function rangDuCompte(monde: Monde, acteur: string): number {
  const rang = monde.rangsDesComptes.get(acteur);
  if (rang === undefined) throw new RangeError(`acteur sans compte : ${acteur}`);
  return rang;
}

export function tresorerie(contexte: Pick<ContexteDePas, 'lire'>, monde: Monde, acteur: string): Centimes {
  return contexte.lire<EtatDeLEconomie>('economie').soldes[rangDuCompte(monde, acteur)];
}

const MOIS_PAR_AN = 12; // constante : calendrier
const JOURS_PAR_AN = 365; // constante : année de jeu, D-0183

// D-0293 P1 : ce qu'une scierie peut engager, sciages déjà facturés compris et paiements
// des prochains mois réservés.
export function tresorerieLibre(contexte: Pick<ContexteDePas, 'lire' | 'jourDeJeu'>, monde: Monde, scierie: string, horizonMois: number): Centimes {
  const { echeances } = contexte.lire<EtatDesContrats>('contrats');
  const enMois = (jour: number) => Math.floor(((jour - contexte.jourDeJeu) * MOIS_PAR_AN) / JOURS_PAR_AN);
  const dues = echeances.filter((e) => e.de === scierie).map((e) => ({ dueDansMois: enMois(e.jour), montant: e.montant }));
  // Les sciages partent sur le marché national ; les connexes, chez un acheteur du bassin.
  const sciagesFactures = echeances.reduce((total, e) => (e.vers === scierie && e.de === EXTERIEUR ? total + e.montant : total), 0);
  return tresorerieDisponible(tresorerie(contexte, monde, scierie), sciagesFactures, echeancesReservees(dues, horizonMois));
}

// Hasard séquentiel de la partie, dans [0, 1[.
export function tirage(contexte: ContexteDePas): { uniforme(): number } {
  return { uniforme: () => contexte.tirerEntier(0, NOMBRE_DE_MOTS_32 - 1) / NOMBRE_DE_MOTS_32 };
}

// Hasard lié à un objet et au jour : le même quel que soit l'ordre des calculs.
export function uniformePour(contexte: ContexteDePas, objet: string): number {
  return contexte.tirerEntierPourObjet(objet, 0, NOMBRE_DE_MOTS_32 - 1) / NOMBRE_DE_MOTS_32;
}

// Le même acteur négocie toujours avec le même caractère (D-0208 N3).
export const caractere = (acteur: string, graine: number, p: Parametres): number =>
  caractereALaCreation(lireNombre(p, 'caractere_min'), lireNombre(p, 'caractere_max'), { uniforme: () => tirageDUnActeur(`caractere:${acteur}`, graine) });

// Ce qu'un acteur est depuis le début de la partie, dans [0, 1[ : le même à chaque appel.
export const tirageDUnActeur = (nom: string, graine: number): number =>
  tirerEntier(creerHasard(deriverGraine(graine, nom, 0)), 0, NOMBRE_DE_MOTS_32 - 1).valeur / NOMBRE_DE_MOTS_32;

// Rapport entre le bois qu'un acteur croit voir et le bois vrai (D-0205, D-0304 P4).
export function erreurDEstimation(p: Parametres, avecExpertise: boolean, contexte: ContexteDePas): number {
  const deBase = valeurDeLaTable(lireTable(p, 'erreur_estimation'), 'defaut', 'erreur_estimation');
  return versM3(volumeAnnonce(depuisM3(1), creerEstimation(p).ecartTypeDEstimation(deBase, avecExpertise), tirage(contexte)));
}
