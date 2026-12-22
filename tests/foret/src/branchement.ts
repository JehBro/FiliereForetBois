/**
 * Branchement des tests de la forêt sur le code du jeu : le SEUL fichier à
 * modifier. Remplacer chaque module « non construit » par l'import réel.
 * Tant qu'il ne l'est pas, ses tests échouent avec « pas encore construit ».
 */
import type { ModuleAleas, ModuleBoisMort, ModuleClimat, ModuleCroissance, ModuleGrandeurs, ParametresAleas } from './contrat';
import * as climat from '../../../noyau/src/foret/climat';
import * as croissance from '../../../noyau/src/foret/croissance';
import * as eclaircie from '../../../noyau/src/foret/eclaircie';
import * as grandeurs from '../../../noyau/src/foret/grandeurs';
import * as jardinage from '../../../noyau/src/foret/jardinage';
import * as transition from '../../../noyau/src/foret/transition';
import * as boisMort from '../../../noyau/src/foret/bois-mort';
import { creerAleas, type ParametresAleas as ParametresAleasDuJeu } from '../../../noyau/src/foret/aleas';

export const Grandeurs: ModuleGrandeurs = grandeurs;
export const Climat: ModuleClimat = climat;

export const Croissance: ModuleCroissance = { ...croissance, ...eclaircie, ...jardinage, ...transition };

export const BoisMortModule: ModuleBoisMort = boisMort;

// Le jeu n'a pas encore de fichier de paramètres : les valeurs de départ fixées
// par les décisions sont posées ici, avec leur source.
const PARAMETRES_ALEAS: ParametresAleasDuJeu = {
  probabiliteTempeteMajeure: 0.05, // D-0230 T1 (S-0087, S-0088)
  sensibiliteVent: {
    // D-0230 T3, sans source
    epicea: 1, pin_maritime: 1, peupliers: 1,
    douglas: 0.8, autres_pins: 0.8,
    hetre: 0.7,
    sapin: 0.5, meleze: 0.5,
    chenes: 0.4, frene: 0.4, charme: 0.4, autres_feuillus: 0.4,
  },
  facteurSol: { superficiel: 1.5, engorgeEnHiver: 1.5, lesDeux: 2 }, // D-0230 T3, sans source
  partEpiceaTueeParAnnee: [0.02, 0.07, 0.09], // D-0231 S3 (S-0230)
  facteurEteChaud: 1.5, // D-0231 S3, sans source
  partSortiePourProteger: 0.8, // D-0231 S4 (S-0297)
  tauxAbroutissement: { faible: 0.05, moyenne: 0.15, forte: 0.3 }, // D-0239 G1, sans source
  appetence: { feuillus: 1, sapin: 1, douglas: 0.5, epicea: 0.5, pins: 0.5 }, // D-0239 G1, sans source
  facteurRegenerationNaturelle: 0.5, // D-0239 G1
  amendeDebroussaillementParM2Centimes: 5000, // D-0232 I5 (S-0099), plafond légal
  cloture: {
    // D-0239 G4 (S-0304)
    surfaceMaxTarifPleinHa: 4, coutTarifPleinCentimesParHa: 440000,
    surfaceMinTarifReduitHa: 10, coutTarifReduitCentimesParHa: 200000,
  },
};

const aleas = creerAleas(PARAMETRES_ALEAS);
const CENTIMES_PAR_EURO = 100;

// Règles décidées dont les valeurs manquent au registre : remontée R-13.
function pasEncoreConstruit(regle: string): never {
  throw new Error(`pas encore construit : ${regle} (remontée R-13)`);
}

export const Aleas: ModuleAleas = {
  ...aleas,
  inflammabilite: () => pasEncoreConstruit('inflammabilité d\'une unité (D-0232 I1 ter)'),
  chanceDArret: () => pasEncoreConstruit('chance qu\'une coupure arrête le feu (D-0232 I3)'),
  chanceFaibleIntensite: () => pasEncoreConstruit('chance d\'un feu de faible intensité (D-0232 I4)'),
  effetSurLIrregulier: () => pasEncoreConstruit('effet du gibier sur le recrutement en irrégulier (D-0239 G5)'),
  parametres: (): ParametresAleas => aleas.parametres(),
  // Le contrat attend des euros ; le jeu compte en centimes (D-0136).
  coutClotureParHa: (surfaceHa: number) => aleas.coutClotureParHaCentimes(surfaceHa) / CENTIMES_PAR_EURO,
};
