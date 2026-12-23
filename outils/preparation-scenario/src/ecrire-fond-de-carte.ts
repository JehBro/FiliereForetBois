// Écrit le fond de carte d'un bassin d'essai :
//   npm run fond-de-carte -- <région> <hectares de forêt> <fichier de sortie>

import { writeFileSync } from 'node:fs';
import { assemblerLaPartie } from '../../../noyau/src/partie-assemblee/partie-assemblee';
import { PARAMETRES_DU_JEU } from '../../../tests/commun/parametres-du-jeu';
import { bassinEtSonDessin, parametresComplets } from './bassin-d-essai';
import { fondDeCarte } from './fond-de-carte';

const [region, surfaceHa, sortie] = process.argv.slice(-3);
if (!(Number(surfaceHa) > 0)) {
  console.error('usage : npm run fond-de-carte -- <région> <hectares de forêt> <fichier de sortie>');
  process.exit(2);
}
const { bassin, departs, pourLaPartie } = bassinEtSonDessin(PARAMETRES_DU_JEU, region, Number(surfaceHa));
const parametres = parametresComplets(PARAMETRES_DU_JEU);
const monde = assemblerLaPartie(() => pourLaPartie, parametres).monde();
writeFileSync(sortie, JSON.stringify(fondDeCarte(bassin, departs, monde, parametres)));
