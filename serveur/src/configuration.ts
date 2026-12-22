// Ce que le serveur lit dans son environnement : le fichier de paramètres du jeu
// (D-0139) et quelques réglages de déploiement.

import { parametresEffectifs, type FichierParametres } from '../../noyau/src/parametres/fichier';
import { lireNombre } from '../../noyau/src/parametres/lecture';
import type { Parametres } from '../../noyau/src/parametres/lecture';
import type { ParametresComptes } from './comptes/comptes';
import type { ParametresRetours } from './retours/retours';
import type { Comptes } from './objets/comptes-objet';
import type { Partie } from './objets/partie-objet';

export interface Env {
  COMPTES: DurableObjectNamespace<Comptes>;
  PARTIES: DurableObjectNamespace<Partie>;
  // Fichier de paramètres du jeu, au format du noyau, en JSON.
  PARAMETRES_DU_JEU: string;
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
const OCTETS_PAR_KO = 1_000; // constante : taille_max_capture est donnée en Ko (D-0209 R2)

export function parametresDuJeu(env: Env): Parametres {
  return parametresEffectifs(JSON.parse(env.PARAMETRES_DU_JEU) as FichierParametres, 'publique', []);
}

// Unités du fichier : minutes pour les liens, jours pour les durées longues.
export function parametresComptes(env: Env): ParametresComptes {
  const p = parametresDuJeu(env);
  return {
    dureeValiditeLienMs: lireNombre(p, 'duree_validite_lien') * MS_PAR_MINUTE,
    dureeSessionMs: lireNombre(p, 'duree_session') * MS_PAR_JOUR,
    limiteLiensParHeure: lireNombre(p, 'limite_liens_par_heure'),
    delaiEffacementMs: lireNombre(p, 'delai_effacement') * MS_PAR_JOUR,
    versionConditions: env.VERSION_DES_CONDITIONS,
  };
}

export function parametresRetours(env: Env): ParametresRetours {
  const p = parametresDuJeu(env);
  return {
    tailleMaxCaptureOctets: lireNombre(p, 'taille_max_capture') * OCTETS_PAR_KO,
    retoursMaxParJour: lireNombre(p, 'retours_max_par_jour'),
    dureeConservationRetoursMs: lireNombre(p, 'duree_conservation_retours') * MS_PAR_JOUR,
  };
}

export function dureeConservationJournalMs(env: Env): number {
  return lireNombre(parametresDuJeu(env), 'duree_conservation_journal') * MS_PAR_JOUR;
}

export function estAdministrateurDesigne(env: Env, email: string | null): boolean {
  if (email === null) return false;
  return env.ADMINISTRATEURS.split(',').map((a) => a.trim().toLowerCase()).filter((a) => a !== '').includes(email);
}
