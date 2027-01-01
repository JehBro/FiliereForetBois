// Lecture de l'export de l'inventaire forestier de l'IGN, commune aux scripts extraire-*.
// Même lecture que l'analyse du registre : campagnes 2014 et suivantes, premières
// visites, essence dominante à 75 % du volume, structure SVER. Un territoire de scénario
// a sa propre fenêtre de campagnes et ses placettes (D-0175, D-0381).

import { createReadStream } from 'node:fs';
import { createInterface } from 'node:readline';

const PART_DOMINANTE = 0.75;
const DEPARTEMENTS = {
  bourgogne_franche_comte: '21 25 39 58 70 71 89 90',
  grand_est: '08 10 51 52 54 55 57 67 68 88',
  nouvelle_aquitaine: '16 17 19 23 24 33 40 47 64 79 86 87',
  auvergne_rhone_alpes: '01 03 07 15 26 38 42 43 63 69 73 74',
  occitanie: '09 11 12 30 31 32 34 46 48 65 66 81 82',
  centre_val_de_loire: '18 28 36 37 41 45',
};

const STRUCTURES_ACTUELLES = ['2', '3', '4', '5', '6'];
// Avant 2014, l'IGN relevait SFO au lieu de SVER. Choix du développeur : futaie régulière et
// mélange de futaie et de taillis se lisent comme une futaie régulière haute.
const STRUCTURE_AVANT_2014 = { 1: '6', 2: '4', 3: '5', 4: '3' };

// La classe de pente de débusquage n'est relevée que depuis 2008 : avant, la pente de la placette
// en tient lieu, avec les mêmes bornes.
const BORNES_DE_PENTE_PCT = [15, 30, 45, 60, 100];
const classeDePente = (pentePct) => (pentePct === '' ? '' : String(BORNES_DE_PENTE_PCT.filter((borne) => Number(pentePct) >= borne).length));

export const PERIMETRES = {
  regions: {
    departements: DEPARTEMENTS,
    campagnes: 'campagnes 2014 et suivantes',
    garde: (campagne) => campagne >= 2014,
    structure: (sver) => (STRUCTURES_ACTUELLES.includes(sver) ? sver : null),
    penteParDefaut: () => '',
  },
  // D-0175, D-0212 : placettes relevées avant la tempête Klaus, dans les trois départements des Landes de Gascogne.
  landes: {
    departements: { landes: '33 40 47' },
    campagnes: 'campagnes 2005 à 2008',
    garde: (campagne) => campagne <= 2008,
    structure: (_, sfo) => STRUCTURE_AVANT_2014[sfo] ?? null,
    penteParDefaut: classeDePente,
  },
  // D-0381 P1 : placettes proches du territoire de « Scolytes dans l'Est », relevées avant la crise.
  vosges: {
    departements: { vosges: '54 57 67 68 88' },
    campagnes: 'campagnes 2005 à 2017, à moins de 24 km du centre du territoire',
    garde: (campagne) => campagne <= 2017,
    structure: (sver, sfo) => (STRUCTURES_ACTUELLES.includes(sver) ? sver : (STRUCTURE_AVANT_2014[sfo] ?? null)),
    penteParDefaut: classeDePente,
    // Centre de la carte extraite par extraire-territoire-ign.py, en Lambert 93.
    autour: { x: 993_425, y: 6_799_800, rayonM: 24_000 },
  },
  // D-0175 : tout le pourtour méditerranéen, sur toute la période.
  corbieres: {
    departements: { corbieres: '11 66 34 30 13' },
    campagnes: 'campagnes 2005 et suivantes',
    garde: () => true,
    structure: (sver, sfo) => (STRUCTURES_ACTUELLES.includes(sver) ? sver : (STRUCTURE_AVANT_2014[sfo] ?? null)),
    penteParDefaut: classeDePente,
    // D-0289 P8 : pin d'Alep et pin parasol se lisent comme du pin maritime, chêne vert comme du chêne pubescent.
    rattachements: { '57A': '51', 55: '51', '06': '05' },
  },
};

// Les arguments communs aux scripts : dossier de l'export, fichier de sortie, périmètre.
export function lireLesArguments(script) {
  const [dossier, sortie, nom = 'regions'] = process.argv.slice(2);
  const perimetre = PERIMETRES[nom];
  if (!dossier || !sortie || perimetre === undefined) {
    console.error(`usage : node ${script} <dossier de l’export IGN> <fichier de sortie> [${Object.keys(PERIMETRES).join(' | ')}]`);
    process.exit(2);
  }
  const regionDuDepartement = new Map(Object.entries(perimetre.departements).flatMap(([region, liste]) => liste.split(' ').map((d) => [d, region])));
  const { autour } = perimetre;
  const dansLaZone = (x, y) => autour === undefined || (Number(x) - autour.x) ** 2 + (Number(y) - autour.y) ** 2 < autour.rayonM ** 2;
  // La région d'une placette ; undefined hors du périmètre.
  const regionDe = (departement, x, y) => (dansLaZone(x, y) ? regionDuDepartement.get(departement) : undefined);
  const espece = (espar) => perimetre.rattachements?.[espar] ?? espar;
  return { dossier, sortie, perimetre, regionDuDepartement, regionDe, espece };
}
const ESSENCES = { '02': 'chenes', '03': 'chenes', '05': 'chenes', 19: 'peuplier', 51: 'pin_maritime', 64: 'douglas' };
const PREMIER_CODE_RESINEUX = 51;

export function groupe(espar) {
  if (ESSENCES[espar]) return ESSENCES[espar];
  const code = Number.parseInt(espar.slice(0, 2).replace(/\D/g, ''), 10);
  return code >= PREMIER_CODE_RESINEUX ? 'autres_resineux' : 'autres_feuillus';
}
const estResineux = (g) => g === 'pin_maritime' || g === 'douglas' || g === 'autres_resineux';

// L’essence du jeu.
const ESSENCES_DU_JEU = {
  '02': 'chene_pedoncule', '03': 'chene_rouvre', '05': 'chene_pubescent', '09': 'hetre', 10: 'chataignier', 11: 'charme',
  19: 'peuplier', 51: 'pin_maritime', 52: 'pin_sylvestre', 61: 'sapin', 62: 'epicea', 63: 'meleze', 64: 'douglas',
};
export function essence(espar) {
  if (ESSENCES_DU_JEU[espar]) return ESSENCES_DU_JEU[espar];
  if (espar.startsWith('17')) return 'frene';
  if (espar.startsWith('53')) return 'pin_laricio';
  const g = groupe(espar);
  if (g !== 'autres_resineux') return 'autres_feuillus';
  return /^5[4-9]/.test(espar) ? 'autres_pins' : 'autres_resineux';
}

// D-0281 point 1 : classes de pente de débusquage, sous 15 %, 15 à 30 %, au-delà.
export function relief(pentexp) {
  if (pentexp === '') return null;
  const classe = Number(pentexp);
  if (Number.isNaN(classe)) return null;
  if (classe < 1) return 'plaine';
  return classe < 2 ? 'colline' : 'montagne';
}

// Les types de D-0003, D-0107 et D-0095 ; null hors typologie (résineux en structure basse).
export function typeDePeuplement(volumes, sver) {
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

export async function lire(chemin, colonnes, traiter) {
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
