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

/** Position dans l'année de jeu commune à un instant réel (millisecondes UTC). */
export function positionCommuneParis(instantUtcMs: number, parametres: Parametres): PositionCalendrier {
  if (!Number.isSafeInteger(instantUtcMs)) {
    throw new RangeError(`instant réel refusé : ${instantUtcMs}`);
  }
  // D-0131 tranche : l'heure d'été n'est pas suivie. Un fichier qui
  // demanderait de la suivre contredirait la décision : on le refuse.
  if (lireBooleen(parametres, 'suivre_heure_ete')) {
    throw new Error('paramètre « suivre_heure_ete » : le jeu ne suit pas l\'heure d\'été (D-0131)');
  }
  const anneesParJourReel = lireNombre(parametres, 'annees_de_jeu_par_jour_reel');
  if (anneesParJourReel <= 0) {
    throw new RangeError(`paramètre « annees_de_jeu_par_jour_reel » doit être positif : ${anneesParJourReel}`);
  }
  const heureDebutAnneeParis = lireNombre(parametres, 'heure_paris_debut_annee');

  const dureeAnneeMs = MILLISECONDES_PAR_JOUR_REEL / anneesParJourReel;
  const debutAnneeUtcMs = (heureDebutAnneeParis - DECALAGE_PARIS_EN_HEURES) * MILLISECONDES_PAR_HEURE;
  const ecouleDansLAnneeMs = moduloPositif(instantUtcMs - debutAnneeUtcMs, dureeAnneeMs);
  const jourDansLAnnee = Math.floor((ecouleDansLAnneeMs * joursParAnnee()) / dureeAnneeMs);
  return positionDansLAnnee(jourDansLAnnee);
}
