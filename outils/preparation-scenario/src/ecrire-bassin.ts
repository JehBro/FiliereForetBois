// Écrit les fichiers d'un bassin, généré pour une région ou tiré d'un territoire réel :
//   npm run bassin-du-jeu -- <région> <hectares de forêt> <dossier du client>
//   npm run bassin-du-jeu -- <territoire> <dossier du client>
// - cartes/<nom>.json : le fond de carte, public ;
// - cadastre/<nom>/<tranche>.json : les parcelles cadastrales de chaque forêt, publiques ;
// - bassins/<nom>.json.gz : l'état vrai de la forêt, lu par le serveur seul.

import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { paquetDePartie } from '../../../noyau/src/bassin/paquet-de-partie';
import { assemblerLaPartie } from '../../../noyau/src/partie-assemblee/partie-assemblee';
import { PARAMETRES_DU_JEU } from '../../../tests/commun/parametres-du-jeu';
import { bassinEtSonDessin, bassinReelEtSonDessin, parametresComplets, REGION_DU_TERRITOIRE } from './bassin-d-essai';
import { cadastreDuBassin, parTranches } from './cadastre';
import { fondDeCarte } from './fond-de-carte';

const [region, avantDernier, dossier] = process.argv.slice(-3);
const estUnTerritoire = avantDernier in REGION_DU_TERRITOIRE;
if (!estUnTerritoire && !(Number(avantDernier) > 0)) {
  console.error('usage : npm run bassin-du-jeu -- (<région> <hectares de forêt> | <territoire>) <dossier du client>');
  process.exit(2);
}
const { bassin, departs, pourLaPartie } = estUnTerritoire ? bassinReelEtSonDessin(PARAMETRES_DU_JEU, avantDernier) : bassinEtSonDessin(PARAMETRES_DU_JEU, region, Number(avantDernier));
const nom = estUnTerritoire ? avantDernier : region;
const parametres = parametresComplets(PARAMETRES_DU_JEU);
const monde = assemblerLaPartie(() => pourLaPartie, parametres).monde();

const ecrire = (sousDossier: string, nom: string, contenu: string | Uint8Array) => {
  mkdirSync(join(dossier, sousDossier), { recursive: true });
  writeFileSync(join(dossier, sousDossier, nom), contenu);
};
ecrire('cartes', `${nom}.json`, JSON.stringify(fondDeCarte(bassin, departs, monde, parametres)));
ecrire('bassins', `${nom}.json.gz`, gzipSync(JSON.stringify({ ...pourLaPartie, paquet: paquetDePartie(pourLaPartie.paquet) })));
parTranches(cadastreDuBassin(bassin)).forEach((forets, tranche) => ecrire(`cadastre/${nom}`, `${tranche}.json`, JSON.stringify(forets)));
