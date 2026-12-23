/**
 * Branchement des tests de la forêt sur le code du jeu : le SEUL fichier à
 * modifier. Remplacer chaque module « non construit » par l'import réel.
 * Tant qu'il ne l'est pas, ses tests échouent avec « pas encore construit ».
 */
import type { ClasseDInflammabilite, ModuleAleas, ModuleBoisMort, ModuleClimat, ModuleCroissance, ModuleGrandeurs, ParametresAleas } from './contrat';
import * as climat from '../../../noyau/src/foret/climat';
import * as croissance from '../../../noyau/src/foret/croissance';
import * as coupeFinale from '../../../noyau/src/foret/coupe-finale';
import * as eclaircie from '../../../noyau/src/foret/eclaircie';
import * as grandeurs from '../../../noyau/src/foret/grandeurs';
import * as jardinage from '../../../noyau/src/foret/jardinage';
import * as transition from '../../../noyau/src/foret/transition';
import * as boisMort from '../../../noyau/src/foret/bois-mort';
import { creerRisqueDeFeu, type TypeCombustible } from '../../../noyau/src/foret/risque-de-feu';
import { creerAleas, parametresAleasDepuis } from '../../../noyau/src/foret/aleas';
import { lireNombre } from '../../../noyau/src/parametres';
import { PARAMETRES_DU_JEU } from '../../commun/parametres-du-jeu';

export const Grandeurs: ModuleGrandeurs = grandeurs;
export const Climat: ModuleClimat = climat;

export const Croissance: ModuleCroissance = { ...croissance, ...eclaircie, ...jardinage, ...transition,
  diametreMoyenPondere: (classes) => coupeFinale.diametreMoyen(classes.map((c) => ({ diametreCm: coupeFinale.diametreDeLaClasseCm(c.classeCm, c.classeOuverte === true, lireNombre(PARAMETRES_DU_JEU, 'diametre_classe_ouverte_cm')), volume: c.volumeM3 }))),
  exploitable: coupeFinale.exploitable,
  taillisACouper: coupeFinale.taillisACouper,
  ...coupeFinale.creerPlantation(PARAMETRES_DU_JEU),
};

export const BoisMortModule: ModuleBoisMort = boisMort;

// Valeurs du fichier de paramètres public.
const aleas = creerAleas(parametresAleasDepuis(PARAMETRES_DU_JEU));
const risqueDeFeu = creerRisqueDeFeu(PARAMETRES_DU_JEU);
const CENTIMES_PAR_EURO = 100;

// Échelle par classe de D-0241 R1, retirée du jeu par D-0295 P4. Les tests du registre la
// vérifient encore (remontée R-26) : elle ne vit plus qu'ici, multipliée par les facteurs du jeu.
const ECHELLE_RETIREE: Record<ClasseDInflammabilite, number> = { tres_elevee: 1, elevee: 0.7, moyenne: 0.4, faible: 0.15 };
type EtatDuCombustible = Parameters<typeof aleas.facteurDuSousBois>[0];
const selonLaClasse = (type: string, etat: EtatDuCombustible) => ECHELLE_RETIREE[aleas.classeDuType(type)] * aleas.facteurDuSousBois(etat);

export const Aleas: ModuleAleas = {
  ...aleas,
  poidsMensuelDuFeu: risqueDeFeu.poidsMensuelDuFeu,
  partDeForetBruleeParAn: risqueDeFeu.partDeForetBruleeParAn,
  // Le contrat donne le même nom à deux règles : par sous-bois (D-0241) et par peuplement (D-0293).
  combustibilite: (type: string, etat?: EtatDuCombustible) =>
    etat === undefined ? risqueDeFeu.combustibiliteDuPeuplement(type as TypeCombustible) : selonLaClasse(type, etat),
  inflammabilite: selonLaClasse,
  parametres: (): ParametresAleas => aleas.parametres(),
  // Le contrat attend des euros ; le jeu compte en centimes (D-0136).
  coutClotureParHa: (surfaceHa: number) => aleas.coutClotureParHaCentimes(surfaceHa) / CENTIMES_PAR_EURO,
  coutProtectionsIndividuellesParHa: (surfaceHa: number) => aleas.coutProtectionsIndividuellesParHaCentimes(surfaceHa) / CENTIMES_PAR_EURO,
};
