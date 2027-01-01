// Tire du bassin généré le fond de carte affiché par le navigateur (V1, D-0264, D-0276).

import type { FondDeCarte, GroupeDArbres, Plages, StadeDeCroissance, UniteDuFond } from '../../../noyau/src/bassin/fond-de-carte';
import type { EtatDeDepart } from '../../../noyau/src/bassin/format';
import { diametreMoyen } from '../../../noyau/src/foret/coupe-finale';
import { versM3ParHa } from '../../../noyau/src/foret/grandeurs';
import { groupeDeLEssence } from '../../../noyau/src/foret/lois-du-fichier';
import type { Parametres } from '../../../noyau/src/parametres';
import { lireValeur } from '../../../noyau/src/parametres';
import type { Monde } from '../../../noyau/src/partie-assemblee/monde';
import { champDeBruit, enCourbe } from './bruit';
import type { BassinGenere } from './generateur';
import { AUCUN, M2_PAR_HA, voisines, type Grille } from './grille';
import { Tas } from './tas';
import { Tireur } from './tirage';

const OCCUPATIONS = ['foret', 'agricole', 'urbain', 'activite', 'eau', 'lande', 'hors_bassin'];
const PAS_DU_RELIEF_CELLULES = 4; // technique : un point de relief pour 4 cellules, assez pour voir chaque vallée
const JOURS_PAR_AN = 365;
const DERNIER_AGE_DE_SEMIS_ANS = 5; // affichage seulement : en dessous, l'arbre est dessiné tout petit

// Catégories usuelles de grosseur : perches, petits bois, bois moyens, gros bois.
const PERCHE_JUSQU_A_CM = 17.5;
const PETIT_BOIS_JUSQU_A_CM = 27.5;
const BOIS_MOYEN_JUSQU_A_CM = 47.5;

// D-0276 point 2 : cinq silhouettes. Les autres feuillus prennent celle du hêtre, les
// autres résineux celle de l'épicéa.
const GROUPE_D_ARBRES: Record<string, GroupeDArbres> = {
  pin_maritime: 'pins', pin_sylvestre: 'pins', pin_laricio: 'pins', autres_pins: 'pins',
  epicea: 'epicea_sapin', sapin: 'epicea_sapin', autres_resineux: 'epicea_sapin',
  douglas: 'douglas_meleze', meleze: 'douglas_meleze',
  chene_rouvre: 'chene_chataignier', chene_pedoncule: 'chene_chataignier', chene_pubescent: 'chene_chataignier', chataignier: 'chene_chataignier',
};

export function enPlages(valeurs: ArrayLike<number>): Plages {
  const plages: Plages = [];
  for (let i = 0; i < valeurs.length; i++) {
    if (plages.length > 0 && plages[plages.length - 2] === valeurs[i]) plages[plages.length - 1]++;
    else plages.push(valeurs[i], 1);
  }
  return plages;
}

// Chaque cellule de la carte prend l'unité qui en couvre le plus. Une unité trop petite pour
// gagner une cellule prend celle où elle est la plus présente : tout se voit et se clique.
export function unitesParCellule(b: BassinGenere): Int32Array {
  const { grille: g, foncier } = b;
  const fine = foncier.grilleDuCadastre;
  const rapport = g.pasM / fine.pasM;
  const couvertures: Map<number, number>[] = [];
  const presence = foncier.unites.map((u) => {
    const parCellule = new Map<number, number>();
    for (const parcelle of u.parcelles) {
      for (const c of foncier.parcelles[parcelle].cellules) {
        const cellule = Math.floor(Math.floor(c / fine.largeur) / rapport) * g.largeur + Math.floor((c % fine.largeur) / rapport);
        parCellule.set(cellule, (parCellule.get(cellule) ?? 0) + 1);
      }
    }
    return parCellule;
  });
  presence.forEach((parCellule, unite) => parCellule.forEach((n, cellule) => (couvertures[cellule] ??= new Map()).set(unite, n)));

  const resultat = new Int32Array(g.largeur * g.hauteur);
  const visibles = new Set<number>();
  couvertures.forEach((parUnite, cellule) => {
    const [gagnante] = [...parUnite].reduce((a, c) => (c[1] > a[1] ? c : a));
    resultat[cellule] = gagnante + 1;
    visibles.add(gagnante);
  });
  presence.forEach((parCellule, unite) => {
    if (visibles.has(unite) || parCellule.size === 0) return;
    const [cellule] = [...parCellule].reduce((a, c) => (c[1] > a[1] ? c : a));
    resultat[cellule] = unite + 1;
  });
  return resultat;
}

export function stadeDeCroissance(depart: EtatDeDepart, diametresCm: number[]): StadeDeCroissance {
  if (depart.volumeParClasse.every((v) => v === 0)) {
    return (depart.ageJours ?? 0) < DERNIER_AGE_DE_SEMIS_ANS * JOURS_PAR_AN ? 'semis' : 'fourre';
  }
  const d = diametreMoyen(depart.volumeParClasse.map((volume, rang) => ({ volume, diametreCm: diametresCm[rang] })));
  if (d < PERCHE_JUSQU_A_CM) return 'perchis';
  if (d < PETIT_BOIS_JUSQU_A_CM) return 'jeune_futaie';
  return d < BOIS_MOYEN_JUSQU_A_CM ? 'futaie_adulte' : 'gros_bois';
}

function arbresDe(depart: EtatDeDepart): UniteDuFond['arbres'] {
  const parts: UniteDuFond['arbres'] = {};
  for (const { essence, dixMilliemes } of depart.essences) {
    const groupe = GROUPE_D_ARBRES[essence] ?? 'hetre_peuplier';
    parts[groupe] = (parts[groupe] ?? 0) + dixMilliemes / 100;
  }
  return Object.fromEntries(Object.entries(parts).map(([groupe, part]) => [groupe, Math.round(part)]));
}

// Le décor hors du bassin ; choix de dessin, sans effet sur le jeu.
const LENTEUR_DU_DECOR = { mailleMax: 32, echelles: 5, persistance: 0.6, adoucir: enCourbe, mailleMinAutour: 0 };

// Le relief du bassin et de ses alentours.
function relief(g: Grille): FondDeCarte['relief'] {
  const { margeCellules, altitudeEn } = g.alentours;
  const nombre = (cellules: number) => (cellules + 2 * margeCellules) / PAS_DU_RELIEF_CELLULES + 1;
  const [largeur, hauteur] = [nombre(g.largeur), nombre(g.hauteur)];
  const altitudesM = Array.from({ length: largeur * hauteur }, (_, i) =>
    altitudeEn((i % largeur) * PAS_DU_RELIEF_CELLULES - margeCellules, Math.floor(i / largeur) * PAS_DU_RELIEF_CELLULES - margeCellules));
  return { pasCellules: PAS_DU_RELIEF_CELLULES, origineCellules: -margeCellules, largeur, hauteur, altitudesM };
}

// Les alentours, en plus gros. Une forêt qui sort du bassin garde son type au-delà ; les
// autres prennent le type de massif le plus courant.
function alentours(b: BassinGenere, typeDuMassif: string[]): FondDeCarte['alentours'] {
  const { grille: g, foncier } = b;
  const { margeCellules, pasCellules, occupationEn } = g.alentours;
  const [largeur, hauteur] = [g.largeur, g.hauteur].map((c) => (c + 2 * margeCellules) / pasCellules);
  const occupation = new Array<string>(largeur * hauteur);
  const type = new Array<number>(largeur * hauteur).fill(0);
  const surfaceParType = new Map<number, number>();
  const file: number[] = [];
  for (let i = 0; i < occupation.length; i++) {
    const [x, y] = [i % largeur, Math.floor(i / largeur)].map((c) => (c + 0.5) * pasCellules - margeCellules);
    const cellule = x >= 0 && y >= 0 && x < g.largeur && y < g.hauteur ? Math.floor(y) * g.largeur + Math.floor(x) : AUCUN;
    if (cellule === AUCUN || g.occupation[cellule] === 'hors_bassin') {
      occupation[i] = occupationEn(x, y);
      continue;
    }
    occupation[i] = g.occupation[cellule];
    const t = foncier.massif[cellule] === AUCUN ? 0 : Number(typeDuMassif[foncier.massif[cellule]]);
    if (t === 0) continue;
    type[i] = t;
    surfaceParType.set(t, (surfaceParType.get(t) ?? 0) + 1);
    file.push(i);
  }
  // Chaque type avance plus ou moins vite selon l'endroit : à vitesse égale, deux types se
  // rencontreraient sur de longues lignes droites.
  const etendue = { largeur, hauteur, marge: 0 };
  const lenteur = champDeBruit(etendue, LENTEUR_DU_DECOR, new Tireur(b.graine));
  const cout = new Float64Array(largeur * hauteur);
  const tas = new Tas();
  for (const i of file) tas.ajouter(0, i);
  for (let k = tas.retirer(); k !== null; k = tas.retirer()) {
    for (const v of voisines({ largeur, hauteur }, k)) {
      if (occupation[v] !== 'foret' || type[v] !== 0) continue;
      type[v] = type[k];
      cout[v] = cout[k] + lenteur(v % largeur, Math.floor(v / largeur)) ** 4;
      tas.ajouter(cout[v], v);
    }
  }
  const [lePlusCourant] = [...surfaceParType].reduce((a, c) => (c[1] > a[1] ? c : a), [0, 0]);
  return {
    pasCellules,
    origineCellules: -margeCellules,
    largeur,
    hauteur,
    occupation: enPlages(occupation.map((o) => OCCUPATIONS.indexOf(o))),
    type: enPlages(type.map((t, i) => (t === 0 && occupation[i] === 'foret' ? lePlusCourant : t))),
  };
}

export function fondDeCarte(b: BassinGenere, departs: EtatDeDepart[], monde: Monde, p: Parametres): FondDeCarte {
  const { grille: g, foncier, reseau } = b;
  const volumeMoyen = lireValeur(p, 'volume_moyen_arbre') as Record<string, Record<string, number>>;

  function tigesHa(depart: EtatDeDepart): number {
    return depart.essences.reduce((total, { essence, dixMilliemes }) => {
      const arbre = volumeMoyen[groupeDeLEssence(essence) === 'feuillus' ? 'feuillus' : 'résineux'];
      const tiges = depart.volumeParClasse.reduce((s, v, rang) => s + versM3ParHa(v) / arbre[monde.classesDeDiametre[rang]], 0);
      return total + (tiges * dixMilliemes) / 10_000;
    }, 0);
  }

  const surfaceParType: Map<string, number>[] = [];
  const uniteDesCellules = unitesParCellule(b);
  uniteDesCellules.forEach((u, cellule) => {
    if (u === 0 || foncier.massif[cellule] === AUCUN) return;
    const parType = (surfaceParType[foncier.massif[cellule]] ??= new Map<string, number>());
    const { type } = foncier.unites[u - 1];
    parType.set(type, (parType.get(type) ?? 0) + 1);
  });
  const nombreDeMassifs = foncier.massif.reduce((max, m) => Math.max(max, m + 1), 0);

  const typeDuMassif = Array.from({ length: nombreDeMassifs }, (_, m) => [...(surfaceParType[m] ?? [])].reduce((a, c) => (c[1] > a[1] ? c : a), ['', 0])[0]);

  const noeuds = new Map(reseau.noeuds.map((n) => [n.id, n]));
  const position = (id: string) => [noeuds.get(id)!.x, noeuds.get(id)!.y];
  const routes: Record<string, number[]> = {};
  const tracer = (sorte: string, points: [number, number][], ou = routes) => {
    const liste = (ou[sorte] ??= []);
    for (let k = 1; k < points.length; k++) liste.push(...points[k - 1], ...points[k]);
  };
  for (const t of reseau.troncons) tracer(t.entreVilles ? 'grande_route' : t.sorte, t.points);
  for (const suite of reseau.horsDuBassin) tracer('grande_route', suite);
  for (const chemin of reseau.chemins) tracer('chemin', chemin);

  const coursDEau: Record<string, number[]> = {};
  for (const bief of b.coursDEau.biefs) tracer(String(bief.ordre), bief.points.map(([x, y]) => [Math.round(x * g.pasM), Math.round(y * g.pasM)]), coursDEau);

  return {
    region: monde.region,
    pasM: g.pasM,
    largeur: g.largeur,
    hauteur: g.hauteur,
    relief: relief(g),
    alentours: alentours(b, typeDuMassif),
    occupations: OCCUPATIONS,
    occupation: enPlages(g.occupation.map((o) => OCCUPATIONS.indexOf(o))),
    unite: enPlages(uniteDesCellules),
    massif: enPlages(foncier.massif.map((m) => (m === AUCUN ? 0 : m + 1))),
    typeDuMassif,
    unites: foncier.unites.map((u): UniteDuFond => {
      const vue = monde.unites[u.id];
      return {
        type: u.type,
        publique: vue.proprietaire.archetype === 'publique',
        surfaceHa: Math.round((vue.surfaceM2 / M2_PAR_HA) * 100) / 100,
        desserte: vue.desserte,
        stade: stadeDeCroissance(departs[u.id], monde.diametresCm),
        taillis: departs[u.id].traitement === 'taillis',
        tigesHa: Math.round(tigesHa(departs[u.id])),
        arbres: arbresDe(departs[u.id]),
      };
    }),
    routes,
    coursDEau,
    placesDeDepot: reseau.placesDeDepot.flatMap(position),
    // La scierie de rang n s'installe à l'emplacement de rang n, comme dans la partie.
    scieries: monde.scieries.map((s) => {
      const [x, y] = position(reseau.usines[s.rang % reseau.usines.length]);
      return { id: s.id, taille: s.ligne, x, y };
    }),
  };
}
