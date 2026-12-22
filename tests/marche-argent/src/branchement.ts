/**
 * Branchement des tests du marché, de l'argent et des règles publiques sur le code du jeu :
 * le SEUL fichier à modifier. Tant qu'un module n'est pas construit, ses tests échouent
 * avec « pas encore construit ».
 */
import type { ModuleEconomie, ModuleMarche, ModuleReglementation, ModuleTaxes } from './contrat';
import * as seances from '../../../noyau/src/marche/seances';
import * as greAGre from '../../../noyau/src/marche/gre-a-gre';
import * as contrats from '../../../noyau/src/marche/contrats';
import * as reservation from '../../../noyau/src/marche/reservation';
import * as valeur from '../../../noyau/src/economie/valeur';
import * as dette from '../../../noyau/src/economie/dette';
import * as taxes from '../../../noyau/src/etat/taxes';
import * as reglementation from '../../../noyau/src/etat/reglementation';

/** Fonction pas encore construite, en attente d'une remontée. */
function enAttente(nom: string, remontee: string): () => never {
  return () => {
    throw new Error(`${nom} : pas encore construit (remontée ${remontee})`);
  };
}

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
  indice: enAttente('marche.indice', 'R-9'),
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
