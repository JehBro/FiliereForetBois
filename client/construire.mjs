// Assemble le client en fichiers statiques dans dist/ : une page, un script, une feuille de
// style, les polices, et les licences des bibliothèques embarquées.

import { cp, readFile, rm, writeFile } from 'node:fs/promises';
import { build } from 'esbuild';

const SORTIE = 'dist';
const BIBLIOTHEQUES = ['@fontsource/atkinson-hyperlegible', 'lucide-static'];

await rm(SORTIE, { recursive: true, force: true });
await build({
  entryPoints: { jeu: 'src/principal.ts', style: 'style/index.css' },
  outdir: SORTIE,
  bundle: true,
  format: 'esm',
  minify: true,
  sourcemap: true,
  target: 'es2022',
  loader: { '.svg': 'text', '.woff2': 'file', '.woff': 'file' },
  assetNames: 'polices/[name]-[hash]',
});
await cp('index.html', `${SORTIE}/index.html`);

const licences = await Promise.all(BIBLIOTHEQUES.map(async (nom) => `${nom}\n\n${await readFile(`node_modules/${nom}/LICENSE`, 'utf8')}`));
await writeFile(`${SORTIE}/licences.txt`, licences.join('\n\n----------\n\n'));
