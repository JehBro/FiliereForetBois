/**
 * Branchement des tests de la carte et du bassin sur le code du jeu :
 * le SEUL fichier à modifier. Remplacer chaque module « non construit » par l'import réel.
 * Tant qu'il ne l'est pas, ses tests échouent avec « pas encore construit ».
 */
import type { ModuleCadastre, ModuleCalage, ModuleFormatDeBassin, ModuleReseau } from './contrat';
import * as bassin from '../../../noyau/src/bassin/bassin';
import * as regroupement from '../../../noyau/src/bassin/regroupement';
import * as reseau from '../../../noyau/src/geographie/reseau';
import * as calage from '../../../noyau/src/preparation/calage';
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
/**
 * Tolérances de départ du banc B5, que le contrat de test ne passe pas : valeurs de D-0219
 * (G1 à G5), D-0240 B8 et bornes d'archétypes de D-0188 S3, en attendant le fichier de paramètres du jeu.
 */
const TOLERANCES_B5: calage.ParametresB5 = {
  ecartPartsPoints: 0.03,
  ecartTypesPoints: 0.05,
  routesForestieresMHa: { plaine: { min: 9, max: 16.5 }, montagne: { min: 27, max: 44 } },
  haDeForetParPlaceDeDepot: { min: 27, max: 55 },
  toleranceDecilesCadastre: 0.2,
  uniteHa: { min: 0.5, max: 60 },
  bornesArchetypes: { A1: { min: 0.5, max: 4 }, A2: { min: 4, max: 25 } },
  moyenneA3A4Ha: 86,
  medianeAmenagementPublicHa: 23,
  ecartRelatifSurfaces: 0.3,
};

export const Calage: ModuleCalage = {
  mesurer: calage.mesurer,
  horsTolerance: calage.horsTolerance,
  genererCale: calage.genererCale,
  fourchettesB5: (reperes) => calage.fourchettesB5(reperes, TOLERANCES_B5),
  surfacesHorsTolerance: (surfaces, cadastreReel) => calage.surfacesHorsTolerance(surfaces, cadastreReel, TOLERANCES_B5),
  deciles: calage.deciles,
};

export const FormatDeBassin: ModuleFormatDeBassin = format;
