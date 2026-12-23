// Valeurs d'essai du générateur, pour les tests seulement : ce ne sont PAS celles du jeu,
// que region.ts lit dans le fichier de paramètres.
import type { ReperesB5 } from '../../../noyau/src/preparation/calage';
import type { TolerancesDuBassin } from './generateur';
import type { ParametresDuGenerateur } from './parametres';

export const DECILES_D_ESSAI = [0.1, 0.2, 0.35, 0.5, 0.75, 1.1, 1.6, 2.5, 4.5];

export const ESSAI: ParametresDuGenerateur = {
  largeurCellules: 160,
  hauteurCellules: 160,
  pasM: 50, // 0,25 ha par cellule : 6 400 ha
  pasCadastreM: 10,
  partsDuRelief: { plaine: 0.5, colline: 0.3, montagne: 0.2 },
  partsDesOccupations: { foret: 0.337, agricole: 0.485, urbain: 0.06, activite: 0.03, eau: 0.02, lande: 0.068 },
  mailleReliefM: 2500,
  coursDEauKmParKm2: 0.8,
  surfaceDIlotHa: (tirage) => 4 + 12 * tirage,
  altitudeLimiteForetM: Infinity,
  bruitDeForet: { mailleM: 800, persistance: 0.5 },
  attraitDeLaForetSelonLeRelief: { plaine: 0, colline: 0.3, montagne: 0.6 },
  partsPubliques: { domaniale: 0.09, communale: 0.16 },
  partsDesArchetypes: { A1: 0.15, A2: 0.35, A3: 0.25, A4: 0.25 },
  surfaceDesProprietesHa: { A1: { min: 0.5, max: 4 }, A2: { min: 4, max: 25 }, A3: { min: 25, max: 207 }, A4: { min: 25, max: 207 } },
  surfaceAmenagementPublicHa: { min: 18, max: 28 },
  seuilPsgHa: 20,
  decilesCadastreHa: DECILES_D_ESSAI,
  moyenneCadastreHa: 1.7,
  surfaceUniteHa: { min: 0.5, max: 60 },
  routesForestieresMHa: { plaine: 12, colline: 20, montagne: 35 },
  pistesMHa: { plaine: 10, colline: 10, montagne: 10 },
  haDeForetParPlaceDeDepot: 40,
  partsDesTypesSelonLeRelief: {
    plaine: { '1': 0.4, '2': 0.3, '4': 0.2, '6': 0.1 },
    colline: { '1': 0.2, '2': 0.3, '3': 0.2, '6': 0.3 },
    montagne: { '3': 0.3, '5': 0.7 },
  },
  nombreDeVilles: 3,
  nombreDUsines: 4,
};


export const REPERES_D_ESSAI: ReperesB5 = {
  partForet: 0.337,
  proprietes: { domaniale: 0.09, communale: 0.16, privee_psg: 0.18, privee_sans_psg: 0.57 },
  partsDesTypes: {},
};
export const TOLERANCES_D_ESSAI: TolerancesDuBassin = {
  coursDEauKmParKm2: { min: 0.64, max: 0.96 },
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
