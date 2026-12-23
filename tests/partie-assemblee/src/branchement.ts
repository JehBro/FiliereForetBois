/**
 * Branchement des tests de la partie assemblée sur le code du jeu.
 *
 * Le bassin est un petit bassin généré (10 000 ha de Nouvelle-Aquitaine, vraies données
 * IGN) : une année y tourne en une seconde. Les paramètres sont ceux du jeu, sans valeur
 * d'essai : tant que R-21 n'est pas tranchée, une partie neuve refuse de démarrer.
 */
import { avancer, avancerUneTranche, empreinte } from '../../../noyau/src/ordonnanceur/ordonnanceur';
import { assemblerLaPartie } from '../../../noyau/src/partie-assemblee/partie-assemblee';
import { bassinDEssai } from '../../../outils/preparation-scenario/src/bassin-d-essai';
import { PARAMETRES_DU_JEU } from '../../commun/parametres-du-jeu';
import type { ModuleOrdonnanceur, ModulePartieAssemblee } from './contrat';

let bassin: ReturnType<typeof bassinDEssai> | undefined;
const partie = assemblerLaPartie(() => (bassin ??= bassinDEssai(PARAMETRES_DU_JEU, 'nouvelle_aquitaine', 10_000)), PARAMETRES_DU_JEU);

export const Ordonnanceur = { avancer, avancerUneTranche, empreinte } as unknown as ModuleOrdonnanceur;
export const PartieAssemblee = { ...partie, parametres: () => PARAMETRES_DU_JEU } as unknown as ModulePartieAssemblee;
