// Ordonnanceur : fait avancer une partie jour par jour, dans un ordre fixe.
//
// D-0038, U-0054 : la forêt se calcule au mois, la supply au jour.
// D-0215 J1 : ordre fixe d'une journée : 1. pas annuels, mensuels, puis
// hebdomadaires ; 2. aléas ; 3. commandes du joueur datées de ce jour (dans
// l'ordre de leur identifiant) ; 4 à 12. modules journaliers, dans l'ordre de
// leur étape, quel que soit l'ordre de branchement. U-0054 : une coupe décidée
// en cours de mois prélève sur l'état du dernier pas mensuel.
// D-0215 J3 : le pas hebdomadaire n'est pas global ; il tombe le jour
// `jour_plan_hebdo` de chaque acteur. Un module « semaine » est donc appelé
// chaque jour et n'agit que pour les acteurs dont c'est le jour.
// D-0119 : le rattrapage peut s'arrêter entre deux jours et reprendre, avec
// exactement le même résultat qu'un calcul continu.
// D-0136 : tout le hasard vient du générateur à graine de la partie.

import { creerHasard, deriverGraine, tirerEntier, type EtatHasard } from '../hasard/hasard';
import type { Evenement, EvenementSansDate } from '../journal/journal';
import type { Parametres } from '../parametres/lecture';
import { estPremierJourDeLAnnee, estPremierJourDuMois } from '../temps/calendrier';

export { empreinte } from './empreinte';

export type Rythme = 'annee' | 'mois' | 'semaine' | 'alea' | 'jour';

// Étapes 4 à 12 d'une journée (D-0215 J1).
export type EtapeDuJour =
  | 'bots'
  | 'reglementation'
  | 'marche'
  | 'contrats'
  | 'exploitation'
  | 'transport_et_stocks'
  | 'scierie'
  | 'economie'
  | 'journal';

export const ORDRE_DES_ETAPES: EtapeDuJour[] = [
  'bots',
  'reglementation',
  'marche',
  'contrats',
  'exploitation',
  'transport_et_stocks',
  'scierie',
  'economie',
  'journal',
];

export interface CommandeDatee {
  // Identifiant croissant attribué à l'enregistrement de la commande.
  id: number;
  jourDeJeu: number;
  type: string;
  // Nom du module qui applique la commande.
  module?: unknown;
  [champ: string]: unknown;
}

// L'état complet d'une partie : données simples, sérialisables en JSON.
export interface EtatPartie {
  jourCourant: number;
  graine: number;
  hasard: EtatHasard;
  modules: Record<string, unknown>;
  [champ: string]: unknown;
}

// Ce qu'un module reçoit pour agir pendant un pas.
export interface ContexteDePas {
  jourDeJeu: number;
  // Graine de la partie, pour les tirages liés à autre chose qu'un jour (effet année).
  graine: number;
  parametres: Parametres;
  // Tirage dans le flux séquentiel de la partie (ordre fixe de l'ordonnanceur).
  tirerEntier(min: number, max: number): number;
  // Tirage lié à un objet et à la date du pas : il ne dépend pas de ce que les
  // autres modules ont tiré avant (ARCHITECTURE §3, règle 3).
  tirerEntierPourObjet(identiteObjet: string, min: number, max: number): number;
  emettre(evenement: EvenementSansDate): void;
  // État d'un autre module, en lecture seule (ARCHITECTURE §3, règle 1).
  lire<T>(module: string): T;
  // Demande au module propriétaire de modifier son état ; l'effet est immédiat.
  ordonner(module: string, ordre: Ordre): void;
}

// Ce qu'un module demande à un autre : seul le propriétaire d'une entité la modifie.
export interface Ordre {
  type: string;
  [champ: string]: unknown;
}

export interface ModuleDuNoyau {
  nom: string;
  rythme: string;
  // Pour un module journalier : son étape dans la journée (D-0215 J1).
  etape?: string;
  agir(etatDuModule: unknown, contexte: ContexteDePas): unknown;
  appliquerCommande?(etatDuModule: unknown, commande: CommandeDatee, contexte: ContexteDePas): unknown;
  executerOrdre?(etatDuModule: unknown, ordre: Ordre, contexte: ContexteDePas): unknown;
  // Jour où la partie commence : un plan ou un stock de départ se date par rapport à lui.
  // La graine sert aux tirages du départ, avant que le hasard de la partie avance.
  etatInitial(jourDeDepart: number, graine: number): unknown;
}

export interface ResultatAvancer {
  etat: EtatPartie;
  evenements: Evenement[];
}

export interface ResultatTranche extends ResultatAvancer {
  termine: boolean;
}

const RYTHMES_CONNUS: readonly string[] = ['annee', 'mois', 'semaine', 'alea', 'jour'];

function verifierModules(modules: ModuleDuNoyau[]): void {
  const noms = new Set<string>();
  for (const module of modules) {
    if (!RYTHMES_CONNUS.includes(module.rythme)) {
      throw new Error(`module « ${module.nom} » : rythme « ${module.rythme} » inconnu`);
    }
    if (module.etape !== undefined && (module.rythme !== 'jour' || !(ORDRE_DES_ETAPES as string[]).includes(module.etape))) {
      throw new Error(`module « ${module.nom} » : étape « ${module.etape} » refusée (seul un module journalier a une étape connue)`);
    }
    if (noms.has(module.nom)) throw new Error(`module « ${module.nom} » présent deux fois`);
    noms.add(module.nom);
  }
}

export function etatInitial(modules: ModuleDuNoyau[], graine: number, jourDeDepart: number): EtatPartie {
  verifierModules(modules);
  if (!Number.isSafeInteger(jourDeDepart) || jourDeDepart < 0) {
    throw new RangeError(`jour de départ refusé : ${jourDeDepart}`);
  }
  const etatsDesModules: Record<string, unknown> = {};
  for (const module of modules) etatsDesModules[module.nom] = module.etatInitial(jourDeDepart, graine);
  return { jourCourant: jourDeDepart, graine, hasard: creerHasard(graine), modules: etatsDesModules };
}

// État d'une partie pendant le calcul d'un jour. Il n'existe que le temps
// d'avancer : l'état reçu par avancer n'est jamais modifié.
interface CalculEnCours {
  graine: number;
  hasard: EtatHasard;
  modules: Record<string, unknown>;
  evenements: Evenement[];
  // Modules en train d'agir : leur état change, on ne peut pas leur donner d'ordre.
  enTrainDAgir: Set<string>;
}

// Fait calculer son nouvel état à un module, en le protégeant des ordres croisés.
function changerLEtat(calcul: CalculEnCours, module: ModuleDuNoyau, calculer: (etat: unknown) => unknown): void {
  if (calcul.enTrainDAgir.has(module.nom)) {
    throw new Error(`module « ${module.nom} » : ordre reçu pendant qu'il agit, son effet serait perdu`);
  }
  calcul.enTrainDAgir.add(module.nom);
  calcul.modules[module.nom] = calculer(calcul.modules[module.nom]);
  calcul.enTrainDAgir.delete(module.nom);
}

function contexteDuJour(modules: ModuleDuNoyau[], calcul: CalculEnCours, jour: number, parametres: Parametres): ContexteDePas {
  const contexte: ContexteDePas = {
    jourDeJeu: jour,
    graine: calcul.graine,
    parametres,
    tirerEntier(min, max) {
      const tirage = tirerEntier(calcul.hasard, min, max);
      calcul.hasard = tirage.etat;
      return tirage.valeur;
    },
    tirerEntierPourObjet(identiteObjet, min, max) {
      const graineDeLObjet = deriverGraine(calcul.graine, identiteObjet, jour);
      return tirerEntier(creerHasard(graineDeLObjet), min, max).valeur;
    },
    emettre(evenement) {
      calcul.evenements.push({ ...evenement, jourDeJeu: jour });
    },
    lire<T>(nom: string): T {
      if (!(nom in calcul.modules)) throw new Error(`module « ${nom} » absent de la partie`);
      return calcul.modules[nom] as T;
    },
    ordonner(nom, ordre) {
      const module = modules.find((candidat) => candidat.nom === nom);
      if (module?.executerOrdre === undefined) throw new Error(`ordre « ${ordre.type} » : le module « ${nom} » n'en reçoit pas`);
      changerLEtat(calcul, module, (etat) => module.executerOrdre!(etat, ordre, contexte));
    },
  };
  return contexte;
}

function faireAgir(modules: ModuleDuNoyau[], rythme: Rythme, calcul: CalculEnCours, contexte: ContexteDePas): void {
  for (const module of modules) {
    if (module.rythme !== rythme) continue;
    changerLEtat(calcul, module, (etat) => module.agir(etat, contexte));
  }
}

// Les journaliers sans étape (modules d'essai) passent en premier, dans l'ordre de
// branchement ; puis chaque étape, dans l'ordre fixe. Le tri est stable.
function rangDeLEtape(module: ModuleDuNoyau): number {
  return module.etape === undefined ? -1 : (ORDRE_DES_ETAPES as string[]).indexOf(module.etape);
}

function faireAgirLesJournaliers(modules: ModuleDuNoyau[], calcul: CalculEnCours, contexte: ContexteDePas): void {
  const journaliers = modules.filter((m) => m.rythme === 'jour').sort((a, b) => rangDeLEtape(a) - rangDeLEtape(b));
  for (const module of journaliers) {
    changerLEtat(calcul, module, (etat) => module.agir(etat, contexte));
  }
}

function appliquerCommandesDuJour(
  modules: ModuleDuNoyau[],
  commandesDuJour: CommandeDatee[],
  calcul: CalculEnCours,
  contexte: ContexteDePas,
): void {
  for (const commande of commandesDuJour) {
    const module = modules.find((candidat) => candidat.nom === commande.module);
    if (module === undefined || module.appliquerCommande === undefined) {
      throw new Error(`commande ${commande.id} : aucun module « ${String(commande.module)} » ne sait l'appliquer`);
    }
    changerLEtat(calcul, module, (etat) => module.appliquerCommande!(etat, commande, contexte));
  }
}

function calculerUnJour(
  modules: ModuleDuNoyau[],
  calcul: CalculEnCours,
  commandesDuJour: CommandeDatee[],
  jour: number,
  parametres: Parametres,
): void {
  const contexte = contexteDuJour(modules, calcul, jour, parametres);
  if (estPremierJourDeLAnnee(jour)) faireAgir(modules, 'annee', calcul, contexte);
  if (estPremierJourDuMois(jour)) faireAgir(modules, 'mois', calcul, contexte);
  faireAgir(modules, 'semaine', calcul, contexte);
  faireAgir(modules, 'alea', calcul, contexte);
  appliquerCommandesDuJour(modules, commandesDuJour, calcul, contexte);
  faireAgirLesJournaliers(modules, calcul, contexte);
}

// Commandes de la période [debut, fin[, rangées par jour puis par identifiant.
function commandesDeLaPeriode(commandes: CommandeDatee[], debut: number, fin: number): Map<number, CommandeDatee[]> {
  const retenues = commandes
    .filter((commande) => commande.jourDeJeu >= debut && commande.jourDeJeu < fin)
    .sort((a, b) => a.jourDeJeu - b.jourDeJeu || a.id - b.id);
  const parJour = new Map<number, CommandeDatee[]>();
  for (const commande of retenues) {
    const duJour = parJour.get(commande.jourDeJeu) ?? [];
    duJour.push(commande);
    parJour.set(commande.jourDeJeu, duJour);
  }
  return parJour;
}

// Calcule les jours de jourCourant à dateCible - 1 ; la partie arrive à dateCible.
// On peut passer toutes les commandes connues : seules celles de la période s'appliquent.
export function avancer(
  modules: ModuleDuNoyau[],
  etat: EtatPartie,
  commandes: CommandeDatee[],
  dateCible: number,
  parametres: Parametres,
): ResultatAvancer {
  verifierModules(modules);
  if (!Number.isSafeInteger(dateCible) || dateCible < etat.jourCourant) {
    throw new RangeError(`date cible refusée : ${dateCible} (la partie est au jour ${etat.jourCourant})`);
  }
  const calcul: CalculEnCours = {
    graine: etat.graine,
    hasard: etat.hasard,
    modules: { ...etat.modules },
    evenements: [],
    enTrainDAgir: new Set(),
  };
  const commandesParJour = commandesDeLaPeriode(commandes, etat.jourCourant, dateCible);
  for (let jour = etat.jourCourant; jour < dateCible; jour++) {
    calculerUnJour(modules, calcul, commandesParJour.get(jour) ?? [], jour, parametres);
  }
  return {
    etat: { ...etat, jourCourant: dateCible, hasard: calcul.hasard, modules: calcul.modules },
    evenements: calcul.evenements,
  };
}

// D-0119 : avance d'au plus budgetEnJours jours, puis s'arrête entre deux jours.
export function avancerUneTranche(
  modules: ModuleDuNoyau[],
  etat: EtatPartie,
  commandes: CommandeDatee[],
  dateCible: number,
  parametres: Parametres,
  budgetEnJours: number,
): ResultatTranche {
  if (!Number.isSafeInteger(budgetEnJours) || budgetEnJours < 1) {
    throw new RangeError(`budget de tranche refusé : ${budgetEnJours} (au moins un jour)`);
  }
  const finDeTranche = Math.min(dateCible, etat.jourCourant + budgetEnJours);
  const resultat = avancer(modules, etat, commandes, finDeTranche, parametres);
  return { ...resultat, termine: finDeTranche === dateCible };
}
