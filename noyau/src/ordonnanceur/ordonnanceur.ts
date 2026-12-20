// Ordonnanceur : fait avancer une partie jour par jour, dans un ordre fixe.
//
// D-0038, U-0054 : la forêt se calcule au mois, la supply au jour.
// ARCHITECTURE §5.3 [PROPOSITION] : un jour donné, d'abord les pas annuels,
// puis mensuels, puis les commandes du joueur datées de ce jour (dans l'ordre
// de leur identifiant), puis les pas journaliers. U-0054 l'exige : une coupe
// décidée en cours de mois prélève sur l'état du dernier pas mensuel.
// D-0119 : le rattrapage peut s'arrêter entre deux jours et reprendre, avec
// exactement le même résultat qu'un calcul continu.
// D-0136 : tout le hasard vient du générateur à graine de la partie.

import { creerHasard, deriverGraine, tirerEntier, type EtatHasard } from '../hasard/hasard';
import type { Evenement, EvenementSansDate } from '../journal/journal';
import type { Parametres } from '../parametres/lecture';
import { estPremierJourDeLAnnee, estPremierJourDuMois } from '../temps/calendrier';

export { empreinte } from './empreinte';

// Le pas hebdomadaire (rythme « semaine ») n'est pas proposé : le jour de la
// semaine où il tombe n'est pas encore tranché dans le registre.
export type Rythme = 'annee' | 'mois' | 'jour';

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
  parametres: Parametres;
  // Tirage dans le flux séquentiel de la partie (ordre fixe de l'ordonnanceur).
  tirerEntier(min: number, max: number): number;
  // Tirage lié à un objet et à la date du pas : il ne dépend pas de ce que les
  // autres modules ont tiré avant (ARCHITECTURE §3, règle 3).
  tirerEntierPourObjet(identiteObjet: string, min: number, max: number): number;
  emettre(evenement: EvenementSansDate): void;
}

export interface ModuleDuNoyau {
  nom: string;
  rythme: string;
  agir(etatDuModule: unknown, contexte: ContexteDePas): unknown;
  appliquerCommande?(etatDuModule: unknown, commande: CommandeDatee, contexte: ContexteDePas): unknown;
  etatInitial(): unknown;
}

export interface ResultatAvancer {
  etat: EtatPartie;
  evenements: Evenement[];
}

export interface ResultatTranche extends ResultatAvancer {
  termine: boolean;
}

const RYTHMES_CONNUS: readonly string[] = ['annee', 'mois', 'jour'];

function verifierModules(modules: ModuleDuNoyau[]): void {
  const noms = new Set<string>();
  for (const module of modules) {
    if (!RYTHMES_CONNUS.includes(module.rythme)) {
      throw new Error(
        `module « ${module.nom} » : rythme « ${module.rythme} » non pris en charge (le jour du pas hebdomadaire n'est pas tranché)`,
      );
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
  for (const module of modules) etatsDesModules[module.nom] = module.etatInitial();
  return { jourCourant: jourDeDepart, graine, hasard: creerHasard(graine), modules: etatsDesModules };
}

// État d'une partie pendant le calcul d'un jour. Il n'existe que le temps
// d'avancer : l'état reçu par avancer n'est jamais modifié.
interface CalculEnCours {
  graine: number;
  hasard: EtatHasard;
  modules: Record<string, unknown>;
  evenements: Evenement[];
}

function contexteDuJour(calcul: CalculEnCours, jour: number, parametres: Parametres): ContexteDePas {
  return {
    jourDeJeu: jour,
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
  };
}

function faireAgir(modules: ModuleDuNoyau[], rythme: Rythme, calcul: CalculEnCours, contexte: ContexteDePas): void {
  for (const module of modules) {
    if (module.rythme !== rythme) continue;
    calcul.modules[module.nom] = module.agir(calcul.modules[module.nom], contexte);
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
    calcul.modules[module.nom] = module.appliquerCommande(calcul.modules[module.nom], commande, contexte);
  }
}

function calculerUnJour(
  modules: ModuleDuNoyau[],
  calcul: CalculEnCours,
  commandesDuJour: CommandeDatee[],
  jour: number,
  parametres: Parametres,
): void {
  const contexte = contexteDuJour(calcul, jour, parametres);
  if (estPremierJourDeLAnnee(jour)) faireAgir(modules, 'annee', calcul, contexte);
  if (estPremierJourDuMois(jour)) faireAgir(modules, 'mois', calcul, contexte);
  appliquerCommandesDuJour(modules, commandesDuJour, calcul, contexte);
  faireAgir(modules, 'jour', calcul, contexte);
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
