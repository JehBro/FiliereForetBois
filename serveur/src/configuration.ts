// Ce que le serveur lit dans son environnement : le fichier de paramètres du jeu
// (D-0139) et quelques réglages de déploiement.

import { completerFichier, parametresEffectifs, type FichierParametres } from '../../noyau/src/parametres/fichier';
import { lireNombre } from '../../noyau/src/parametres/lecture';
import type { Parametres } from '../../noyau/src/parametres/lecture';
import type { ParametresComptes } from './comptes/comptes';
import type { ParametresRetours } from './retours/retours';
import type { Comptes } from './objets/comptes-objet';
import type { Partie } from './objets/partie-objet';

export interface Env {
  COMPTES: DurableObjectNamespace<Comptes>;
  PARTIES: DurableObjectNamespace<Partie>;
  // Fichiers déposés avec le site ; le dossier bassins/ n'est jamais servi au navigateur.
  FICHIERS: Fetcher;
  // Fichier de paramètres du jeu, au format du noyau, en JSON (parametres/ du dépôt).
  PARAMETRES_DU_JEU: string;
  // Secret : les valeurs tirées de témoignages, gardées hors du dépôt public (même format, même version).
  PARAMETRES_PRIVES?: string;
  VERSION_DES_CONDITIONS: string;
  VERSION_DES_REGLES: string;
  // Adresses des comptes à nommer administrateurs à leur connexion, séparées par des virgules.
  ADMINISTRATEURS: string;
  ADRESSE_DU_SITE: string;
  BREVO_CLE_API: string;
  EXPEDITEUR_ADRESSE: string;
}

const MS_PAR_MINUTE = 60_000; // constante : unité de temps
export const MS_PAR_JOUR = 86_400_000; // constante : unité de temps
const OCTETS_PAR_KO = 1_000; // constante : taille_max_capture_ko est donnée en Ko (D-0209 R2)

export function fichierDuJeu(env: Env): FichierParametres {
  const publique = JSON.parse(env.PARAMETRES_DU_JEU) as FichierParametres;
  const privee = env.PARAMETRES_PRIVES ? (JSON.parse(env.PARAMETRES_PRIVES) as FichierParametres) : null;
  return completerFichier(publique, privee);
}

// D-0312 : ce que montre la boutique. Un prix ou une adresse que personne n'a fixés valent null.
export function reglagesDeLaBoutique(env: Env): { offre: string; prixEuros: Record<string, number | null>; lienSoutien: string | null } {
  const { valeurs } = parametresDuJeu(env);
  return { offre: valeurs.offre_boutique as string, prixEuros: valeurs.prix_boutique as Record<string, number | null>, lienSoutien: (valeurs.lien_soutien ?? null) as string | null };
}

export function parametresDuJeu(env: Env): Parametres {
  return parametresEffectifs(fichierDuJeu(env), 'publique', []);
}

// Durée en millisecondes de « N mois avant maintenant », au calendrier : les durées
// de conservation sont données en mois (D-0249), et un mois n'a pas de longueur fixe.
export function msDepuisMoisAvant(maintenant: number, mois: number): number {
  const d = new Date(maintenant);
  const avant = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - mois, d.getUTCDate(), d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds(), d.getUTCMilliseconds());
  return maintenant - avant;
}

// Unités du fichier : le nom porte l'unité quand elle n'est pas le jour (D-0249).
// Réglages des comptes : D-0250 (remontée R-14).
export function parametresComptes(env: Env): ParametresComptes {
  const p = parametresDuJeu(env);
  return {
    dureeValiditeLienMs: lireNombre(p, 'duree_validite_lien_min') * MS_PAR_MINUTE,
    dureeSessionMs: lireNombre(p, 'duree_session') * MS_PAR_JOUR,
    limiteLiensParHeure: lireNombre(p, 'limite_liens_par_heure'),
    dureeBlocageMs: lireNombre(p, 'duree_blocage') * MS_PAR_MINUTE,
    delaiEffacementMs: lireNombre(p, 'delai_effacement') * MS_PAR_JOUR,
    versionConditions: env.VERSION_DES_CONDITIONS,
  };
}

export function parametresRetours(env: Env, maintenant: number): ParametresRetours {
  const p = parametresDuJeu(env);
  return {
    tailleMaxCaptureOctets: lireNombre(p, 'taille_max_capture_ko') * OCTETS_PAR_KO,
    retoursMaxParJour: lireNombre(p, 'retours_max_par_jour'),
    dureeConservationRetoursMs: msDepuisMoisAvant(maintenant, lireNombre(p, 'duree_conservation_retours_mois')),
  };
}

export function dureeConservationJournalMs(env: Env, maintenant: number): number {
  return msDepuisMoisAvant(maintenant, lireNombre(parametresDuJeu(env), 'duree_conservation_journal_mois'));
}

export function estAdministrateurDesigne(env: Env, email: string | null): boolean {
  if (email === null) return false;
  return env.ADMINISTRATEURS.split(',').map((a) => a.trim().toLowerCase()).filter((a) => a !== '').includes(email);
}
