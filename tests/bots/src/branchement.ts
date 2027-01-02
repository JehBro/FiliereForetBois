/**
 * Branchement des tests des bots sur le code du jeu : le SEUL fichier à modifier.
 * Remplacer chaque module « non construit » par l'import réel.
 * Tant qu'il ne l'est pas, ses tests échouent avec « pas encore construit ».
 */
import type {
  ModuleBancB4,
  ModuleBancB6,
  ModuleBoisBrule,
  ModuleChantiersETF,
  ModuleClients,
  ModuleComptesDuBot,
  ModuleDebouchesExterieurs,
  ModuleDecider,
  ModuleCoupes,
  ModuleDepartDuBassin,
  ModuleDeparts,
  ModuleGreAGreBot,
  ModuleJoueursScriptes,
  ModuleLimites,
  ModuleMarcheDesForetsBot,
  ModuleMoule,
  ModulePlateforme,
  ModuleProduction,
  ModuleReinvestissement,
  ModuleRejouerLePasse,
  ModuleScenarios,
  ModuleSeanceBot,
  ModuleVieDesScieriesBots,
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
import * as bancB6 from '../../../noyau/src/bancs/banc-b6';
import * as joueursScriptes from '../../../noyau/src/bancs/joueurs-scriptes';
import * as bancB4 from '../../../noyau/src/bancs/banc-b4';
import * as scenarios from '../../../noyau/src/scenarios/scenarios';
import { lireNombre } from '../../../noyau/src/parametres';
import { PARAMETRES_DU_JEU } from '../../commun/parametres-du-jeu';
import * as boisBrule from '../../../noyau/src/supply/bois-brule';
import * as departs from '../../../noyau/src/bots/departs';
import { impotSocietes } from '../../../noyau/src/etat/taxes';
import * as marcheDesForets from '../../../noyau/src/bots/marche-des-forets';
import * as reinvestissement from '../../../noyau/src/bots/reinvestissement';
import * as plateforme from '../../../noyau/src/bots/plateforme';
import { capaciteDeSciageMaxDuBassin, creerDepartDuBassin, grandeLigneDansLeBassin, nombreDeScieriesDuBassin } from '../../../noyau/src/bots/depart-du-bassin';
import { depuisM3 } from '../../../noyau/src/foret/grandeurs';
import { auPrixDeLIndustrieM3 } from '../../../noyau/src/partie-assemblee/achats-du-scieur';
import { aScierM3 } from '../../../noyau/src/partie-assemblee/coupes';
import type { Monde } from '../../../noyau/src/partie-assemblee/monde';
import { creerDebouchesExterieurs } from '../../../noyau/src/bots/debouches-exterieurs';
import * as vieDesScieries from '../../../noyau/src/bots/vie-des-scieries';
import * as chantiersETF from '../../../noyau/src/bots/chantiers-etf';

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
export const BancB6: ModuleBancB6 = bancB6;
export const Decider: ModuleDecider = decider;
export const Scenarios: ModuleScenarios = {
  ...scenarios,
  sc2: (consommationAnnuelleM3) => scenarios.sc2(consommationAnnuelleM3, scenarios.saisonDesScolytes(PARAMETRES_DU_JEU)),
  sc3: (surfaceJoueurHa) => scenarios.sc3(surfaceJoueurHa, lireNombre(PARAMETRES_DU_JEU, 'part_detruite_sans_preparation')),
};
export const BoisBrule: ModuleBoisBrule = boisBrule;
export const Departs: ModuleDeparts = { ...departs, impotDuNegociant: impotSocietes };
export const MarcheDesForetsBot: ModuleMarcheDesForetsBot = marcheDesForets;
export const Reinvestissement: ModuleReinvestissement = { ...reinvestissement, investit: reinvestissement.achatRentable };
export const Plateforme: ModulePlateforme = plateforme;
export const ChantiersETF: ModuleChantiersETF = { ...chantiersETF, ...chantiersETF.creerCable(PARAMETRES_DU_JEU) };
export const DebouchesExterieurs: ModuleDebouchesExterieurs = {
  ...creerDebouchesExterieurs(PARAMETRES_DU_JEU),
  volumeQuiCompteDansLaPlaceM3: (parts) => aScierM3(parts.map(({ volumeM3, sciee }) => ({ essence: 'epicea', usage: sciee ? 'sciage' : 'revente', volume: depuisM3(volumeM3) }))),
  // Le dehors n'y entre pas.
  valeurDuNonScieQuandLeJoueurFixeSesPrix: (prixIndustrieM3) =>
    auPrixDeLIndustrieM3({ composants: [{ essence: 'epicea', usage: 'sciage', volume: depuisM3(1) }], exploitationM3: 0 }, { essences: { epicea: { prixIndustrieM3 } } } as unknown as Monde),
};
export const DepartDuBassin: ModuleDepartDuBassin = { ...creerDepartDuBassin(PARAMETRES_DU_JEU), capaciteDeSciageMaxDuBassin, grandeLigneDansLeBassin, nombreDeScieriesDuBassin };
export const VieDesScieriesBots: ModuleVieDesScieriesBots = vieDesScieries;
