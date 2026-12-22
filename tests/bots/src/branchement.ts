/**
 * Branchement des tests des bots sur le code du jeu : le SEUL fichier à modifier.
 * Remplacer chaque module « non construit » par l'import réel.
 * Tant qu'il ne l'est pas, ses tests échouent avec « pas encore construit ».
 */
import type {
  ModuleBancB4,
  ModuleBoisBrule,
  ModuleClients,
  ModuleComptesDuBot,
  ModuleDecider,
  ModuleCoupes,
  ModuleGreAGreBot,
  ModuleJoueursScriptes,
  ModuleLimites,
  ModuleMoule,
  ModuleProduction,
  ModuleRejouerLePasse,
  ModuleScenarios,
  ModuleSeanceBot,
} from './contrat';
import * as moule from '../../../noyau/src/bots/moule';
import * as limites from '../../../noyau/src/bots/limites';
import * as seance from '../../../noyau/src/bots/seance';
import * as clients from '../../../noyau/src/bots/clients';
import * as greAGre from '../../../noyau/src/bots/gre-a-gre';
import * as coupes from '../../../noyau/src/bots/coupes';
import * as production from '../../../noyau/src/bots/production';
import * as comptes from '../../../noyau/src/bots/comptes';
import * as decider from '../../../noyau/src/bots/decider';
import * as rejouerLePasse from '../../../noyau/src/bancs/rejouer-le-passe';
import * as joueursScriptes from '../../../noyau/src/bancs/joueurs-scriptes';
import * as bancB4 from '../../../noyau/src/bancs/banc-b4';
import * as scenarios from '../../../noyau/src/scenarios/scenarios';
import * as boisBrule from '../../../noyau/src/supply/bois-brule';

export const Moule: ModuleMoule = moule;
export const Limites: ModuleLimites = limites;
export const SeanceBot: ModuleSeanceBot = seance;
export const Clients: ModuleClients = clients;
export const GreAGreBot: ModuleGreAGreBot = greAGre;
export const Coupes: ModuleCoupes = coupes;
export const Production: ModuleProduction = production;
export const ComptesDuBot: ModuleComptesDuBot = comptes;
export const RejouerLePasse: ModuleRejouerLePasse = rejouerLePasse;
export const JoueursScriptes: ModuleJoueursScriptes = joueursScriptes;
export const BancB4: ModuleBancB4 = bancB4;
export const Decider: ModuleDecider = decider;
export const Scenarios: ModuleScenarios = scenarios;
export const BoisBrule: ModuleBoisBrule = boisBrule;
