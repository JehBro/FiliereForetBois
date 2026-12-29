// Lois de l'état de départ d'une unité de gestion, par région et par type de peuplement
// (D-0042, D-0188 : l'état se tire dans les distributions IGN du type, il n'est jamais
// copié d'une placette).
//
// Usage : node extraire-etats-ign.mjs <dossier de l'export IGN décompressé> <fichier de sortie> [regions | landes]
// Source : IGN, inventaire forestier national, export des données brutes (Licence Ouverte).
//
// Une loi est mesurée sur les placettes de la région (D-0279 point 3). Quand elles sont
// trop peu nombreuses, elle l'est sur toute la France, et c'est écrit : « france ».

import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { groupe, lire, lireLesArguments, PERIMETRES, relief, typeDePeuplement } from './lecture-ign.mjs';

const EFFECTIF_MIN = 40; // en dessous, une série de déciles n'a plus de sens
const TOUTES = 'france';
const DERNIERE_CAMPAGNE_AVEC_QUALITE = 2013; // Q1, Q2, Q3 et rebut ne sont plus relevés ensuite
const PAS_DE_REPERE_ANS = 10;
const ARBRES_MIN_PAR_REPERE = 40;
const CLASSES_CM = [10, 20, 30, 40, 50, 60, 70];
const ANNEES_PAR_TRANCHE = 20;
const AGE_MAX_DES_TRANCHES = 140;
const M3_PAR_TRANCHE = 50; // assez fin pour que les diamètres suivent le capital
const CAPITAL_MAX_DES_TRANCHES = 400;
const VOLUME_MIN_M3_HA = 1; // comme diametres.py du registre
const COMPAGNES_MAX = 2;
// Classes de PENTEXP (pente de débusquage) : pente la plus faible de chacune, en %.
const PENTE_MIN_PCT = { 0: 0, 1: 15, 2: 30, 3: 45, 4: 60, 5: 100 };

// Âge total = âge à 1,30 m + décalage : celui qui a servi à caler les courbes du jeu
// (D-0109, calage_croissance.py). Un autre décalage ne serait plus cohérent avec elles.
const DECALAGE_AGE_ANS = { 1: 6, 2: 5, 4: 4, 5: 8, 6: 2, 7: 1 };

// Essences du jeu : celles que nomme le fichier de paramètres, le reste par groupe.
const ESSENCES = {
  '02': 'chene_pedoncule', '03': 'chene_rouvre', '05': 'chene_pubescent', '09': 'hetre', 10: 'chataignier', 11: 'charme',
  19: 'peuplier', 51: 'pin_maritime', 52: 'pin_sylvestre', 61: 'sapin', 62: 'epicea', 63: 'meleze', 64: 'douglas',
};
function essence(espar) {
  if (ESSENCES[espar]) return ESSENCES[espar];
  if (espar.startsWith('17')) return 'frene';
  if (espar.startsWith('53')) return 'pin_laricio';
  const g = groupe(espar);
  if (g !== 'autres_resineux') return 'autres_feuillus';
  return /^5[4-9]/.test(espar) ? 'autres_pins' : 'autres_resineux';
}

// D-0292 P8 : la classe porte le nom de son centre ; la classe 20 va de 15 à 25 cm.
const classeDeDiametre = (cm) => Math.min(CLASSES_CM.length - 1, Math.max(0, Math.floor((cm + 5) / 10) - 1));
// EXPO : azimut en grades de la plus grande pente. Secteurs de 45°, nommés par leur milieu ;
// les limites d'un secteur tombent ainsi sur 225° et 315°, les bornes de l'ouest (D-0291).
const secteurDExposition = (grades) => Math.floor(((Number(grades) * 0.9) % 360) / 45) * 45 + 22;
const mediane = (valeurs) => quantile([...valeurs].sort((a, b) => a - b), 0.5);
function quantile(triees, q) {
  const position = (triees.length - 1) * q;
  const bas = Math.floor(position);
  return triees[bas] + (position - bas) * (triees[Math.min(bas + 1, triees.length - 1)] - triees[bas]);
}
// Onze points : 2,5 %, les neuf déciles, 97,5 %. Les extrêmes isolés sont laissés de côté.
function points(valeurs, decimales) {
  const triees = [...valeurs].sort((a, b) => a - b);
  return [0.025, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 0.975].map((q) => Number(quantile(triees, q).toFixed(decimales)));
}
function parts(comptes) {
  const total = Object.values(comptes).reduce((s, n) => s + n, 0);
  return Object.fromEntries(
    Object.entries(comptes)
      .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))
      .map(([cle, n]) => [cle, Number((n / total).toFixed(4))])
      .filter(([, part]) => part > 0),
  );
}
const ajouter = (comptes, cle, n = 1) => (comptes[cle] = (comptes[cle] ?? 0) + n);

// Courbe du volume sur pied du jeu (D-0109), pour les types trop rares pour être découpés par âge.
const COURBES = JSON.parse(readFileSync(new URL('../../parametres/parametres-foretbois.json', import.meta.url), 'utf8')).entrees.find((e) => e.nom === 'courbe_sur_pied').valeur;
function volumeDeLaCourbe(type, ageAns) {
  const { A, k, c } = Object.entries(COURBES).find(([nom]) => nom.startsWith(`${type} `))[1];
  return A * (1 - Math.exp(-k * ageAns)) ** c;
}

const { dossier, sortie, perimetre, regionDuDepartement } = lireLesArguments('extraire-etats-ign.mjs');

// 1. Une ligne par placette.
const placettes = new Map();
const pourLaQualite = new Set();
await lire(join(dossier, 'PLACETTE.csv'), ['CAMPAGNE', 'IDP', 'VISITE', 'DEP', 'PENTEXP', 'SVER', 'SFO', 'PORTANCE', 'ASPERITE', 'ITI'], (campagne, idp, visite, dep, pentexp, structureActuelle, structureAncienne, portance, asperite, itineraire) => {
  if (visite !== '1') return;
  if (Number(campagne) <= DERNIERE_CAMPAGNE_AVEC_QUALITE) pourLaQualite.add(`${campagne}|${idp}`);
  const sver = perimetre.structure(structureActuelle, structureAncienne);
  if (!perimetre.garde(Number(campagne)) || sver === null) return;
  const region = regionDuDepartement.get(dep) ?? null; // hors des six régions : sert aux lois « france »
  placettes.set(`${campagne}|${idp}`, {
    region, sver, portance, asperite, itineraire, relief: relief(pentexp), penteMinPct: PENTE_MIN_PCT[pentexp] ?? null, groupes: new Map(), essences: new Map(), classes: CLASSES_CM.map(() => 0),
    ages: [], dates: [], surfaceTerriere: 0, tiges: 0, gainM3: 0, volumeDuGain: 0, sol: null, exposition: null,
  });
});
const qualite = {};
await lire(join(dossier, 'ARBRE.csv'), ['CAMPAGNE', 'IDP', 'VEGET', 'ESPAR', 'V', 'W', 'C13', 'AGE13', 'HTOT', 'IR5', 'Q1', 'Q2', 'Q3', 'R'], (campagne, idp, veget, espar, v, w, c13, age13, htot, ir5, q1, q2, q3, r) => {
  if (veget !== '0' && veget !== '') return;
  const poids = Number(w) || 0;
  const volume = (Number(v) || 0) * poids;
  const e = essence(espar);
  // D-0081 : répartition initiale de la qualité par essence.
  if (q1 !== '' && pourLaQualite.has(`${campagne}|${idp}`)) {
    qualite[e] ??= [0, 0, 0, 0];
    [q1, q2, q3, r].forEach((x, k) => (qualite[e][k] += Number(x) * volume));
  }
  const p = placettes.get(`${campagne}|${idp}`);
  if (p === undefined || c13 === '') return;
  const diametreCm = (Number(c13) / Math.PI) * 100;
  p.groupes.set(groupe(espar), (p.groupes.get(groupe(espar)) ?? 0) + volume);
  p.essences.set(e, (p.essences.get(e) ?? 0) + volume);
  p.classes[classeDeDiametre(diametreCm)] += volume;
  p.surfaceTerriere += poids * diametreCm * diametreCm;
  p.tiges += poids;
  if (age13 !== '') {
    p.ages.push(Number(age13));
    if (Number(htot) > 0) p.dates.push({ age: Number(age13), hauteur: Number(htot) });
  }
  // Accroissement en volume des cinq dernières années, comme volumes_par_age.py du registre.
  const rayon5M = Number(ir5);
  if (ir5 !== '' && rayon5M > 0 && Number(c13) / Math.PI > 2 * rayon5M) {
    const d = Number(c13) / Math.PI;
    p.gainM3 += (volume * ((d / (d - 2 * rayon5M)) ** 2.5 - 1)) / 5;
    p.volumeDuGain += volume;
  }
});
await lire(join(dossier, 'ECOLOGIE.csv'), ['CAMPAGNE', 'IDP', 'PROF2', 'PGLEY', 'PPSEUDO', 'EXPO', 'PENT2'], (campagne, idp, prof2, pgley, ppseudo, expo, pent2) => {
  const p = placettes.get(`${campagne}|${idp}`);
  if (p !== undefined) {
    p.relief ??= relief(perimetre.penteParDefaut(pent2));
    p.penteMinPct ??= PENTE_MIN_PCT[perimetre.penteParDefaut(pent2)] ?? null;
  }
  // Sans exposition relevée : terrain sans pente.
  if (p !== undefined) p.exposition = expo === '' ? 'X' : secteurDExposition(expo);
  if (p !== undefined && prof2 !== '') p.sol = [prof2, pgley === '' ? 'X' : pgley, ppseudo === '' ? 'X' : ppseudo].join('|');
});

// 2. Type, tranche, essences de chaque placette.
const retenues = [];
for (const p of placettes.values()) {
  const volume = [...p.groupes.values()].reduce((s, x) => s + x, 0);
  if (volume < VOLUME_MIN_M3_HA) continue;
  p.type = typeDePeuplement(p.groupes, p.sver);
  if (p.type === null) continue;
  p.volume = volume;
  p.irregulier = p.sver === '4';
  if (!p.irregulier && p.ages.length === 0) continue; // sans âge, un peuplement régulier ne se situe pas sur sa courbe
  p.loi = p.type + (p.irregulier ? 'i' : 'r');
  p.age = p.irregulier ? null : mediane(p.ages) + DECALAGE_AGE_ANS[p.type];
  p.tranche = p.irregulier
    ? Math.min(Math.floor(volume / M3_PAR_TRANCHE) * M3_PAR_TRANCHE, CAPITAL_MAX_DES_TRANCHES)
    : Math.min(Math.floor(p.age / ANNEES_PAR_TRANCHE) * ANNEES_PAR_TRANCHE, AGE_MAX_DES_TRANCHES);
  p.dg = Math.sqrt(p.surfaceTerriere / p.tiges);
  p.rangEssences = [...p.essences.entries()].filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
  retenues.push(p);
}

// 3. Fertilité (D-0176, I-0036 §3) : hauteur des arbres datés, rapportée à la hauteur
// médiane des arbres datés du même type au même âge. 1 = fertilité médiane du type.
const repereDeLArbre = (loi, age) => `${loi}|${Math.floor(age / PAS_DE_REPERE_ANS)}`;
const hauteursDuRepere = {};
for (const p of retenues) for (const a of p.dates) (hauteursDuRepere[repereDeLArbre(p.loi, a.age)] ??= []).push(a.hauteur);
const hauteurMediane = {};
for (const [cle, hauteurs] of Object.entries(hauteursDuRepere)) if (hauteurs.length >= ARBRES_MIN_PAR_REPERE) hauteurMediane[cle] = mediane(hauteurs);
for (const p of retenues) {
  const rapports = p.dates.map((a) => a.hauteur / hauteurMediane[repereDeLArbre(p.loi, a.age)]).filter((x) => x > 0);
  p.indice = rapports.length === 0 ? null : mediane(rapports);
}

// Hauteur médiane en mètres, repère que l'indice de fertilité multiplie : par dizaine d'années
// d'âge total en régulier, par tranche de capital en irrégulier. Sert à la tempête (D-0230 T3).
const hauteursParTranche = {};
for (const p of retenues) {
  const tranche = p.irregulier ? p.tranche : Math.floor(p.age / PAS_DE_REPERE_ANS) * PAS_DE_REPERE_ANS;
  for (const { hauteur } of p.dates) ((hauteursParTranche[p.loi] ??= {})[tranche] ??= []).push(hauteur);
}
const hauteurMedianeM = Object.fromEntries(Object.entries(hauteursParTranche).sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([loi, tranches]) =>
  [loi, Object.entries(tranches).filter(([, h]) => h.length >= ARBRES_MIN_PAR_REPERE).map(([debut, h]) => [Number(debut), Number(mediane(h).toFixed(1))])]));

// 4. Les lois. `parRegion` prend la région si elle a assez de placettes, sinon toute la France.
const regions = Object.keys(perimetre.departements);
const lesLois = [...new Set(retenues.map((p) => p.loi))].sort();
const groupees = {};
for (const p of retenues) for (const r of p.region === null ? [TOUTES] : [p.region, TOUTES]) ((groupees[r] ??= {})[p.loi] ??= []).push(p);
function parRegion(region, loi, garde, calculer) {
  for (const r of [region, TOUTES]) {
    const choisies = (groupees[r]?.[loi] ?? []).filter(garde);
    if (choisies.length >= EFFECTIF_MIN || r === TOUTES) return choisies.length === 0 ? null : { mesureSur: r === TOUTES ? TOUTES : 'region', n: choisies.length, ...calculer(choisies) };
  }
}
const classeDeFertilite = (loi) => {
  const indices = groupees[TOUTES][loi].filter((p) => p.indice !== null).map((p) => p.indice).sort((a, b) => a - b);
  const [bas, haut] = [quantile(indices, 1 / 3), quantile(indices, 2 / 3)];
  return (indice) => (indice < bas ? 'faible' : indice < haut ? 'moyenne' : 'bonne');
};

const sortieRegions = {};
for (const region of regions) {
  const lois = {};
  for (const loi of lesLois) {
    const classe = classeDeFertilite(loi);
    const irregulier = loi.endsWith('i');
    const toutes = () => true;
    const avecIndice = (p) => p.indice !== null;
    // Une tranche compte si elle a assez de placettes ; les autres rejoignent la précédente.
    const tranchesAvec = (garde) => {
      const gardees = [...new Set(groupees[TOUTES][loi].map((p) => p.tranche))].sort((a, b) => a - b)
        .filter((t) => groupees[TOUTES][loi].filter((p) => p.tranche === t && garde(p)).length >= EFFECTIF_MIN);
      return gardees.length === 0 ? [0] : gardees;
    };
    const tranches = tranchesAvec(avecIndice);
    const decoupable = groupees[TOUTES][loi].filter(avecIndice).length >= 3 * EFFECTIF_MIN;
    const tranchesDeDiametre = tranchesAvec(toutes);
    const trancheParmi = (liste, p) => liste.filter((t) => t <= p.tranche).pop() ?? liste[0];
    const trancheDe = (p) => trancheParmi(tranches, p);
    const l = {
      // Repères de contrôle : le tirage n'y touche pas, les tests y comparent son résultat.
      controle: parRegion(region, loi, toutes, (ps) => ({
        volumeMoyenM3Ha: Number((ps.reduce((s, p) => s + p.volume, 0) / ps.length).toFixed(1)),
        volumeMedianM3Ha: Number(mediane(ps.map((p) => p.volume)).toFixed(1)),
        partDuVolumeParClasse: CLASSES_CM.map((_, c) => Number((ps.reduce((s, p) => s + p.classes[c], 0) / ps.reduce((s, p) => s + p.volume, 0)).toFixed(3))),
      })),
      fertilite: parRegion(region, loi, avecIndice, (ps) => ({ points: points(ps.map((p) => p.indice), 3) })),
      ...(irregulier
        ? {}
        : { ageAns: parRegion(region, loi, toutes, (ps) => ({ points: points(ps.map((p) => p.age), 1) })) }),
      // Volume sur pied : selon la fertilité, et selon la tranche d'âge en régulier. Un type
      // trop rare (peupleraie) donne à la place son rapport à la courbe du jeu.
      ...(decoupable ? {} : { volumeSurCourbe: parRegion(region, loi, toutes, (ps) => ({ points: points(ps.map((p) => p.volume / volumeDeLaCourbe(p.type, p.age)), 3) })) }),
      volumeM3Ha: !decoupable ? {} : Object.fromEntries((irregulier ? [0] : tranches).map((t) => [t, Object.fromEntries(['faible', 'moyenne', 'bonne'].map((f) => [f,
        parRegion(region, loi, (p) => avecIndice(p) && classe(p.indice) === f && (irregulier || trancheDe(p) === t), (ps) => ({ points: points(ps.map((p) => p.volume), 1) }))]))])),
      bornesDeFertilite: (() => {
        const indices = groupees[TOUTES][loi].filter(avecIndice).map((p) => p.indice).sort((a, b) => a - b);
        return [1 / 3, 2 / 3].map((q) => Number(quantile(indices, q).toFixed(3)));
      })(),
      // Diamètres : part du volume par classe, pour les peuplements à petits, moyens et
      // gros bois de la tranche (tiers du diamètre quadratique moyen).
      diametres: Object.fromEntries(tranchesDeDiametre.map((t) => {
        const bornes = [1 / 3, 2 / 3].map((q) => quantile(groupees[TOUTES][loi].filter((p) => trancheParmi(tranchesDeDiametre, p) === t).map((p) => p.dg).sort((a, b) => a - b), q));
        const tiers = (p) => (p.dg < bornes[0] ? 0 : p.dg < bornes[1] ? 1 : 2);
        // Dans une même tranche, les peuplements peu fournis ont aussi les plus petits bois :
        // la part des tiers de diamètre se mesure donc par tiers de volume.
        const volumes = groupees[TOUTES][loi].filter((p) => trancheParmi(tranchesDeDiametre, p) === t).map((p) => p.volume).sort((a, b) => a - b);
        const bornesDeVolume = [1 / 3, 2 / 3].map((q) => Number(quantile(volumes, q).toFixed(1)));
        const tiersDeVolume = (p) => (p.volume < bornesDeVolume[0] ? 0 : p.volume < bornesDeVolume[1] ? 1 : 2);
        return [t, {
          bornesDeVolume,
          partDesTiers: [0, 1, 2].map((v) => parRegion(region, loi, (p) => trancheParmi(tranchesDeDiametre, p) === t && tiersDeVolume(p) === v, (ps) => ({
            tiers: [0, 1, 2].map((k) => Number((ps.filter((p) => tiers(p) === k).length / ps.length).toFixed(3))),
          })).tiers),
          partsParClasse: [0, 1, 2].map((k) => {
            const dansCeTiers = (p) => trancheParmi(tranchesDeDiametre, p) === t && tiers(p) === k;
            return parRegion(region, loi, dansCeTiers, (ps) => ({
              parts: CLASSES_CM.map((_, c) => Number((ps.reduce((s, p) => s + p.classes[c], 0) / ps.reduce((s, p) => s + p.volume, 0)).toFixed(4))),
            })).parts;
          }),
        }];
      })),
      essencePrincipale: parRegion(region, loi, toutes, (ps) => {
        const comptes = {};
        for (const p of ps) ajouter(comptes, p.rangEssences[0][0]);
        return { parts: parts(comptes) };
      }),
    };
    // Part de l'essence principale et compagnes, selon l'essence principale.
    l.melange = Object.fromEntries(Object.keys(l.essencePrincipale.parts).map((e) => {
      const garde = (p) => p.rangEssences[0][0] === e;
      return [e, parRegion(region, loi, garde, (ps) => {
        const compagnes = {};
        for (const p of ps) for (const [c, v] of p.rangEssences.slice(1, 1 + COMPAGNES_MAX)) ajouter(compagnes, c, v / p.volume);
        // Quand il y a plus de deux essences : part de la deuxième dans ce que laisse la première.
        const melangees = ps.filter((p) => p.rangEssences.length > 1);
        const partDeuxieme = melangees.map((p) => p.rangEssences[1][1] / (p.volume - p.rangEssences[0][1]));
        return { ...(melangees.length === 0 ? {} : { partDeuxieme: points(partDeuxieme, 3) }), partPrincipale: points(ps.map((p) => p.rangEssences[0][1] / p.volume), 3), compagnes: Object.keys(compagnes).length === 0 ? {} : parts(compagnes) };
      })];
    }));
    lois[loi] = l;
  }
  const irreguliersDuType5 = groupees[region]['5i']?.length ?? 0;
  const relevesDuSol = {};
  const terrain = {};
  const penteMinPct = {};
  const expositionDegres = {};
  for (const r of ['plaine', 'colline', 'montagne']) {
    const duRelief = retenues.filter((p) => p.relief === r);
    const deLaRegion = duRelief.filter((p) => p.region === region);
    // Un petit territoire n'a presque pas de pentes : elles se lisent alors sur toute la France.
    const ps = perimetre === PERIMETRES.regions || deLaRegion.length >= EFFECTIF_MIN ? deLaRegion : duRelief;
    const sols = {};
    const terrains = {};
    const pentes = {};
    const expositions = {};
    for (const p of ps) {
      if (p.sol !== null) ajouter(sols, p.sol);
      ajouter(pentes, p.penteMinPct);
      if (p.exposition !== null) ajouter(expositions, p.exposition);
      if (['0', '1', '2'].includes(p.portance) && ['0', '1', '2'].includes(p.asperite) && ['0', '1', '2', '3'].includes(p.itineraire)) ajouter(terrains, `${p.portance}|${p.asperite}|${p.itineraire}`);
    }
    relevesDuSol[r] = sols;
    terrain[r] = terrains;
    penteMinPct[r] = pentes;
    expositionDegres[r] = expositions;
  }
  sortieRegions[region] = {
    partIrreguliereDuType5: Number((irreguliersDuType5 / (irreguliersDuType5 + groupees[region]['5r'].length)).toFixed(3)),
    lois,
    sol: relevesDuSol,
    terrain,
    penteMinPct,
    expositionDegres,
  };
}

// 5. Mesure pour la remontée R-18 : de combien l'accroissement en volume suit-il l'indice
// de hauteur ? Pente de ln(accroissement / médiane du repère) sur ln(indice).
// Repère : l'âge en régulier, la tranche de capital en irrégulier.
const repere = (p) => (p.irregulier ? p.tranche : Math.floor(p.age / PAS_DE_REPERE_ANS));
const gains = {};
const avecGain = retenues.filter((p) => p.indice !== null && p.volumeDuGain > 0.5 * p.volume);
for (const p of avecGain) (gains[`${p.loi}|${repere(p)}`] ??= []).push((p.gainM3 / p.volumeDuGain) * p.volume);
const exposants = {};
for (const loi of lesLois) {
  const xy = avecGain.filter((p) => p.loi === loi && gains[`${loi}|${repere(p)}`].length >= EFFECTIF_MIN)
    .map((p) => [Math.log(p.indice), Math.log(((p.gainM3 / p.volumeDuGain) * p.volume) / mediane(gains[`${loi}|${repere(p)}`]))]);
  if (xy.length < EFFECTIF_MIN) continue;
  const [mx, my] = [0, 1].map((k) => xy.reduce((s, v) => s + v[k], 0) / xy.length);
  const sxy = xy.reduce((s, [x, y]) => s + (x - mx) * (y - my), 0);
  const sxx = xy.reduce((s, [x]) => s + (x - mx) ** 2, 0);
  const syy = xy.reduce((s, [, y]) => s + (y - my) ** 2, 0);
  exposants[loi] = { n: xy.length, pente: Number((sxy / sxx).toFixed(2)), r2: Number(((sxy * sxy) / (sxx * syy)).toFixed(2)) };
}
console.log('Pente de l’accroissement sur l’indice de hauteur :', JSON.stringify(exposants));
const ecartees = [...placettes.values()].filter((p) => p.type && !p.irregulier && p.ages.length === 0).length;
console.log(`${retenues.length} placettes retenues, ${ecartees} régulières sans âge écartées`);

writeFileSync(sortie, `${JSON.stringify({
  source: `IGN, inventaire forestier national, données brutes, ${perimetre.campagnes} (Licence Ouverte)`,
  classesDeDiametreCm: CLASSES_CM,
  qualiteParEssence: Object.fromEntries(Object.entries(qualite).sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([e, q]) => {
    const total = q.reduce((s, x) => s + x, 0);
    return [e, Object.fromEntries(['Q1', 'Q2', 'Q3', 'rebut'].map((c, k) => [c, Number((q[k] / total).toFixed(4))]))];
  })),
  hauteurMedianeM,
  regions: sortieRegions,
})}\n`);
