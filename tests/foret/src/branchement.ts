/**
 * Branchement des tests de la forêt sur le code du jeu : le SEUL fichier à
 * modifier. Remplacer chaque module « non construit » par l'import réel.
 * Tant qu'il ne l'est pas, ses tests échouent avec « pas encore construit ».
 */
import type { ModuleClimat, ModuleCroissance, ModuleGrandeurs } from './contrat';
import * as croissance from '../../../noyau/src/foret/croissance';
import * as grandeurs from '../../../noyau/src/foret/grandeurs';

function nonConstruit<T extends object>(nomDuModule: string): T {
  return new Proxy({} as T, {
    get(_cible, fonction) {
      return () => {
        throw new Error(`${nomDuModule}.${String(fonction)} : pas encore construit`);
      };
    },
  });
}

export const Grandeurs: ModuleGrandeurs = grandeurs;

// Le pas mensuel et le facteur de densité attendent des règles non tranchées
// (REMONTEES.md, R-2 et R-4) : leurs tests restent rouges « pas encore construit ».
const croissanceNonConstruite = nonConstruit<ModuleCroissance>('croissance');
export const Croissance: ModuleCroissance = {
  ...croissance,
  facteurDensite: croissanceNonConstruite.facteurDensite,
  pasMensuelRegulier: croissanceNonConstruite.pasMensuelRegulier,
  pasMensuelIrregulier: croissanceNonConstruite.pasMensuelIrregulier,
};

// L'effet année attend la loi de son tirage (REMONTEES.md, R-3).
export const Climat = nonConstruit<ModuleClimat>('climat');
