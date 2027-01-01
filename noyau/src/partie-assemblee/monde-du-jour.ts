// Le monde tel qu'il est dans l'état de la partie que l'on calcule ou que l'on regarde : le joueur
// redessine ses forêts en cours de route (U-0167). Une même partie assemblée sert à plusieurs états, donc
// chaque calcul commence par dire de quel état il part.

import type { Redessin } from '../bassin/redessins';
import type { EtatDeLaForet } from '../foret/module-croissance';
import type { ContexteDePas, EtatPartie, ModuleDuNoyau } from '../ordonnanceur/ordonnanceur';
import type { Monde } from './monde';
import { redessinerLeMonde } from './monde-redessine';

const FORET = 'croissance';
const PREMIER_JOUR = {};

export type Situer = (foret: Pick<EtatDeLaForet, 'redessins'>) => void;

// Le monde ne se construit qu'au premier besoin, et ne se redessine que si la liste a changé.
export function creerMondeDuJour(construire: () => Monde): { monde: () => Monde; situer: Situer } {
  let depart: Monde | undefined;
  let redessins: Redessin[] | undefined;
  let duJour: Monde | undefined;
  return {
    monde() {
      depart ??= construire();
      duJour ??= redessins === undefined ? depart : redessinerLeMonde(depart, redessins);
      return duJour;
    },
    situer(foret) {
      if (foret.redessins === redessins) return;
      redessins = foret.redessins;
      duJour = undefined;
    },
  };
}

// Un ordre à la forêt peut changer le monde : le module qui l'a donné lit le nouveau aussitôt après.
export function situerLeModule(module: ModuleDuNoyau, situer: Situer): ModuleDuNoyau {
  const { agir, appliquerCommande, etatInitial, executerOrdre, nom } = module;
  const ici = (etat: unknown, contexte: ContexteDePas) => situer(nom === FORET ? (etat as EtatDeLaForet) : contexte.lire<EtatDeLaForet>(FORET));
  return {
    ...module,
    etatInitial(jourDeDepart, graine) {
      situer(PREMIER_JOUR);
      return etatInitial(jourDeDepart, graine);
    },
    agir(etat, contexte) {
      ici(etat, contexte);
      return agir(etat, contexte);
    },
    ...(appliquerCommande === undefined ? {} : {
      appliquerCommande(etat, commande, contexte) {
        ici(etat, contexte);
        return appliquerCommande(etat, commande, contexte);
      },
    }),
    ...(executerOrdre === undefined ? {} : {
      executerOrdre(etat, ordre, contexte) {
        ici(etat, contexte);
        const suivant = executerOrdre(etat, ordre, contexte);
        if (nom === FORET) situer(suivant as EtatDeLaForet);
        return suivant;
      },
    }),
  };
}

const estUnEtat = (recu: unknown): recu is EtatPartie => typeof recu === 'object' && recu !== null && 'modules' in recu;

// Chaque vue reçoit l'état de la partie en premier ; les autres fonctions ne lisent rien qui change.
export function situerLesVues<Vues extends object>(vues: Vues, situer: Situer): Vues {
  const situees = Object.entries(vues).map(([nom, vue]: [string, unknown]) => {
    if (typeof vue !== 'function') return [nom, vue];
    return [nom, (...recus: unknown[]) => {
      if (estUnEtat(recus[0])) situer(recus[0].modules[FORET] as EtatDeLaForet);
      return vue(...recus);
    }];
  });
  return Object.fromEntries(situees) as Vues;
}
