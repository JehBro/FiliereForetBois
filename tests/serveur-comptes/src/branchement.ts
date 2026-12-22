/**
 * Branchement des tests du serveur, des comptes et du mode test sur le code du jeu :
 * le SEUL fichier à modifier. Remplacer chaque module « non construit » par l'import réel.
 * Tant qu'il ne l'est pas, ses tests échouent avec « pas encore construit ».
 */
import type {
  Ancrage,
  ModuleComptes,
  ModuleHorloge,
  ModuleInstantane,
  ModuleJournalTechnique,
  ModuleModeTest,
  ModulePartie,
  ModuleRetours,
  ModuleTelemetrie,
} from './contrat';
import * as comptes from '../../../serveur/src/comptes/comptes';
import * as partie from '../../../serveur/src/partie/serveur-de-partie';
import * as modeTest from '../../../serveur/src/parametres/mode-test';
import * as retours from '../../../serveur/src/retours/retours';
import * as instantane from '../../../serveur/src/retours/instantane';
import * as journalTechnique from '../../../serveur/src/journal/journal-technique';
import * as telemetrie from '../../../serveur/src/telemetrie/telemetrie';
import * as horloge from '../../../noyau/src/horloge/horloge';
import { joursParAnnee } from '../../../noyau/src/temps/calendrier';

export const Comptes: ModuleComptes = comptes;
export const Partie: ModulePartie = partie;
export const ModeTest: ModuleModeTest = modeTest;
export const Retours: ModuleRetours = retours;
export const Instantanes: ModuleInstantane = instantane;
export const JournalTechnique: ModuleJournalTechnique = journalTechnique;
export const Telemetrie: ModuleTelemetrie = telemetrie;

// L'horloge du noyau compte la vitesse en années de jeu par jour réel (paramètre
// annees_de_jeu_par_jour_reel) ; le contrat de test, en jours de jeu par jour réel.
const versNoyau = (a: Ancrage) => ({
  instantDeReferenceMs: a.instantReel,
  jourDeReference: a.dateJeu,
  vitesseCourante: a.vitesse / joursParAnnee(),
});

export const Horloge: ModuleHorloge = {
  dateDeJeu: (ancrage, maintenant) => horloge.jourExact(versNoyau(ancrage), maintenant),
  changerDeVitesse(ancrage, nouvelleVitesse, maintenant, bornes) {
    horloge.verifierVitesse('vitesse', nouvelleVitesse, bornes.vitesseMinAbsence, bornes.vitesseMax);
    const nouvel = horloge.changerDeVitesse(versNoyau(ancrage), maintenant, nouvelleVitesse / joursParAnnee());
    return { dateJeu: nouvel.jourDeReference, instantReel: nouvel.instantDeReferenceMs, vitesse: nouvelleVitesse };
  },
};
