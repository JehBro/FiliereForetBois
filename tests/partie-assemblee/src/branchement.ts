/**
 * Branchement des tests de la partie assemblée sur le code du jeu.
 *
 * Le bassin est un petit bassin généré (10 000 ha de Nouvelle-Aquitaine, vraies données
 * IGN) : une année y tourne en une seconde. Les paramètres sont ceux du jeu ; onze valeurs
 * privées, absentes du dépôt public, y sont remplacées par des nombres ronds.
 */
import { avancer, avancerUneTranche, empreinte } from '../../../noyau/src/ordonnanceur/ordonnanceur';
import { assemblerLaPartie } from '../../../noyau/src/partie-assemblee/partie-assemblee';
import { bassinDEssai, parametresComplets } from '../../../outils/preparation-scenario/src/bassin-d-essai';
import { PARAMETRES_DU_JEU } from '../../commun/parametres-du-jeu';
import type { ModuleOrdonnanceur, ModulePartieAssemblee } from './contrat';

let bassin: ReturnType<typeof bassinDEssai> | undefined;
const parametres = parametresComplets(PARAMETRES_DU_JEU);
const partie = assemblerLaPartie(() => (bassin ??= bassinDEssai(PARAMETRES_DU_JEU, 'nouvelle_aquitaine', 10_000)), parametres);

export const Ordonnanceur = { avancer, avancerUneTranche, empreinte } as unknown as ModuleOrdonnanceur;
export const PartieAssemblee = { ...partie, parametres: () => parametres } as unknown as ModulePartieAssemblee;
