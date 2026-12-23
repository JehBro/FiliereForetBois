/**
 * Branchement des tests de l'interface sur le code du client : le SEUL fichier à modifier.
 */
import type { ModuleInterface } from './contrat';
import * as avertissements from '../../../client/src/vues/avertissements';
import * as carte from '../../../client/src/vues/carte';
import * as charte from '../../../client/src/vues/charte';
import * as objectifs from '../../../client/src/vues/objectifs';
import * as parcelle from '../../../client/src/vues/parcelle';
import * as pilotage from '../../../client/src/vues/pilotage';
import * as visite from '../../../client/src/vues/visite';

// Adaptation de forme : le contrat nomme les classes A à D, le jeu les nomme Q1, Q2, Q3
// et rebut (D-0247).
const CLASSE_DU_JEU: Record<string, charte.ClasseDeQualite> = { A: 'Q1', B: 'Q2', C: 'Q3', D: 'rebut' };

export const Interface: ModuleInterface = {
  ...avertissements,
  ...carte,
  ...charte,
  ...objectifs,
  ...parcelle,
  ...pilotage,
  ...visite,
  indicationDeClasseDeQualite: (classe) => charte.indicationDeClasseDeQualite(CLASSE_DU_JEU[classe]),
  indicationDAlerte: (niveau) => charte.indicationDAlerte(niveau as charte.NiveauDAlerte),
};
