// Assemble le client en fichiers statiques dans dist/ : une page, un script, une feuille de
// style, les polices, et les licences des bibliothèques embarquées.

import { cp, readFile, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { build } from 'esbuild';
import { encyclopedieDeRemplissage } from './remplissage-encyclopedie.mjs';

const SORTIE = 'dist';
const BIBLIOTHEQUES = ['@fontsource/atkinson-hyperlegible', 'lucide-static', 'three'];

await rm(SORTIE, { recursive: true, force: true });
await build({
  entryPoints: { jeu: 'src/principal.ts', style: 'style/index.css' },
  outdir: SORTIE,
  bundle: true,
  splitting: true,
  chunkNames: 'parties/[name]-[hash]',
  format: 'esm',
  minify: true,
  sourcemap: true,
  target: 'es2022',
  loader: { '.svg': 'text', '.woff2': 'file', '.woff': 'file' },
  assetNames: 'polices/[name]-[hash]',
});
// Fonds de carte et parcelles cadastrales des régions, écrits par outils/preparation-scenario
// (npm run bassin-du-jeu).
for (const dossier of ['cartes', 'cadastre']) if (existsSync(dossier)) await cp(dossier, `${SORTIE}/${dossier}`, { recursive: true });
// Bassins lus par le serveur seul (npm run bassin-du-jeu) ; le Worker en refuse l'accès.
if (existsSync('bassins')) await cp('bassins', `${SORTIE}/bassins`, { recursive: true });
// Les fiches viendront du dépôt de contenu (D-0077) ; d'ici là, du texte de remplissage (D-0329 P2).
if (existsSync('encyclopedie.json')) await cp('encyclopedie.json', `${SORTIE}/encyclopedie.json`);
else await writeFile(`${SORTIE}/encyclopedie.json`, JSON.stringify(encyclopedieDeRemplissage()));
await cp('index.html', `${SORTIE}/index.html`);

const licences = await Promise.all(BIBLIOTHEQUES.map(async (nom) => `${nom}\n\n${await readFile(`node_modules/${nom}/LICENSE`, 'utf8')}`));
await writeFile(`${SORTIE}/licences.txt`, licences.join('\n\n----------\n\n'));
