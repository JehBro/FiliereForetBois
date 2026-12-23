/**
 * Branchement des tests de la carte et du bassin sur le code du jeu :
 * le SEUL fichier à modifier. Remplacer chaque module « non construit » par l'import réel.
 * Tant qu'il ne l'est pas, ses tests échouent avec « pas encore construit ».
 */
import type { ModuleCadastre, ModuleCalage, ModuleFormatDeBassin, ModuleFormesDuBassin, ModuleReseau, ModuleStation } from './contrat';
import * as bassin from '../../../noyau/src/bassin/bassin';
import * as regroupement from '../../../noyau/src/bassin/regroupement';
import * as reseau from '../../../noyau/src/geographie/reseau';
import { creerStation } from '../../../noyau/src/geographie/station';
import { creerFormesDuBassin } from '../../../noyau/src/preparation/formes';
import * as calage from '../../../noyau/src/preparation/calage';
import { PARAMETRES_DU_JEU } from '../../commun/parametres-du-jeu';
import * as format from '../../../noyau/src/bassin/format';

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
// Bornes d'archétypes de D-0188 S3 : le contrat ne les passe pas et le fichier de
// paramètres ne les nomme pas. Les autres tolérances viennent du fichier.
const TOLERANCES_B5 = calage.tolerancesDepuis(PARAMETRES_DU_JEU, { A1: { min: 0.5, max: 4 }, A2: { min: 4, max: 25 } });

export const Calage: ModuleCalage = {
  mesurer: calage.mesurer,
  horsTolerance: calage.horsTolerance,
  genererCale: calage.genererCale,
  fourchettesB5: (reperes) => calage.fourchettesB5(reperes, TOLERANCES_B5),
  surfacesHorsTolerance: (surfaces, cadastreReel) => calage.surfacesHorsTolerance(surfaces, cadastreReel, TOLERANCES_B5),
  deciles: calage.deciles,
  tirerSurfaceDePropriete: calage.tirerSurfaceDePropriete,
  scieriesBotsDuBassin: calage.scieriesBotsDuBassin,
  regionsJouables: () => calage.regionsJouables(PARAMETRES_DU_JEU),
};

export const Station: ModuleStation = creerStation(PARAMETRES_DU_JEU);
export const FormesDuBassin: ModuleFormesDuBassin = creerFormesDuBassin(PARAMETRES_DU_JEU);
export const FormatDeBassin: ModuleFormatDeBassin = format;
