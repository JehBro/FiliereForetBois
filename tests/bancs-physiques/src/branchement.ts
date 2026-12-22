/**
 * Branchement des tests du banc B2 sur le code du jeu : le SEUL fichier à modifier.
 * Tant qu'un module n'est pas branché, ses tests échouent avec « pas encore construit ».
 */
import type { ModuleBancB2 } from './contrat';
import * as bancB2 from '../../../noyau/src/bancs/banc-b2';

// Le banc complet et le banc à deux clients font tourner le jeu avec les paramètres de
// la version : ils attendent le fichier de paramètres (valeurs absentes du registre,
// dont `memoire_relation_transport_semaines`) et les lois IGN par type.
function pasEncoreConstruit(regle: string): never {
  throw new Error(`pas encore construit : ${regle} (attend le fichier de paramètres du jeu)`);
}

export const BancB2: ModuleBancB2 = {
  ...bancB2,
  lancer: () => pasEncoreConstruit('banc B2 complet'),
  deuxClients: () => pasEncoreConstruit('banc à deux clients'),
};
