// Calendrier commun à toutes les parties, calé sur l'heure de Paris.
//
// D-0112 : à la vitesse par défaut, une année de jeu dure un jour réel
// (paramètre annees_de_jeu_par_jour_reel).
// D-0125 : jour et mois sont communs à tous les joueurs ; l'année de jeu
// commence chaque jour réel à heure_paris_debut_annee.
// D-0131 : Paris est pris en UTC+1 toute l'année, sans heure d'été.
//
// Le noyau ne lit jamais l'heure : l'instant réel lui est fourni par le serveur.

import { lireBooleen, lireNombre, type Parametres } from '../parametres/lecture';
import { joursParAnnee, moduloPositif, positionDansLAnnee, type PositionCalendrier } from './calendrier';

const DECALAGE_PARIS_EN_HEURES = 1; // constante : UTC+1 fixe toute l'année, D-0131
const MILLISECONDES_PAR_HEURE = 3_600_000; // constante : unité de temps
const MILLISECONDES_PAR_JOUR_REEL = 86_400_000; // constante : unité de temps

// Jour de l'année de jeu commune à un instant réel (millisecondes UTC), avec
// sa fraction : 0 au début de l'année, juste moins de 365 à sa fin. L'horloge
// d'une partie en a besoin pour démarrer sans arrondi à la date commune.
export function jourCommunFractionnaire(instantUtcMs: number, parametres: Parametres): number {
  if (!Number.isSafeInteger(instantUtcMs)) {
    throw new RangeError(`instant réel refusé : ${instantUtcMs}`);
  }
  // D-0131 tranche : l'heure d'été n'est pas suivie. Un fichier qui
  // demanderait de la suivre contredirait la décision : on le refuse.
  if (lireBooleen(parametres, 'suivre_heure_ete')) {
    throw new Error('paramètre « suivre_heure_ete » : le jeu ne suit pas l\'heure d\'été (D-0131)');
  }
  const dureeAnneeMs = dureeReelleDUneAnneeMs(lireNombre(parametres, 'annees_de_jeu_par_jour_reel'));
  const heureDebutAnneeParis = lireNombre(parametres, 'heure_paris_debut_annee');
  const debutAnneeUtcMs = (heureDebutAnneeParis - DECALAGE_PARIS_EN_HEURES) * MILLISECONDES_PAR_HEURE;
  const ecouleDansLAnneeMs = moduloPositif(instantUtcMs - debutAnneeUtcMs, dureeAnneeMs);
  return (ecouleDansLAnneeMs * joursParAnnee()) / dureeAnneeMs;
}

/** Position dans l'année de jeu commune à un instant réel (millisecondes UTC). */
export function positionCommuneParis(instantUtcMs: number, parametres: Parametres): PositionCalendrier {
  return positionDansLAnnee(Math.floor(jourCommunFractionnaire(instantUtcMs, parametres)));
}

// Durée réelle d'une année de jeu, à une vitesse donnée en années de jeu par jour réel.
export function dureeReelleDUneAnneeMs(anneesParJourReel: number): number {
  if (!(anneesParJourReel > 0)) {
    throw new RangeError(`vitesse refusée : ${anneesParJourReel} (une vitesse positive est attendue)`);
  }
  return MILLISECONDES_PAR_JOUR_REEL / anneesParJourReel;
}

// Jours de jeu écoulés pendant une durée réelle, à une vitesse donnée (0 = pause).
export function joursDeJeuPendant(dureeReelleMs: number, anneesParJourReel: number): number {
  return (dureeReelleMs * anneesParJourReel * joursParAnnee()) / MILLISECONDES_PAR_JOUR_REEL;
}
