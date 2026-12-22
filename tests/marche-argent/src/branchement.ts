/**
 * Branchement des tests du marché, de l'argent et des règles publiques sur le code du jeu :
 * le SEUL fichier à modifier. Tant qu'un module n'est pas construit, ses tests échouent
 * avec « pas encore construit ».
 */
import type {
  ModuleAssurance,
  ModuleEconomie,
  ModuleForets,
  ModuleGestion,
  ModuleMarche,
  ModuleReglementation,
  ModuleTaxes,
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
