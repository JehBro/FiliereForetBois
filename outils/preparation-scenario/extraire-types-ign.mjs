// Types de peuplement par région et par relief, comptés sur les placettes de l'IGN
// (D-0197 C7, D-0279 point 3). Même lecture que l'analyse du registre : campagnes 2014
// et suivantes, premières visites, essence dominante à 75 % du volume, structure SVER.
//
// Usage : node extraire-types-ign.mjs <dossier de l'export IGN décompressé> <fichier de sortie>
// Source : IGN, inventaire forestier national, export des données brutes (Licence Ouverte).

import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DEPARTEMENTS, groupe, lire, PREMIERE_CAMPAGNE, REGION, relief, typeDePeuplement } from './lecture-ign.mjs';

const [dossier, sortie] = process.argv.slice(2);
if (!dossier || !sortie) {
  console.error('usage : node extraire-types-ign.mjs <dossier de l’export IGN> <fichier de sortie>');
  process.exit(2);
}
const placettes = new Map();
await lire(join(dossier, 'PLACETTE.csv'), ['CAMPAGNE', 'IDP', 'VISITE', 'DEP', 'PENTEXP', 'SVER'], (campagne, idp, visite, dep, pentexp, sver) => {
  if (Number(campagne) < PREMIERE_CAMPAGNE || visite !== '1' || !['2', '3', '4', '5', '6'].includes(sver)) return;
  const region = REGION.get(dep);
  if (region !== undefined) placettes.set(`${campagne}|${idp}`, { region, relief: relief(pentexp), sver, volumes: new Map() });
});
await lire(join(dossier, 'ARBRE.csv'), ['CAMPAGNE', 'IDP', 'VEGET', 'ESPAR', 'V', 'W'], (campagne, idp, veget, espar, v, w) => {
  const placette = placettes.get(`${campagne}|${idp}`);
  if (placette === undefined || (veget !== '0' && veget !== '')) return;
  const g = groupe(espar);
  placette.volumes.set(g, (placette.volumes.get(g) ?? 0) + (Number(v) || 0) * (Number(w) || 0));
});

const regions = {};
for (const region of Object.keys(DEPARTEMENTS)) {
  regions[region] = Object.fromEntries(['plaine', 'colline', 'montagne'].map((r) => [r, Object.fromEntries('1234567'.split('').map((t) => [t, 0]))]));
}
for (const p of placettes.values()) {
  if (p.volumes.size === 0 || p.relief === null) continue;
  const type = typeDePeuplement(p.volumes, p.sver);
  if (type !== null) regions[p.region][p.relief][type]++;
}
writeFileSync(
  sortie,
  `${JSON.stringify({ source: 'IGN, inventaire forestier national, données brutes, campagnes 2014 et suivantes (Licence Ouverte)', unite: 'nombre de placettes', regions }, null, 1)}\n`,
);
