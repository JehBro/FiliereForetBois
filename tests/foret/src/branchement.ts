/**
 * Branchement des tests de la forêt sur le code du jeu : le SEUL fichier à
 * modifier. Remplacer chaque module « non construit » par l'import réel.
 * Tant qu'il ne l'est pas, ses tests échouent avec « pas encore construit ».
 */
import type { ModuleClimat, ModuleCroissance, ModuleGrandeurs } from './contrat';
import * as climat from '../../../noyau/src/foret/climat';
import * as croissance from '../../../noyau/src/foret/croissance';
import * as eclaircie from '../../../noyau/src/foret/eclaircie';
import * as grandeurs from '../../../noyau/src/foret/grandeurs';

export const Grandeurs: ModuleGrandeurs = grandeurs;
export const Climat: ModuleClimat = climat;

export const Croissance: ModuleCroissance = { ...croissance, ...eclaircie };
