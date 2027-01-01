// La croissance des plantations résineuses mesurée sur les placettes de l'IGN, à côté de celle que le jeu
// leur donne (D-0383 P6, D-0386 P1), et la courbe qui rendrait la mesure après 45 ans.
//
// Usage : node mesurer-plantations-resineuses.mjs <dossier de l'export IGN décompressé>
// Source : IGN, inventaire forestier national, export des données brutes (Licence Ouverte).
//
// Futaies régulières où l'essence fait au moins 75 % du volume, toute la France, campagnes 2005 et
// suivantes. Mêmes calculs que extraire-etats-ign.mjs pour l'âge, la fertilité et l'accroissement.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { groupe, lire, PERIMETRES, typeDePeuplement } from './lecture-ign.mjs';

const ESSENCES = { '57A': 'pin d’Alep', 51: 'pin maritime', 64: 'douglas' };
const PART_DOMINANTE = 0.75;
const TYPE = '4';
const DECALAGE_AGE_ANS = 4; // comme extraire-etats-ign.mjs
const TRANCHES_ANS = [[0, 30], [30, 45], [45, 60], [60, 80], [80, Infinity]];
const ARBRES_MIN_PAR_REPERE = 40;
const AGE_CORRIGE_ANS = 45;
const AGE_MAX_ANS = 120;
const PAS_DES_REPERES_ANS = 5;

const dossier = process.argv[2];
if (!dossier) {
  console.error('usage : node mesurer-plantations-resineuses.mjs <dossier de l’export IGN>');
  process.exit(2);
}
const { structure, rattachements } = PERIMETRES.corbieres;
const mediane = (valeurs) => [...valeurs].sort((a, b) => a - b)[Math.floor(valeurs.length / 2)];

// Les lois du jeu pour ce type de peuplement.
const { entrees } = JSON.parse(readFileSync(new URL('../../parametres/parametres-foretbois.json', import.meta.url), 'utf8'));
const parametre = (nom) => entrees.find((e) => e.nom === nom).valeur;
const duType = (nom) => Object.entries(parametre(nom)).find(([cle]) => cle.startsWith(`${TYPE} `))[1];
const courbe = ({ A, k, c }, age) => A * (1 - Math.exp(-k * Math.max(0, age))) ** c;
const [surPied, production, facteurMax, exposant] = ['courbe_sur_pied', 'courbe_production_totale', 'facteur_densite_max', 'exposant_fertilite'].map(duType);
const [sousDensite, optimum, gain] = ['seuil_sous_densite', 'densite_optimale', 'gain_densite_optimale'].map(parametre);

// D-0199, comme facteurDensite dans noyau/src/foret/croissance.ts.
function facteurDeDensite(densite) {
  const seuil = sousDensite / facteurMax;
  if (densite < seuil) return densite / seuil;
  if (densite <= optimum) return 1 + ((gain - 1) * (densite - seuil)) / (optimum - seuil);
  return densite >= 1 ? 1 : gain + ((1 - gain) * (densite - optimum)) / (1 - optimum);
}
const accroissementDuJeu = ({ age, volume, indice }, totale = production) =>
  (courbe(totale, age + 0.5) - courbe(totale, age - 0.5)) * facteurDeDensite(volume / (courbe(surPied, age) * facteurMax)) * indice ** exposant;

const placettes = new Map();
await lire(join(dossier, 'PLACETTE.csv'), ['CAMPAGNE', 'IDP', 'VISITE', 'SVER', 'SFO'], (campagne, idp, visite, actuelle, ancienne) => {
  const sver = structure(actuelle, ancienne);
  if (visite === '1' && sver !== null) placettes.set(`${campagne}|${idp}`, { sver, groupes: new Map(), essences: {}, volume: 0, dates: [], ages: [], gainM3: 0, volumeDuGain: 0 });
});
await lire(join(dossier, 'ARBRE.csv'), ['CAMPAGNE', 'IDP', 'VEGET', 'ESPAR', 'V', 'W', 'C13', 'AGE13', 'HTOT', 'IR5'], (campagne, idp, veget, espar, v, w, c13, age13, htot, ir5) => {
  const p = placettes.get(`${campagne}|${idp}`);
  if (p === undefined || c13 === '' || (veget !== '0' && veget !== '')) return;
  const volume = (Number(v) || 0) * (Number(w) || 0);
  const g = groupe(rattachements[espar] ?? espar);
  p.groupes.set(g, (p.groupes.get(g) ?? 0) + volume);
  p.essences[espar] = (p.essences[espar] ?? 0) + volume;
  p.volume += volume;
  if (age13 !== '') {
    p.ages.push(Number(age13));
    if (Number(htot) > 0) p.dates.push({ age: Number(age13), hauteur: Number(htot) });
  }
  const [diametre, rayon5] = [Number(c13) / Math.PI, Number(ir5)];
  if (rayon5 > 0 && diametre > 2 * rayon5) {
    p.gainM3 += (volume * ((diametre / (diametre - 2 * rayon5)) ** 2.5 - 1)) / 5;
    p.volumeDuGain += volume;
  }
});
const retenues = [...placettes.values()].filter((p) => p.volume >= 1 && p.sver !== '4' && p.ages.length > 0 && typeDePeuplement(p.groupes, p.sver) === TYPE);

// Fertilité : la hauteur, rapportée à la médiane du type au même âge.
const repere = (age) => Math.floor(age / 10);
const hauteurs = {};
for (const { dates } of retenues) for (const { age, hauteur } of dates) (hauteurs[repere(age)] ??= []).push(hauteur);
for (const p of retenues) {
  const rapports = p.dates.filter(({ age }) => hauteurs[repere(age)].length >= ARBRES_MIN_PAR_REPERE).map(({ age, hauteur }) => hauteur / mediane(hauteurs[repere(age)]));
  p.indice = rapports.length === 0 ? null : mediane(rapports);
  p.age = mediane(p.ages) + DECALAGE_AGE_ANS;
}
const mesurables = retenues.filter((p) => p.indice !== null && p.volumeDuGain > 0.5 * p.volume);

const mesure = (p) => (p.gainM3 / p.volumeDuGain) * p.volume;
const tableauParAge = (titre, placettesDe) => {
  console.log(`\n${titre} : médianes par âge (volume et accroissement à l’hectare)`);
  console.table(TRANCHES_ANS.map(([debut, fin]) => {
    const ps = placettesDe.filter((p) => p.age >= debut && p.age < fin);
    return {
      age: `${debut} à ${fin}`, placettes: ps.length, 'âge médian': mediane(ps.map((p) => p.age)), 'hauteur/type': mediane(ps.map((p) => p.indice)).toFixed(2), 'volume m3': mediane(ps.map((p) => p.volume)).toFixed(0),
      'mesuré m3/an': mediane(ps.map(mesure)).toFixed(2), 'jeu m3/an': mediane(ps.map((p) => accroissementDuJeu(p))).toFixed(2), 'corrigé m3/an': mediane(ps.map((p) => accroissementDuJeu(p, corrigee))).toFixed(2),
    };
  }));
};

// D-0386 P1 : la même forme de courbe, tenue à celle du jeu avant 45 ans et aux placettes après.
function corrigerApres45Ans() {
  const pousse = (c, age) => courbe(c, age + 0.5) - courbe(c, age - 0.5);
  const reperes = [];
  for (let age = 12; age < AGE_CORRIGE_ANS; age += PAS_DES_REPERES_ANS) reperes.push({ age, pousse: pousse(production, age) });
  for (let age = AGE_CORRIGE_ANS; age < AGE_MAX_ANS; age += PAS_DES_REPERES_ANS) {
    const ps = mesurables.filter((p) => p.age >= age && p.age < age + PAS_DES_REPERES_ANS);
    // Ce que la courbe devrait donner pour que le jeu rende la mesure.
    if (ps.length >= ARBRES_MIN_PAR_REPERE) reperes.push({ age: mediane(ps.map((p) => p.age)), pousse: mediane(ps.map((p) => (mesure(p) * pousse(production, p.age)) / accroissementDuJeu(p))) });
  }
  let meilleure = { ecart: Infinity };
  for (let k = 0.002; k < 0.08; k += 0.001) {
    for (let c = 1; c < 4; c += 0.05) {
      const unitaires = reperes.map(({ age }) => pousse({ A: 1, k, c }, age));
      const A = reperes.reduce((s, r, i) => s + r.pousse * unitaires[i], 0) / unitaires.reduce((s, u) => s + u * u, 0);
      const ecart = reperes.reduce((s, r, i) => s + (r.pousse - A * unitaires[i]) ** 2, 0);
      if (ecart < meilleure.ecart) meilleure = { ecart, A: Math.round(A), k: Number(k.toFixed(3)), c: Number(c.toFixed(2)) };
    }
  }
  console.table(reperes.map(({ age, pousse: voulue }) => ({ age, 'voulue m3/an': voulue.toFixed(1), 'jeu m3/an': pousse(production, age).toFixed(1), 'corrigée m3/an': pousse(meilleure, age).toFixed(1) })));
  const { A, k, c } = meilleure;
  console.log('courbe de production totale :', production, '; corrigée :', { A, k, c });
  return { A, k, c };
}
const corrigee = corrigerApres45Ans();

tableauParAge('toutes les plantations résineuses', mesurables);
for (const [espar, nom] of Object.entries(ESSENCES)) tableauParAge(nom, mesurables.filter((p) => (p.essences[espar] ?? 0) >= PART_DOMINANTE * p.volume));
