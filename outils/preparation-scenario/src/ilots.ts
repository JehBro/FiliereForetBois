// Îlots : le territoire découpé par ses chemins (demande du fondateur, 2026-12-23).
//
// On coupe le territoire en deux, puis chaque moitié en deux, et ainsi de suite. Une coupe
// va toujours d'une coupe plus ancienne à une autre : les lignes forment donc un réseau
// d'un seul tenant. Les premières font les routes, les suivantes les pistes et les chemins
// (reseau.ts). Les parcelles se découpent à l'intérieur des îlots (foncier.ts).
//
// En terrain doux, les coupes sont droites et d'équerre dans un même canton. En pente, une
// coupe sur deux suit les courbes de niveau et l'autre descend droit.

import { AUCUN, cellulesPourHa, composantes, voisines, type Grille } from './grille';
import type { Tireur } from './tirage';

// Dessin seulement : aucune règle du jeu ne lit ces valeurs.
const ILOT_HA = { min: 7, max: 14 }; // forêt d'un îlot
const ILOT_HORS_FORET = 4; // les champs portent des îlots plus grands
const ILOT_MIN_HA = 1; // un reste plus petit rejoint son voisin
const CANTON_HA = 600; // sous cette surface, les coupes gardent la même équerre
const PENTE_QUI_COMMANDE = 0.12;
const ECART_DE_COUPE = 0.08; // la coupe tombe à peu près au milieu
const TOUR_D_UN_CANTON = 0.6; // radians, de part et d'autre
const JEU_DE_L_EQUERRE = 0.05;
const SOUPLESSE_DES_GRANDES_LIGNES = 0.45;
const PART_DE_LA_COURBE_DE_NIVEAU = 0.75;
const LAC_MIN_HA = 3;
const CASES = 2048; // technique : précision du partage d'une région

export interface Ilots {
  ilot: Int32Array; // îlot de chaque cellule, AUCUN hors du bassin
  angle: number[]; // équerre de chaque îlot, en radians
  // Surface, en cellules, de la plus petite région qui contient deux îlots voisins : plus elle
  // est grande, plus la ligne qui les sépare est ancienne. Zéro au bord d'un lac.
  anciennete(a: number, b: number): number;
}

interface Region {
  parent: number;
  profondeur: number;
  taille: number;
}

export function tracerLesIlots(g: Grille, tireur: Tireur): Ilots {
  const n = g.largeur * g.hauteur;
  const pente = pentes(g);
  const ordre = Int32Array.from([...Array(n).keys()].filter((i) => g.occupation[i] !== 'hors_bassin'));
  const copie = new Int32Array(ordre.length);
  const scores = new Float64Array(ordre.length);
  const ilot = new Int32Array(n).fill(AUCUN);
  const angle: number[] = [];
  const regions: Region[] = [];
  const regionDeLIlot: number[] = [];
  const cellulesParHa = cellulesPourHa(g, 1);

  const nouvelIlot = (region: number, equerre: number): number => {
    regionDeLIlot.push(region);
    return angle.push(equerre) - 1;
  };

  // Régions à couper : [début, fin, région mère, équerre de la mère].
  const aCouper: [number, number, number, number][] = [[0, ordre.length, AUCUN, tireur.uniforme() * Math.PI]];
  while (aCouper.length > 0) {
    const [debut, fin, parent, equerreMere] = aCouper.pop()!;
    const taille = fin - debut;
    const region = regions.push({ parent, profondeur: parent === AUCUN ? 0 : regions[parent].profondeur + 1, taille }) - 1;
    let foret = 0;
    for (let r = debut; r < fin; r++) if (g.occupation[ordre[r]] === 'foret') foret++;
    const cible = (ILOT_HA.min + (ILOT_HA.max - ILOT_HA.min) * tireur.uniforme()) * cellulesParHa;
    if (foret <= cible && taille <= cible * ILOT_HORS_FORET) {
      const numero = nouvelIlot(region, equerreMere);
      for (let r = debut; r < fin; r++) ilot[ordre[r]] = numero;
      continue;
    }

    const m = mesurerLaRegion(g, ordre, debut, fin, pente);
    const enPente = taille <= CANTON_HA * cellulesParHa && m.pente >= PENTE_QUI_COMMANDE;
    const nouveauCanton = taille <= CANTON_HA * cellulesParHa && parent !== AUCUN && regions[parent].taille > CANTON_HA * cellulesParHa;
    const tour = nouveauCanton ? TOUR_D_UN_CANTON : JEU_DE_L_EQUERRE;
    const equerre = enPente ? m.versLeHaut : equerreMere + tour * (2 * tireur.uniforme() - 1);
    // On coupe en travers du plus long des deux côtés.
    const etendue = (a: number) => Math.cos(a) ** 2 * m.vxx + 2 * Math.cos(a) * Math.sin(a) * m.vxy + Math.sin(a) ** 2 * m.vyy;
    const longueur = etendue(equerre) >= etendue(equerre + Math.PI / 2);
    const normale = longueur ? equerre : equerre + Math.PI / 2;
    const [cx, cy] = [Math.cos(normale), Math.sin(normale)];
    let [poidsDuPlan, poidsDeLAltitude] = [1, 0];
    if (enPente && longueur) [poidsDuPlan, poidsDeLAltitude] = [1 - PART_DE_LA_COURBE_DE_NIVEAU, PART_DE_LA_COURBE_DE_NIVEAU / (m.pente * g.pasM)];
    else if (taille > CANTON_HA * cellulesParHa) poidsDeLAltitude = SOUPLESSE_DES_GRANDES_LIGNES / (m.penteLocale * g.pasM + 1e-9);

    let [bas, haut] = [Infinity, -Infinity];
    for (let r = debut; r < fin; r++) {
      const i = ordre[r];
      const s = poidsDuPlan * ((i % g.largeur) * cx + Math.floor(i / g.largeur) * cy) + poidsDeLAltitude * pente.altitudes[i];
      scores[r] = s;
      if (s < bas) bas = s;
      if (s > haut) haut = s;
    }
    const seuil = seuilDuPartage(scores, debut, fin, bas, haut, 0.5 + ECART_DE_COUPE * (2 * tireur.uniforme() - 1));
    let [gauche, droite] = [debut, fin];
    for (let r = debut; r < fin; r++) copie[scores[r] < seuil ? gauche++ : --droite] = ordre[r];
    if (gauche === debut || gauche === fin) gauche = debut + (taille >> 1); // région plate : partage au milieu
    ordre.set(copie.subarray(debut, fin), debut);
    aCouper.push([gauche, fin, region, equerre], [debut, gauche, region, equerre]);
  }

  // Un îlot coupé en plusieurs morceaux devient plusieurs îlots ; les miettes rejoignent leur
  // voisin, et chaque lac est un îlot à lui seul.
  const lacs = new Set<number>();
  const eau = composantes(g, (i) => g.occupation[i] === 'eau');
  const ilotDuLac = eau.tailles.map((t) => {
    if (t < LAC_MIN_HA * cellulesParHa) return AUCUN;
    const numero = nouvelIlot(0, 0);
    lacs.add(numero);
    return numero;
  });
  eau.numero.forEach((lac, i) => {
    if (lac !== AUCUN && ilotDuLac[lac] !== AUCUN) ilot[i] = ilotDuLac[lac];
  });
  separerLesMorceaux(g, ilot, ILOT_MIN_HA * cellulesParHa, (modele) => nouvelIlot(regionDeLIlot[modele], angle[modele]), lacs);

  return {
    ilot,
    angle,
    anciennete(a, b) {
      if (lacs.has(a) || lacs.has(b)) return 0;
      let [ra, rb] = [regionDeLIlot[a], regionDeLIlot[b]];
      while (ra !== rb) {
        if (regions[ra].profondeur >= regions[rb].profondeur) ra = regions[ra].parent;
        else rb = regions[rb].parent;
      }
      return regions[ra].taille;
    },
  };
}

interface Pentes {
  altitudes: Float64Array;
  versLEst: Float64Array; // en mètres par mètre
  versLeSud: Float64Array;
}

// L'altitude du paquet est arrondie au mètre : on l'adoucit sur quelques cellules.
function pentes(g: Grille): Pentes {
  const { largeur, hauteur, altitudesM } = g;
  const n = altitudesM.length;
  const altitudes = new Float64Array(n);
  const [versLEst, versLeSud] = [new Float64Array(n), new Float64Array(n)];
  const lire = (x: number, y: number) => altitudesM[Math.min(hauteur - 1, Math.max(0, y)) * largeur + Math.min(largeur - 1, Math.max(0, x))];
  for (let y = 0; y < hauteur; y++) {
    for (let x = 0; x < largeur; x++) {
      const i = y * largeur + x;
      altitudes[i] = (lire(x, y) * 2 + lire(x - 1, y) + lire(x + 1, y) + lire(x, y - 1) + lire(x, y + 1)) / 6;
      versLEst[i] = (lire(x + 2, y) - lire(x - 2, y)) / (4 * g.pasM);
      versLeSud[i] = (lire(x, y + 2) - lire(x, y - 2)) / (4 * g.pasM);
    }
  }
  return { altitudes, versLEst, versLeSud };
}

// Étendue de la région, et sa pente : `pente` est celle de l'ensemble, `penteLocale` la
// moyenne des pentes cellule par cellule.
function mesurerLaRegion(g: Grille, ordre: Int32Array, debut: number, fin: number, p: Pentes) {
  let [sx, sy, sxx, sxy, syy, est, sud, locale] = [0, 0, 0, 0, 0, 0, 0, 0];
  for (let r = debut; r < fin; r++) {
    const i = ordre[r];
    const [x, y] = [i % g.largeur, Math.floor(i / g.largeur)];
    sx += x;
    sy += y;
    sxx += x * x;
    sxy += x * y;
    syy += y * y;
    est += p.versLEst[i];
    sud += p.versLeSud[i];
    locale += Math.hypot(p.versLEst[i], p.versLeSud[i]);
  }
  const n = fin - debut;
  return {
    vxx: sxx / n - (sx / n) ** 2,
    vxy: sxy / n - (sx / n) * (sy / n),
    vyy: syy / n - (sy / n) ** 2,
    pente: Math.hypot(est, sud) / n,
    versLeHaut: Math.atan2(sud, est),
    penteLocale: locale / n,
  };
}

// Score qui laisse à peu près `part` des cellules en dessous de lui.
function seuilDuPartage(scores: Float64Array, debut: number, fin: number, bas: number, haut: number, part: number): number {
  const cases = new Int32Array(CASES + 1);
  const parCase = CASES / (haut - bas || 1);
  for (let r = debut; r < fin; r++) cases[Math.floor((scores[r] - bas) * parCase)]++;
  let cumul = 0;
  let k = 0;
  while (k < CASES && cumul + cases[k] < part * (fin - debut)) cumul += cases[k++];
  return bas + (k + 1) / parCase;
}

function separerLesMorceaux(g: Grille, ilot: Int32Array, tailleMin: number, nouvelIlot: (modele: number) => number, lacs: ReadonlySet<number>): void {
  const vue = new Uint8Array(ilot.length);
  const morceaux: number[][] = [];
  for (let depart = 0; depart < ilot.length; depart++) {
    if (ilot[depart] === AUCUN || vue[depart] === 1) continue;
    const morceau = [depart];
    vue[depart] = 1;
    for (let t = 0; t < morceau.length; t++) {
      for (const v of voisines(g, morceau[t])) {
        if (vue[v] === 1 || ilot[v] !== ilot[depart]) continue;
        vue[v] = 1;
        morceau.push(v);
      }
    }
    morceaux.push(morceau);
  }
  const dejaPris = new Set<number>();
  morceaux.sort((a, b) => b.length - a.length || a[0] - b[0]);
  for (const morceau of morceaux) {
    const numero = ilot[morceau[0]];
    if (lacs.has(numero)) continue;
    if (morceau.length >= tailleMin) {
      if (dejaPris.has(numero)) {
        const separe = nouvelIlot(numero);
        for (const i of morceau) ilot[i] = separe;
      }
      dejaPris.add(numero);
      continue;
    }
    const limites = new Map<number, number>();
    for (const i of morceau) {
      for (const v of voisines(g, i)) {
        if (ilot[v] !== AUCUN && ilot[v] !== numero && !lacs.has(ilot[v])) limites.set(ilot[v], (limites.get(ilot[v]) ?? 0) + 1);
      }
    }
    if (limites.size === 0) continue;
    const [voisin] = [...limites].reduce((m, c) => (c[1] > m[1] ? c : m));
    for (const i of morceau) ilot[i] = voisin;
  }
}
