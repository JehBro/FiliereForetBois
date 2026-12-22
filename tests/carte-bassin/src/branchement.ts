/**
 * Branchement des tests de la carte et du bassin sur le code du jeu :
 * le SEUL fichier à modifier. Remplacer chaque module « non construit » par l'import réel.
 * Tant qu'il ne l'est pas, ses tests échouent avec « pas encore construit ».
 */
import type { ModuleCadastre, ModuleCalage, ModuleReseau } from './contrat';
import * as bassin from '../../../noyau/src/bassin/bassin';
import * as regroupement from '../../../noyau/src/bassin/regroupement';
import * as reseau from '../../../noyau/src/geographie/reseau';
import * as calage from '../../../noyau/src/preparation/calage';

export const Cadastre: ModuleCadastre = {
  surfaceDeLUnite: bassin.surfaceDeLUnite,
  surfaceDeLaPropriete: bassin.surfaceDeLaPropriete,
  vendreDesParcelles: bassin.vendreDesParcelles,
  ecartsDuBassin: bassin.ecartsDuBassin,
  doitAvoirUnPsg: bassin.doitAvoirUnPsg,
  regrouper: regroupement.regrouper,
  decouper: regroupement.decouper,
};

export const Reseau: ModuleReseau = reseau;
export const Calage: ModuleCalage = calage;
