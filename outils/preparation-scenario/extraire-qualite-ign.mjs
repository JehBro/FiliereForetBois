// Qualité des arbres sur pied, par région et par essence (D-0081, D-0373).
//
// Usage : node extraire-qualite-ign.mjs <dossier de l'export IGN décompressé> <fichier de sortie>
// Source : IGN, inventaire forestier national, export des données brutes (Licence Ouverte).
//
// QUALITE donne une classe par arbre, relevée de 2014 à 2019 sur les arbres de 0,705 m de tour et
// plus. Chaque arbre pèse son volume à l'hectare. Une essence trop rare dans une région prend la
// répartition de la France entière, et c'est écrit : « france ».

import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { essence, lire, lireLesArguments } from './lecture-ign.mjs';
import { CLASSES_DU_JEU, classeDuJeu, qualiteJugee, repartitionRetenue } from './qualite-ign.mjs';

const PLACETTES_MIN = 40; // comme les lois de l'état de départ
const TOUTES = 'france';

const { dossier, sortie, regionDuDepartement } = lireLesArguments('extraire-qualite-ign.mjs');

const regionDeLaPlacette = new Map();
await lire(join(dossier, 'PLACETTE.csv'), ['CAMPAGNE', 'IDP', 'VISITE', 'DEP'], (campagne, idp, visite, dep) => {
  if (visite === '1') regionDeLaPlacette.set(`${campagne}|${idp}`, regionDuDepartement.get(dep) ?? null);
});

const releves = {}; // région → essence → volumes par classe, arbres et placettes
function compter(region, nom, classe, volume, placette) {
  const releve = ((releves[region] ??= {})[nom] ??= { volumes: { Q1: 0, Q2: 0, Q3: 0, bois_industrie: 0 }, arbres: 0, placettes: new Set() });
  releve.volumes[classe] += volume;
  releve.arbres += 1;
  releve.placettes.add(placette);
}
await lire(join(dossier, 'ARBRE.csv'), ['CAMPAGNE', 'IDP', 'VEGET', 'ESPAR', 'V', 'W', 'C13', 'QUALITE'], (campagne, idp, veget, espar, v, w, c13, qualite) => {
  const placette = `${campagne}|${idp}`;
  if (qualite === '' || (veget !== '0' && veget !== '') || !qualiteJugee(Number(c13)) || !regionDeLaPlacette.has(placette)) return;
  const [nom, classe, volume] = [essence(espar), classeDuJeu(qualite), (Number(v) || 0) * (Number(w) || 0)];
  compter(TOUTES, nom, classe, volume, placette);
  const region = regionDeLaPlacette.get(placette);
  if (region !== null) compter(region, nom, classe, volume, placette);
});

// Le bois d'industrie est le « rebut » du jeu : il ne se scie pas et part avec le bois d'industrie.
function repartition({ volumes }) {
  const total = Object.values(volumes).reduce((s, x) => s + x, 0);
  return Object.fromEntries(CLASSES_DU_JEU.map((c) => [c === 'bois_industrie' ? 'rebut' : c, Number((volumes[c] / total).toFixed(4))]));
}
const essences = Object.keys(releves[TOUTES]).sort();
const [qualiteParEssence, effectifs] = [{}, {}];
for (const region of [...new Set(regionDuDepartement.values())]) {
  const retenu = (nom) => repartitionRetenue(releves[region]?.[nom]?.placettes.size ?? 0, region, TOUTES, PLACETTES_MIN);
  qualiteParEssence[region] = Object.fromEntries(essences.map((nom) => [nom, repartition(releves[retenu(nom)][nom])]));
  effectifs[region] = Object.fromEntries(essences.map((nom) => [nom, { placettes: releves[region]?.[nom]?.placettes.size ?? 0, arbres: releves[region]?.[nom]?.arbres ?? 0, loi: retenu(nom) === TOUTES ? TOUTES : 'region' }]));
}

writeFileSync(sortie, `${JSON.stringify({ source: 'IGN, inventaire forestier national, données brutes, QUALITE, campagnes 2014 à 2019 (Licence Ouverte)', effectifs, qualiteParEssence })}\n`);
for (const nom of essences) {
  const f = releves[TOUTES][nom];
  console.log(nom.padEnd(16), JSON.stringify(repartition(f)), f.placettes.size, 'placettes ;', Object.entries(effectifs).map(([r, e]) => `${r.slice(0, 4)} ${e[nom].placettes}${e[nom].loi === TOUTES ? ' (france)' : ''}`).join(', '));
}
