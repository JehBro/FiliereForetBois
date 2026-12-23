// Types de peuplement par région et par relief, comptés sur les placettes de l'IGN
// (D-0197 C7, D-0279 point 3). Même lecture que l'analyse du registre : campagnes 2014
// et suivantes, premières visites, essence dominante à 75 % du volume, structure SVER.
//
// Usage : node extraire-types-ign.mjs <dossier de l'export IGN décompressé> <fichier de sortie>
// Source : IGN, inventaire forestier national, export des données brutes (Licence Ouverte).

import { createReadStream, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline';

const PREMIERE_CAMPAGNE = 2014;
const PART_DOMINANTE = 0.75;
const DEPARTEMENTS = {
  bourgogne_franche_comte: '21 25 39 58 70 71 89 90',
  grand_est: '08 10 51 52 54 55 57 67 68 88',
  nouvelle_aquitaine: '16 17 19 23 24 33 40 47 64 79 86 87',
  auvergne_rhone_alpes: '01 03 07 15 26 38 42 43 63 69 73 74',
  occitanie: '09 11 12 30 31 32 34 46 48 65 66 81 82',
  centre_val_de_loire: '18 28 36 37 41 45',
};
const REGION = new Map(Object.entries(DEPARTEMENTS).flatMap(([region, liste]) => liste.split(' ').map((d) => [d, region])));
const ESSENCES = { '02': 'chenes', '03': 'chenes', '05': 'chenes', 19: 'peuplier', 51: 'pin_maritime', 64: 'douglas' };
const PREMIER_CODE_RESINEUX = 51;

function groupe(espar) {
  if (ESSENCES[espar]) return ESSENCES[espar];
  const code = Number.parseInt(espar.slice(0, 2).replace(/\D/g, ''), 10);
  return code >= PREMIER_CODE_RESINEUX ? 'autres_resineux' : 'autres_feuillus';
}
const estResineux = (g) => g === 'pin_maritime' || g === 'douglas' || g === 'autres_resineux';

// D-0281 point 1 : classes de pente de débusquage, sous 15 %, 15 à 30 %, au-delà.
function relief(pentexp) {
  if (pentexp === '') return null;
  const classe = Number(pentexp);
  if (Number.isNaN(classe)) return null;
  if (classe < 1) return 'plaine';
  return classe < 2 ? 'colline' : 'montagne';
}

// Les types de D-0003, D-0107 et D-0095 ; null hors typologie (résineux en structure basse).
function typeDePeuplement(volumes, sver) {
  const total = [...volumes.values()].reduce((s, v) => s + v, 0);
  const [dominant, volume] = [...volumes.entries()].sort((a, b) => b[1] - a[1])[0];
  const pur = volume >= PART_DOMINANTE * total;
  const resineux = estResineux(dominant);
  if (sver === '3') return resineux ? null : '6';
  if (sver === '4') return resineux ? '5' : '3';
  if (pur && dominant === 'peuplier') return '7';
  if (pur && dominant === 'chenes') return '1';
  if (!resineux) return '2';
  return pur && (dominant === 'douglas' || dominant === 'pin_maritime') ? '4' : '5';
}

async function lire(chemin, colonnes, traiter) {
  let rangs = null;
  for await (const ligne of createInterface({ input: createReadStream(chemin, 'utf8') })) {
    const champs = ligne.replace(/^\uFEFF/, '').split(';');
    if (rangs === null) {
      rangs = colonnes.map((c) => champs.indexOf(c));
      if (rangs.includes(-1)) throw new Error(`${chemin} : colonne manquante parmi ${colonnes}`);
      continue;
    }
    traiter(...rangs.map((r) => champs[r]));
  }
}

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
