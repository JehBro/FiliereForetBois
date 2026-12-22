// Feedback localisé (D-0209, D-0210, I-0071).
//
// Un bouton « Feedback » dans chaque vue, ouvert par l'administrateur à des joueurs
// ou à des groupes, vue par vue ; personne n'y a accès par défaut (R5 remplacée).
// Le feedback garde où était le joueur et un instantané de la partie (R1, D-0210),
// il est lié au pseudonyme, jamais à l'e-mail (R8), et s'efface une fois traité
// après duree_conservation_retours (R9).

import type { IdCompte, Role } from '../comptes/comptes';
import type { Instantane, ReferenceEtat } from './instantane';

export type CategorieRetour = 'bug' | 'incomprehension' | 'realisme_metier' | 'idee';

export interface Localisation {
  vue: string;
  objetSelectionne: string | null;
  dateDeJeu: number;
  versionRegles: string;
  zoom: number;
  positionCarte: { x: number; y: number };
}

export interface Image {
  source: 'capture_fenetre' | 'televersement';
  octets: number;
  donnees: string;
}

export interface Depot {
  compte: IdCompte;
  pseudonyme: string;
  groupes: string[];
  localisation: Localisation;
  categorie: CategorieRetour;
  texte: string;
  image: Image | null;
  instantane: Instantane<unknown>;
}

export interface ParametresRetours {
  tailleMaxCaptureOctets: number; // taille_max_capture (R2)
  retoursMaxParJour: number; // retours_max_par_jour, par compte (R5)
  dureeConservationRetoursMs: number; // duree_conservation_retours (R9)
}

export type Cible = { compte: IdCompte } | { groupe: string };

export interface RetourExporte {
  id: string;
  pseudonyme: string;
  categorie: CategorieRetour;
  texte: string;
  localisation: Localisation;
  extrait: unknown;
  avecImage: boolean;
}

interface Retour {
  id: string;
  compte: IdCompte;
  pseudonyme: string;
  localisation: Localisation;
  categorie: CategorieRetour;
  texte: string;
  image: Image | null;
  instantane: Instantane<unknown>;
  deposeLe: number;
  traiteLe: number | null;
}

interface Autorisation {
  cible: Cible;
  vues: string[];
}

// Un type plutôt qu'une interface : il se range sous un objet JSON quelconque.
export type EtatRetours = {
  autorisations: Autorisation[];
  retours: Retour[];
  prochainNumero: number;
};

const MS_PAR_JOUR = 86_400_000; // constante : retours_max_par_jour se compte sur 24 heures glissantes

export function etatVide(): EtatRetours {
  return { autorisations: [], retours: [], prochainNumero: 1 };
}

export function autoriser(etat: EtatRetours, role: Role, cible: Cible, vues: string[]): EtatRetours {
  verifierAdministrateur(role);
  return { ...etat, autorisations: [...etat.autorisations, { cible, vues: [...vues] }] };
}

export function peutFaireUnFeedback(etat: EtatRetours, compte: IdCompte, groupes: string[], vue: string): boolean {
  return etat.autorisations.some((a) => vise(a.cible, compte, groupes) && a.vues.includes(vue));
}

export function deposer(etat: EtatRetours, depot: Depot, maintenant: number, p: ParametresRetours): { etat: EtatRetours; id: string } {
  if (!peutFaireUnFeedback(etat, depot.compte, depot.groupes, depot.localisation.vue)) {
    throw new Error('feedback refusé : ce joueur n\'y a pas accès dans cette vue (D-0209 R5)');
  }
  if (depot.texte.trim() === '') throw new Error('feedback refusé : le texte est vide');
  if (depot.image !== null && depot.image.octets > p.tailleMaxCaptureOctets) {
    throw new Error(`feedback refusé : image de ${depot.image.octets} octets, au-delà de taille_max_capture (D-0209 R2)`);
  }
  const duJour = etat.retours.filter((r) => r.compte === depot.compte && maintenant - r.deposeLe < MS_PAR_JOUR);
  if (duJour.length >= p.retoursMaxParJour) throw new Error('feedback refusé : retours_max_par_jour atteint');

  const id = `retour-${etat.prochainNumero}`;
  const retour: Retour = {
    id,
    compte: depot.compte,
    pseudonyme: depot.pseudonyme,
    localisation: depot.localisation,
    categorie: depot.categorie,
    texte: depot.texte,
    image: depot.image,
    instantane: depot.instantane,
    deposeLe: maintenant,
    traiteLe: null,
  };
  return { etat: { ...etat, retours: [...etat.retours, retour], prochainNumero: etat.prochainNumero + 1 }, id };
}

// D-0209 R3, D-0210 S3 : le fichier à déposer dans le projet de spécification ;
// l'extrait lisible y figure, l'image seulement signalée.
export function exporter(etat: EtatRetours, role: Role): RetourExporte[] {
  verifierAdministrateur(role);
  return etat.retours.map((r) => ({
    id: r.id,
    pseudonyme: r.pseudonyme,
    categorie: r.categorie,
    texte: r.texte,
    localisation: r.localisation,
    extrait: r.instantane.extrait,
    avecImage: r.image !== null,
  }));
}

export function marquerTraite(etat: EtatRetours, id: string, maintenant: number): EtatRetours {
  if (!etat.retours.some((r) => r.id === id)) throw new Error(`feedback inconnu : ${id}`);
  return { ...etat, retours: etat.retours.map((r) => (r.id === id ? { ...r, traiteLe: maintenant } : r)) };
}

export function purger(etat: EtatRetours, maintenant: number, p: ParametresRetours): EtatRetours {
  const aGarder = (r: Retour) => r.traiteLe === null || maintenant - r.traiteLe < p.dureeConservationRetoursMs;
  return { ...etat, retours: etat.retours.filter(aGarder) };
}

export function supprimerCeuxDuCompte(etat: EtatRetours, compte: IdCompte): EtatRetours {
  return { ...etat, retours: etat.retours.filter((r) => r.compte !== compte) };
}

export function idsDuCompte(etat: EtatRetours, compte: IdCompte): string[] {
  return etat.retours.filter((r) => r.compte === compte).map((r) => r.id);
}

// D-0210 S1 : la photo et le bout de journal d'un feedback non traité ne se purgent pas.
export function referencesNonTraitees(etat: EtatRetours): ReferenceEtat[] {
  return etat.retours.filter((r) => r.traiteLe === null).map((r) => ({ ...r.instantane.reference }));
}

// Taille réelle d'une image envoyée en base64 : le serveur la mesure, il ne la croit pas sur parole.
export function octetsDuBase64(donnees: string): number {
  const sansRemplissage = donnees.replace(/=+$/, '');
  const caracteresParBloc = 4; // constante : 4 caractères base64 portent 3 octets
  const octetsParBloc = 3; // constante : idem
  return Math.floor((sansRemplissage.length * octetsParBloc) / caracteresParBloc);
}

function vise(cible: Cible, compte: IdCompte, groupes: string[]): boolean {
  return 'compte' in cible ? cible.compte === compte : groupes.includes(cible.groupe);
}

function verifierAdministrateur(role: Role): void {
  if (role !== 'administrateur') throw new Error('réservé aux administrateurs (D-0209)');
}
