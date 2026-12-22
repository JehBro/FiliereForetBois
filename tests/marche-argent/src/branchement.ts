/**
 * Branchement des tests du marché, de l'argent et des règles publiques sur le code du jeu :
 * le SEUL fichier à modifier. Tant qu'un module n'est pas construit, ses tests échouent
 * avec « pas encore construit ».
 */
import type {
  ModuleActifs,
  ModuleAssurance,
  ModuleCartes,
  ModuleCertification,
  ModuleEconomie,
  ModuleEtat,
  ModuleForets,
  ModuleGestion,
  ModuleMarche,
  ModuleReglementation,
  ModuleTaxes,
  ModuleTeledetection,
} from './contrat';
import * as seances from '../../../noyau/src/marche/seances';
import * as indice from '../../../noyau/src/marche/indice';
import * as greAGre from '../../../noyau/src/marche/gre-a-gre';
import * as contrats from '../../../noyau/src/marche/contrats';
import * as reservation from '../../../noyau/src/marche/reservation';
import * as valeur from '../../../noyau/src/economie/valeur';
import * as dette from '../../../noyau/src/economie/dette';
import * as taxes from '../../../noyau/src/etat/taxes';
import * as reglementation from '../../../noyau/src/etat/reglementation';
import * as forets from '../../../noyau/src/marche/forets';
import * as assurance from '../../../noyau/src/economie/assurance';
import * as gestion from '../../../noyau/src/economie/gestion';
import * as actifs from '../../../noyau/src/economie/actifs';
import * as aides from '../../../noyau/src/etat/aides-et-cotisations';
import * as debroussaillement from '../../../noyau/src/etat/debroussaillement';
import * as protection from '../../../noyau/src/etat/forets-de-protection';
import * as vol from '../../../noyau/src/etat/vol';
import * as teledetection from '../../../noyau/src/geographie/teledetection';
import * as cartes from '../../../noyau/src/cartes/cartes';
import * as certification from '../../../noyau/src/marche/certification';

/**
 * Amende encourue pour une coupe sans autorisation, que le contrat de test ne passe pas :
 * valeurs de R09-13 (L362-1, S-0231, S-0232), en attendant le fichier de paramètres du jeu.
 */
const AMENDE_COUPE_ILLICITE: reglementation.AmendeCoupeIllicite = {
  parHaPremiersHectaresCentimes: 2_000_000,
  nombrePremiersHectares: 2,
  parHaAuDelaCentimes: 6_000_000,
};

export const Marche: ModuleMarche = {
  depouiller: seances.depouiller,
  ouvrirGreAGre: greAGre.ouvrirGreAGre,
  repondre: greAGre.repondre,
  indice: indice.indice,
  signerContrat: contrats.signerContrat,
  prixDuContrat: contrats.prixDuContrat,
  deposerPropositions: reservation.deposerPropositions,
};

export const Economie: ModuleEconomie = {
  valeurDUnActif: valeur.valeurDUnActif,
  valeurNette: valeur.valeurNette,
  emprunter: dette.emprunter,
  saisir: dette.saisir,
  relancePossible: dette.relancePossible,
  jourDePaiement: dette.jourDePaiement,
};

export const Taxes: ModuleTaxes = taxes;

export const Reglementation: ModuleReglementation = {
  verifierCoupe: (coupe, seuils) => reglementation.verifierCoupe(coupe, seuils, AMENDE_COUPE_ILLICITE),
  obligeDeReconstituer: reglementation.obligeDeReconstituer,
  controlerReconstitution: reglementation.controlerReconstitution,
};

export const Forets: ModuleForets = forets;
export const Assurance: ModuleAssurance = assurance;
export const Gestion: ModuleGestion = gestion;

// Valeurs fixées par les décisions, que le contrat de test ne passe pas, en
// attendant le fichier de paramètres du jeu.
const DUREES_D_AMORTISSEMENT: actifs.DureesDAmortissement = { camion: 5, ligne_scierie: 10, batiment: 30, desserte: 15 }; // D-0234 A1 (fourchettes S-0302), choix sans source
const PRIX_DES_CARTES: cartes.PrixDesCartes = { commune: 10_000, rare: 100_000, tres_rare: 1_000_000 }; // D-0237 K2, sans source
const AMENDE_DEBROUSSAILLEMENT_PAR_M2 = 5_000; // D-0232 I5 (S-0099), plafond légal
const PROTECTION: protection.ParametresProtection = { prelevementMaxJardinage: 0.25 }; // D-0227 F3, D-0236 P2

// Règles décidées dont la forme ou les valeurs manquent au registre : remontée R-13.
function pasEncoreConstruit(regle: string): never {
  throw new Error(`pas encore construit : ${regle} (remontée R-13)`);
}

export const Actifs: ModuleActifs = {
  departDuJoueur: actifs.departDuJoueur,
  entretienDeLaPeriode: actifs.entretienDeLaPeriode,
  ...actifs.creerAmortissement(DUREES_D_AMORTISSEMENT),
  valeurComptable: actifs.valeurComptable,
  entretienAvecLAge: () => pasEncoreConstruit('hausse de l\'entretien au-delà de la durée d\'amortissement (D-0234 A2)'),
  prixDOccasion: actifs.prixDOccasion,
  plusValue: actifs.plusValue,
};

export const Etat: ModuleEtat = {
  ...aides,
  achetable: protection.achetable,
  probabiliteDeVol: vol.probabiliteDeVol,
  reussiteDeLaRegeneration: () => pasEncoreConstruit('réussite de la régénération selon la pression de gibier (D-0090, D-0239)'),
  largeurADebroussailler: debroussaillement.largeurADebroussailler,
  largeurLeLongDesAcces: debroussaillement.largeurLeLongDesAcces,
  sanctionDebroussaillement: (surface, coutCatalogue) =>
    debroussaillement.sanctionDebroussaillement(surface, coutCatalogue, AMENDE_DEBROUSSAILLEMENT_PAR_M2),
  reglesDeProtectionDepassees: (coupe) => protection.reglesDeProtectionDepassees(coupe, PROTECTION),
  infractionEnMission: protection.infractionEnMission,
  volumeDUnVolSurPied: vol.volumeDUnVolSurPied,
  attraitPourUnReseau: () => pasEncoreConstruit('attrait d\'une parcelle pour un réseau de voleurs (D-0238 V1)'),
  depassementDeContrat: vol.depassementDeContrat,
  depassementVu: vol.depassementVu,
  chanceDeVolEnBordDeRoute: () => pasEncoreConstruit('chance de vol en bord de route (D-0238 V3)'),
  volAssurable: vol.volAssurable,
};

export const Teledetection: ModuleTeledetection = teledetection;
export const Cartes: ModuleCartes = { gainALaConnexion: cartes.gainALaConnexion, ...cartes.creerCartes(PRIX_DES_CARTES) };
export const Certification: ModuleCertification = certification;
