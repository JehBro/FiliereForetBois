/**
 * Branchement des tests des bots sur le code du jeu : le SEUL fichier à modifier.
 * Remplacer chaque module « non construit » par l'import réel.
 * Tant qu'il ne l'est pas, ses tests échouent avec « pas encore construit ».
 */
import type {
  ModuleClients,
  ModuleComptesDuBot,
  ModuleCoupes,
  ModuleGreAGreBot,
  ModuleLimites,
  ModuleMoule,
  ModuleProduction,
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

// La loi du tirage du caractère dans sa plage attend la remontée R-11.
export const Moule: ModuleMoule = {
  ...moule,
  caractereALaCreation() {
    throw new Error('bots.moule.caractereALaCreation : pas encore construit (remontée R-11)');
  },
};
export const Limites: ModuleLimites = limites;
export const SeanceBot: ModuleSeanceBot = seance;
export const Clients: ModuleClients = clients;
export const GreAGreBot: ModuleGreAGreBot = greAGre;
export const Coupes: ModuleCoupes = coupes;
export const Production: ModuleProduction = production;
export const ComptesDuBot: ModuleComptesDuBot = comptes;
