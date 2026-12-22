// Vérifie qu'un lot de tests du registre n'échoue que là où c'est attendu.
//
// Usage : node ci/verifier-rouges-attendus.mjs <dossier du lot> <fichier des rouges attendus>
//
// Les tests du registre sont écrits avant le code (D-0185). Tant qu'une règle
// attend une décision (REMONTEES.md), ses tests restent rouges. Ce script :
// - échoue si un test non listé échoue (régression ou erreur de construction) ;
// - échoue si un test listé passe (la liste doit suivre l'avancement).
// Le fichier des rouges attendus contient un nom complet de test par ligne ;
// les lignes vides et celles qui commencent par # sont ignorées.

import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const [dossierDuLot, fichierDesAttendus] = process.argv.slice(2);
if (!dossierDuLot || !fichierDesAttendus) {
  console.error('usage : node ci/verifier-rouges-attendus.mjs <dossier du lot> <fichier des rouges attendus>');
  process.exit(2);
}

const attendus = new Set(
  readFileSync(fichierDesAttendus, 'utf8')
    .split('\n')
    .map((ligne) => ligne.trim())
    .filter((ligne) => ligne !== '' && !ligne.startsWith('#')),
);

const rapport = join(mkdtempSync(join(tmpdir(), 'rouges-')), 'rapport.json');
try {
  execFileSync('npx', ['vitest', 'run', '--reporter=json', `--outputFile=${rapport}`], {
    cwd: resolve(dossierDuLot),
    stdio: 'inherit',
  });
} catch {
  // Vitest sort en erreur dès qu'un test échoue : le tri se fait ci-dessous.
}

const resultats = JSON.parse(readFileSync(rapport, 'utf8')).testResults.flatMap((fichier) => fichier.assertionResults);
const rougesImprevus = resultats.filter((test) => test.status === 'failed' && !attendus.has(test.fullName));
const vertsListes = resultats.filter((test) => test.status === 'passed' && attendus.has(test.fullName));

for (const test of rougesImprevus) console.error(`ROUGE IMPRÉVU : ${test.fullName}`);
for (const test of vertsListes) console.error(`VERT ENCORE LISTÉ COMME ROUGE : ${test.fullName}`);

const verts = resultats.filter((test) => test.status === 'passed').length;
console.log(`${verts} verts sur ${resultats.length} ; ${attendus.size} rouges attendus.`);
process.exit(rougesImprevus.length + vertsListes.length === 0 ? 0 : 1);
