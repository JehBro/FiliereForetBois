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
import * as reception from '../../../noyau/src/scierie/reception';
import * as stocks from '../../../noyau/src/supply/stocks';
import * as transport from '../../../noyau/src/supply/transport';
import * as consignes from '../../../noyau/src/supply/consignes';

function nonConstruit<T extends object>(nomDuModule: string): T {
  return new Proxy({} as T, {
    get(_cible, fonction) {
      return () => {
        throw new Error(`${nomDuModule}.${String(fonction)} : pas encore construit`);
      };
    },
  });
}

/** Fonction pas encore construite, en attente d'une remontée. */
function enAttente(nom: string, remontee: string): () => never {
  return () => {
    throw new Error(`${nom} : pas encore construit (remontée ${remontee})`);
  };
}

export const Grandeurs: ModuleGrandeurs = grandeurs;
export const Conversions: ModuleConversions = conversions;
export const Billonnage: ModuleBillonnage = billonnage;
export const Scierie: ModuleScierie = reception;
export const Operations: ModuleOperations = operations;
export const Exploitation: ModuleExploitation = exploitation;
export const Hiver: ModuleHiver = {
  periodeDeRalentissement: enAttente('hiver.periodeDeRalentissement', 'R-7'),
  facteurCapacite: hiver.facteurCapacite,
};
export const Estimation = nonConstruit<ModuleEstimation>('estimation (remontée R-7)');
export const Stocks: ModuleStocks = {
  deplacer: stocks.deplacer,
  degraderUnJour: enAttente('stocks.degraderUnJour', 'R-8'),
};
export const Transport: ModuleTransport = transport;
export const Consignes: ModuleConsignes = consignes;
