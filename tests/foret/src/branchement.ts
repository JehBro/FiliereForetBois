/**
 * Branchement des tests de la forêt sur le code du jeu : le SEUL fichier à
 * modifier. Remplacer chaque module « non construit » par l'import réel.
 * Tant qu'il ne l'est pas, ses tests échouent avec « pas encore construit ».
 */
import type { ModuleClimat, ModuleCroissance, ModuleGrandeurs } from './contrat';
import * as climat from '../../../noyau/src/foret/climat';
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
export const Climat: ModuleClimat = climat;

// Le diamètre moyen attend une décision (REMONTEES.md, R-6) : ses tests et
// ceux des éclaircies qui en dépendent restent rouges.
const croissanceNonConstruite = nonConstruit<ModuleCroissance>('croissance');
export const Croissance: ModuleCroissance = {
  ...croissance,
  classeDuDiametreMoyen: croissanceNonConstruite.classeDuDiametreMoyen,
};
