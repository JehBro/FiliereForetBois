/**
 * Branchement des tests sur le code du jeu.
 *
 * C'est le SEUL fichier à modifier quand le noyau existe : remplacer chaque
 * module « non construit » par l'import réel, par exemple :
 *
 *   import * as argent from '../../../noyau/src/argent';
 *   export const Argent: ModuleArgent = argent;
 *
 * Tant qu'un module n'est pas branché, chacun de ses tests échoue avec le
 * message « pas encore construit » : c'est l'état rouge voulu au départ (TDD).
 */
import type {
  ModuleArgent,
  ModuleHasard,
  ModuleHorloge,
  ModuleJournal,
  ModuleOrdonnanceur,
  ModuleParametres,
  ModulePartie,
  ModuleTemps,
} from './contrat';
import * as argent from '../../../noyau/src/argent/argent';
import * as hasard from '../../../noyau/src/hasard/hasard';
import * as temps from '../../../noyau/src/temps';

/** Dossier des sources du noyau, pour les tests qui lisent le code (noyau-pur). */
export const CHEMIN_SOURCES_NOYAU: string =
  process.env.FORETBOIS_NOYAU_SRC ?? '../../noyau/src';

function nonConstruit<T extends object>(nomDuModule: string): T {
  return new Proxy({} as T, {
    get(_cible, fonction) {
      return () => {
        throw new Error(`${nomDuModule}.${String(fonction)} : pas encore construit`);
      };
    },
  });
}

export const Argent: ModuleArgent = argent;
export const Hasard: ModuleHasard = hasard;
export const Temps: ModuleTemps = temps;
export const Horloge = nonConstruit<ModuleHorloge>('horloge_reelle');
export const Parametres = nonConstruit<ModuleParametres>('parametres');
export const Ordonnanceur = nonConstruit<ModuleOrdonnanceur>('ordonnanceur');
export const Partie = nonConstruit<ModulePartie>('partie');
export const Journal = nonConstruit<ModuleJournal>('journal');
