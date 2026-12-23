/**
 * Branchement des tests du banc B2 sur le code du jeu : le SEUL fichier à modifier.
 * Tant qu'un module n'est pas branché, ses tests échouent avec « pas encore construit ».
 */
import type { ModuleBancB2 } from './contrat';
import * as bancB2 from '../../../noyau/src/bancs/banc-b2';
import { lireEntier, lireNombre } from '../../../noyau/src/parametres';
import { PARAMETRES_DU_JEU } from '../../commun/parametres-du-jeu';

// Le banc complet fait tourner une partie entière avec les paramètres de la version :
// il attend la partie assemblée (lot T9), donc le bassin de départ.
function pasEncoreConstruit(regle: string): never {
  throw new Error(`pas encore construit : ${regle} (attend la partie assemblée)`);
}

const DEUX_CLIENTS: bancB2.ParametresDeuxClients = {
  memoireSemaines: lireEntier(PARAMETRES_DU_JEU, 'memoire_relation_transport_semaines'),
  effetAnnulation: lireNombre(PARAMETRES_DU_JEU, 'effet_annulation'),
};

export const BancB2: ModuleBancB2 = {
  ...bancB2,
  lancer: () => pasEncoreConstruit('banc B2 complet'),
  deuxClients: (semaines, annulations) => bancB2.deuxClients(semaines, annulations, DEUX_CLIENTS),
};
