/**
 * Branchement des tests de la récolte et de la supply sur le code du jeu : le SEUL
 * fichier à modifier. Remplacer chaque module « non construit » par l'import réel.
 * Tant qu'il ne l'est pas, ses tests échouent avec « pas encore construit ».
 */
import type {
  ModuleBillonnage,
  ModuleConsignes,
  ModuleConversions,
  ModuleEstimation,
  ModuleExploitation,
  ModuleGrandeurs,
  ModuleHiver,
  ModuleOperations,
  ModuleScierie,
  ModuleStocks,
  ModuleTransport,
} from './contrat';
import * as grandeurs from '../../../noyau/src/foret/grandeurs';
import * as conversions from '../../../noyau/src/recolte/conversions';
import * as billonnage from '../../../noyau/src/recolte/billonnage';
import * as operations from '../../../noyau/src/recolte/operations';
import * as exploitation from '../../../noyau/src/recolte/exploitation';
import * as hiver from '../../../noyau/src/recolte/hiver';
import * as estimation from '../../../noyau/src/recolte/estimation';
import * as reception from '../../../noyau/src/scierie/reception';
import * as stocks from '../../../noyau/src/supply/stocks';
import * as transport from '../../../noyau/src/supply/transport';
import * as consignes from '../../../noyau/src/supply/consignes';

export const Grandeurs: ModuleGrandeurs = grandeurs;
export const Conversions: ModuleConversions = conversions;
export const Billonnage: ModuleBillonnage = billonnage;
export const Scierie: ModuleScierie = reception;
export const Operations: ModuleOperations = operations;
export const Exploitation: ModuleExploitation = exploitation;
export const Hiver: ModuleHiver = hiver;
export const Estimation: ModuleEstimation = estimation;

/**
 * Deux valeurs que le contrat de test ne passe pas :
 * - plancher_coloration, décidé à Q3 par D-0206 J2 ;
 * - l'écart-type du facteur en cloche de la vitesse (D-0206 L2), sans valeur dans le
 *   registre (remontée R-10) : VALEUR DE TEST, qui ne sert qu'à rendre les vitesses différentes.
 */
const COMPLEMENTS_DE_DEGRADATION = { plancherColoration: 'Q3' as const, ecartTypeVitesse: 0.1 };

export const Stocks: ModuleStocks = {
  deplacer: stocks.deplacer,
  installerArrosage: stocks.installerArrosage,
  arreterArrosage: stocks.arreterArrosage,
  degraderUnJour: (etat, jour, mois, parametres, tirage) =>
    stocks.degraderUnJour(etat, jour, mois, { ...parametres, ...COMPLEMENTS_DE_DEGRADATION }, tirage),
};
export const Transport: ModuleTransport = transport;
export const Consignes: ModuleConsignes = consignes;
