// Écrit les deux fichiers d'un bassin, tirés de la même génération :
//   npm run bassin-du-jeu -- <région> <hectares de forêt> <dossier du client>
// - cartes/<région>.json : le fond de carte, public ;
// - bassins/<région>.json.gz : l'état vrai de la forêt, lu par le serveur seul.

import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { paquetDePartie } from '../../../noyau/src/bassin/paquet-de-partie';
import { assemblerLaPartie } from '../../../noyau/src/partie-assemblee/partie-assemblee';
import { PARAMETRES_DU_JEU } from '../../../tests/commun/parametres-du-jeu';
import { bassinEtSonDessin, parametresComplets } from './bassin-d-essai';
import { fondDeCarte } from './fond-de-carte';

const [region, surfaceHa, dossier] = process.argv.slice(-3);
if (!(Number(surfaceHa) > 0)) {
  console.error('usage : npm run bassin-du-jeu -- <région> <hectares de forêt> <dossier du client>');
  process.exit(2);
}
const { bassin, departs, pourLaPartie } = bassinEtSonDessin(PARAMETRES_DU_JEU, region, Number(surfaceHa));
const parametres = parametresComplets(PARAMETRES_DU_JEU);
const monde = assemblerLaPartie(() => pourLaPartie, parametres).monde();

const ecrire = (sousDossier: string, nom: string, contenu: string | Uint8Array) => {
  mkdirSync(join(dossier, sousDossier), { recursive: true });
  writeFileSync(join(dossier, sousDossier, nom), contenu);
};
ecrire('cartes', `${region}.json`, JSON.stringify(fondDeCarte(bassin, departs, monde, parametres)));
ecrire('bassins', `${region}.json.gz`, gzipSync(JSON.stringify({ ...pourLaPartie, paquet: paquetDePartie(pourLaPartie.paquet) })));
