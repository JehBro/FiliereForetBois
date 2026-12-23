// Paramètres du jeu pour les branchements des tests : le fichier public du dépôt
// (parametres/parametres-foretbois.json), sans les valeurs privées, qui ne servent
// qu'au serveur déployé. Lu une fois, en partie publique, sans surcharge.
import { readFileSync } from 'node:fs';
import { parametresEffectifs, type FichierParametres, type Parametres } from '../../noyau/src/parametres';

const CHEMIN = new URL('../../parametres/parametres-foretbois.json', import.meta.url);

export const PARAMETRES_DU_JEU: Parametres = parametresEffectifs(
  JSON.parse(readFileSync(CHEMIN, 'utf8')) as FichierParametres,
  'publique',
  [],
);
