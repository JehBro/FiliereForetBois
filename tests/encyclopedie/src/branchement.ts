/**
 * Branchement des tests de l’encyclopédie sur le code du jeu : le SEUL fichier à modifier.
 * Tant qu'un module n'est pas branché, ses tests échouent avec « pas encore construit ».
 */
import type { ModuleEncyclopedie } from './contrat';
import * as encyclopedie from '../../../noyau/src/encyclopedie/encyclopedie';

export const Encyclopedie: ModuleEncyclopedie = encyclopedie;
