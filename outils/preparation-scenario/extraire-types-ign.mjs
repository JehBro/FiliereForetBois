// Types de peuplement par région et par relief, comptés sur les placettes de l'IGN
// (D-0197 C7, D-0279 point 3). Le troisième argument choisit les départements et les campagnes.
//
// Usage : node extraire-types-ign.mjs <dossier de l'export IGN décompressé> <fichier de sortie> [regions | landes | vosges | corbieres]
// Source : IGN, inventaire forestier national, export des données brutes (Licence Ouverte).

import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { groupe, lire, lireLesArguments, relief, typeDePeuplement } from './lecture-ign.mjs';

const { dossier, sortie, perimetre, regionDe, espece } = lireLesArguments('extraire-types-ign.mjs');
const placettes = new Map();
await lire(join(dossier, 'PLACETTE.csv'), ['CAMPAGNE', 'IDP', 'VISITE', 'DEP', 'XL', 'YL', 'PENTEXP', 'SVER', 'SFO'], (campagne, idp, visite, dep, x, y, pentexp, structureActuelle, structureAncienne) => {
  const sver = perimetre.structure(structureActuelle, structureAncienne);
  if (!perimetre.garde(Number(campagne)) || visite !== '1' || sver === null) return;
  const region = regionDe(dep, x, y);
  if (region !== undefined) placettes.set(`${campagne}|${idp}`, { region, relief: relief(pentexp), sver, volumes: new Map() });
});
await lire(join(dossier, 'ECOLOGIE.csv'), ['CAMPAGNE', 'IDP', 'PENT2'], (campagne, idp, pent2) => {
  const placette = placettes.get(`${campagne}|${idp}`);
  if (placette !== undefined) placette.relief ??= relief(perimetre.penteParDefaut(pent2));
});
await lire(join(dossier, 'ARBRE.csv'), ['CAMPAGNE', 'IDP', 'VEGET', 'ESPAR', 'V', 'W'], (campagne, idp, veget, espar, v, w) => {
  const placette = placettes.get(`${campagne}|${idp}`);
  if (placette === undefined || (veget !== '0' && veget !== '')) return;
  const g = groupe(espece(espar));
  placette.volumes.set(g, (placette.volumes.get(g) ?? 0) + (Number(v) || 0) * (Number(w) || 0));
});

const regions = {};
for (const region of Object.keys(perimetre.departements)) {
  regions[region] = Object.fromEntries(['plaine', 'colline', 'montagne'].map((r) => [r, Object.fromEntries('1234567'.split('').map((t) => [t, 0]))]));
}
for (const p of placettes.values()) {
  if (p.volumes.size === 0 || p.relief === null) continue;
  const type = typeDePeuplement(p.volumes, p.sver);
  if (type !== null) regions[p.region][p.relief][type]++;
}
writeFileSync(
  sortie,
  `${JSON.stringify({ source: `IGN, inventaire forestier national, données brutes, ${perimetre.campagnes} (Licence Ouverte)`, unite: 'nombre de placettes', regions }, null, 1)}\n`,
);
