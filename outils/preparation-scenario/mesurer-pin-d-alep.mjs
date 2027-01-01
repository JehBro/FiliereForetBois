// La croissance du pin d'Alep mesurée sur les placettes de l'IGN, à côté de celle que le jeu lui donne
// (D-0383 P6), et le pin maritime pour juger la mesure.
//
// Usage : node mesurer-pin-d-alep.mjs <dossier de l'export IGN décompressé>
// Source : IGN, inventaire forestier national, export des données brutes (Licence Ouverte).
//
// Futaies régulières où l'essence fait au moins 75 % du volume, toute la France, campagnes 2005 et
// suivantes. Mêmes calculs que extraire-etats-ign.mjs pour l'âge, la fertilité et l'accroissement.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { groupe, lire, PERIMETRES, typeDePeuplement } from './lecture-ign.mjs';

const ESSENCES = { '57A': 'pin d’Alep', 51: 'pin maritime' };
const PART_DOMINANTE = 0.75;
const TYPE = '4';
const DECALAGE_AGE_ANS = 4; // comme extraire-etats-ign.mjs
const TRANCHES_ANS = [[0, 30], [30, 45], [45, 60], [60, 80], [80, Infinity]];
const ARBRES_MIN_PAR_REPERE = 40;

const dossier = process.argv[2];
if (!dossier) {
  console.error('usage : node mesurer-pin-d-alep.mjs <dossier de l’export IGN>');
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
const accroissementDuJeu = ({ age, volume, indice }) =>
  (courbe(production, age + 0.5) - courbe(production, age - 0.5)) * facteurDeDensite(volume / (courbe(surPied, age) * facteurMax)) * indice ** exposant;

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

for (const [espar, nom] of Object.entries(ESSENCES)) {
  console.log(`\n${nom} : médianes par âge (volume et accroissement à l’hectare)`);
  console.table(TRANCHES_ANS.map(([debut, fin]) => {
    const ps = mesurables.filter((p) => (p.essences[espar] ?? 0) >= PART_DOMINANTE * p.volume && p.age >= debut && p.age < fin);
    const mesures = ps.map((p) => (p.gainM3 / p.volumeDuGain) * p.volume);
    return {
      age: `${debut} à ${fin}`, placettes: ps.length, 'âge médian': mediane(ps.map((p) => p.age)), 'hauteur/type': mediane(ps.map((p) => p.indice)).toFixed(2), 'volume m3': mediane(ps.map((p) => p.volume)).toFixed(0),
      'mesuré m3/an': mediane(mesures).toFixed(2), 'jeu m3/an': mediane(ps.map(accroissementDuJeu)).toFixed(2),
    };
  }));
}
