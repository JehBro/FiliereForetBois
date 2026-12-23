// Cours d'eau, relief et occupation du sol (D-0190, D-0197 C1, C2, C4, C7, D-0296, D-0301).
//
// Le bassin se partage d'abord en pays de plaine, de colline et de montagne, d'un bruit à
// graine. Les rivières s'y tracent, le relief se construit autour (ecoulement.ts), avec la
// pente de chaque pays. Les classes de relief et les occupations sont posées par rang, pour
// tomber exactement sur les parts demandées (à une cellule près) : le banc B5 ne rejette
// alors un bassin que pour ce qui dépend vraiment du tirage.

import { champDeBruit, enCourbe, enLigneDroite } from './bruit';
import { tracerLesCoursDEau, type CoursDEau } from './cours-d-eau';
import { tracerLEcoulement } from './ecoulement';
import { formeDuBassin, MULTIPLE_DE_LA_FENETRE } from './forme';
import { cellulesPourHa, composantes, ordreDecroissant, voisines, type Grille, type Occupation, type Relief, type Separees } from './grille';
import type { ParametresDuGenerateur } from './parametres';
import { poserLesPlansDEau } from './plans-d-eau';
import type { Tireur } from './tirage';

const PASSES_MAX = 10; // technique : quelques passes suffisent à ne plus laisser de bosquet
const ECHELLES_DU_RELIEF = 2;
const PERSISTANCE_DU_RELIEF = 0.4;
const MESURES_DE_PENTE = 20_000; // technique : bien assez pour une médiane par pays
// Les sources reculent ensuite jusqu'au bord d'un îlot : on en trace un peu plus.
const LONGUEUR_PERDUE_AUX_SOURCES = 0.12;
// Pente médiane voulue dans chaque classe de relief : le milieu des classes de D-0281
// (moins de 15 %, 15 à 30 %, puis la première classe de l'IGN au-delà). Affichage
// seulement : les règles lisent la classe de relief, jamais l'altitude.
const PENTE_VOULUE_PCT: Record<Relief, number> = { plaine: 7.5, colline: 22.5, montagne: 37.5 };
// Forme des villes, sans effet sur leur surface.
const DENIVELE_QUI_DOUBLE_LE_CHEMIN_M = 60;
const DETOUR_MIN = 0.4;
// Une clairière plus petite n'est pas une occupation du sol à part : elle reste en forêt.
const CLAIRIERE_MIN_HA = 2;
// Alentours du bassin, dessinés mais hors du jeu : une cellule sur quatre, et de chaque côté
// de quoi remplir l'écran quand on voit tout le bassin.
const PAS_DU_DECOR_CELLULES = 4;
const MARGE_DU_DECOR = 0.3;
const RELIEFS_DU_BAS_VERS_LE_HAUT: Relief[] = ['plaine', 'colline', 'montagne'];

// Les n premières cellules d'un ordre reçoivent une étiquette, les suivantes la suivante.
function poserParRang<T>(ordre: number[], parts: [T, number][], cible: T[]): void {
  let debut = 0;
  let cumul = 0;
  parts.forEach(([etiquette, part], k) => {
    cumul += part;
    const fin = k === parts.length - 1 ? ordre.length : Math.round(cumul * ordre.length);
    for (let r = debut; r < fin; r++) cible[ordre[r]] = etiquette;
    debut = fin;
  });
}

export interface Territoire {
  grille: Grille;
  coursDEau: CoursDEau;
}

export function genererTerritoire(p: ParametresDuGenerateur, tireur: Tireur): Territoire {
  const { largeur, hauteur, dedans } = formeDuBassin(p.largeurCellules * p.hauteurCellules, tireur);
  const g = { largeur, hauteur, pasM: p.pasM };
  const cellules: number[] = [];
  dedans.forEach((d, i) => d === 1 && cellules.push(i));
  const n = cellules.length;
  const marge = Math.ceil((largeur * MARGE_DU_DECOR) / MULTIPLE_DE_LA_FENETRE) * MULTIPLE_DE_LA_FENETRE;
  const etendue = { largeur, hauteur, marge };
  const partout = (champ: (x: number, y: number) => number) => Float64Array.from({ length: largeur * hauteur }, (_, i) => champ(i % largeur, Math.floor(i / largeur)));

  // Pays de plaine, de colline et de montagne (D-0281 point 1).
  const vigueurEn = champDeBruit(etendue, { mailleMax: p.mailleReliefM / p.pasM, echelles: ECHELLES_DU_RELIEF, persistance: PERSISTANCE_DU_RELIEF, adoucir: enCourbe, mailleMinAutour: 1 }, tireur);
  const vigueur = partout(vigueurEn);
  const duPlusDoux = ordreDecroissant(cellules.map((i) => -vigueur[i])).map((rang) => cellules[rang]);
  const relief = new Array<Relief>(largeur * hauteur).fill('plaine');
  poserParRang(duPlusDoux, RELIEFS_DU_BAS_VERS_LE_HAUT.map((r) => [r, p.partsDuRelief[r]]), relief);

  // Les rivières, et le relief autour d'elles (D-0301 point 1).
  const pentes = new PentesParPays(p, vigueurEn, duPlusDoux.map((i) => vigueur[i]));
  const mesurees = cellules.filter((_, rang) => rang % Math.ceil(n / MESURES_DE_PENTE) === 0);
  const ecoulement = tracerLEcoulement(etendue, p.pasM, pentes.en, (hauteurEn) => {
    pentes.corriger(mesurees.map((i) => [relief[i], penteAu(hauteurEn, i % largeur, Math.floor(i / largeur), p.pasM)]));
    return pentes.en;
  }, tireur);
  const altitudesM = Array.from(partout(ecoulement.hauteurEn), Math.round);
  const occupation = Array.from(dedans, (d): Grille['occupation'][number] => (d === 1 ? 'agricole' : 'hors_bassin'));

  const grille: Grille = {
    ...g,
    altitudesM,
    relief,
    occupation,
    alentours: {
      margeCellules: marge,
      pasCellules: PAS_DU_DECOR_CELLULES,
      occupationEn: () => 'agricole',
      altitudeEn: (x, y) => (x >= 0 && y >= 0 && x < largeur && y < hauteur ? altitudesM[Math.floor(y) * largeur + Math.floor(x)] : Math.round(ecoulement.hauteurEn(x, y))),
    },
  };
  const coursDEau = tracerLesCoursDEau(ecoulement, grille, p.coursDEauKmParKm2 / (1 - LONGUEUR_PERDUE_AUX_SOURCES));
  const nombre = (o: Occupation) => Math.round(p.partsDesOccupations[o] * n);
  poserLesPlansDEau(grille, ecoulement, coursDEau, nombre('eau'), tireur);

  // La forêt prend les cellules au meilleur attrait : relief marqué, plus un bruit qui
  // la regroupe en massifs. Les autres occupations se partagent le reste.
  const mailleDeForet = p.bruitDeForet.mailleM / p.pasM;
  const echellesDeForet = Math.max(1, Math.floor(Math.log2(mailleDeForet)) + 1);
  const attraitEn = champDeBruit(etendue, { mailleMax: mailleDeForet, echelles: echellesDeForet, persistance: p.bruitDeForet.persistance, adoucir: enLigneDroite, mailleMinAutour: PAS_DU_DECOR_CELLULES }, tireur);
  const attrait = partout(attraitEn).map((b, i) => b + p.attraitDeLaForetSelonLeRelief[relief[i]]);
  // D-0301 point 6 : au-dessus de l'altitude limite, ni forêt ni champ.
  const tropHaut = (i: number) => altitudesM[i] > p.altitudeLimiteForetM;
  const sommets = cellules.filter((i) => occupation[i] !== 'eau' && tropHaut(i));
  for (const i of sommets) occupation[i] = 'lande';
  const boisables = cellules.filter((i) => occupation[i] === 'agricole');
  const ordreForet = ordreDecroissant(boisables.map((i) => attrait[i])).map((rang) => boisables[rang]);
  const nForet = Math.min(Math.round(p.partsDesOccupations.foret * n), ordreForet.length);
  for (let r = 0; r < nForet; r++) occupation[ordreForet[r]] = 'foret';
  nettoyerLesLisieres(p, g, occupation, ordreForet, nForet, (i, v) => coursDEau.rives.separent(i, v));

  // Hors forêt : villes et zones d'activité en plaine, landes au plus haut, l'agricole entre
  // les deux. Parts rapportées au reste.
  const reste = cellules.filter((i) => occupation[i] === 'agricole').sort((a, b) => altitudesM[a] - altitudesM[b] || a - b);
  const nUrbain = nombre('urbain');
  const nActivite = nombre('activite');
  const nLande = Math.max(0, nombre('lande') - sommets.length);
  const plaines = reste.slice(0, reste.length - nLande);
  // Villes et zones d'activité : en paquets autour de centres tirés en plaine, qui
  // s'étalent dans les fonds et contournent les hauteurs.
  const centres = Array.from({ length: Math.max(1, p.nombreDeVilles) }, () => tireur.choisir(plaines.slice(0, Math.max(1, Math.floor(plaines.length / 2)))));
  const distances = new Float64Array(largeur * hauteur);
  for (const i of plaines) {
    let plusProche = Infinity;
    for (const c of centres) {
      const aVolDOiseau = Math.hypot((c % largeur) - (i % largeur), Math.floor(c / largeur) - Math.floor(i / largeur));
      const d = aVolDOiseau * Math.max(DETOUR_MIN, 1 + (altitudesM[i] - altitudesM[c]) / DENIVELE_QUI_DOUBLE_LE_CHEMIN_M);
      if (d < plusProche) plusProche = d;
    }
    distances[i] = plusProche;
  }
  const parProximite = [...plaines].sort((a, b) => distances[a] - distances[b] || a - b);
  parProximite.slice(0, nUrbain).forEach((i) => (occupation[i] = 'urbain'));
  parProximite.slice(nUrbain, nUrbain + nActivite).forEach((i) => (occupation[i] = 'activite'));
  const landes = reste.slice(reste.length - nLande);
  landes.forEach((i) => (occupation[i] = 'lande'));

  // Les alentours suivent les mêmes seuils que le bassin : le paysage continue sans couture.
  const seuilDeForet = nForet === 0 ? Infinity : attrait[ordreForet[nForet - 1]];
  const seuilDeLande = nLande === 0 ? Infinity : altitudesM[landes[0]];
  grille.alentours.occupationEn = (x, y) => {
    const altitude = ecoulement.hauteurEn(x, y);
    if (attraitEn(x, y) >= seuilDeForet && altitude <= p.altitudeLimiteForetM) return 'foret';
    return altitude >= seuilDeLande ? 'lande' : 'agricole';
  };
  return { grille, coursDEau };
}

function penteAu(hauteurEn: (x: number, y: number) => number, x: number, y: number, pasM: number): number {
  return Math.hypot(hauteurEn(x + 1, y) - hauteurEn(x - 1, y), hauteurEn(x, y + 1) - hauteurEn(x, y - 1)) / (2 * pasM);
}

// Pente des versants selon le pays. Elle passe peu à peu d'un pays au suivant, sans cassure,
// et se corrige jusqu'à ce que la pente médiane de chaque pays soit celle de D-0281.
class PentesParPays {
  private readonly valeurs = RELIEFS_DU_BAS_VERS_LE_HAUT.map((r) => PENTE_VOULUE_PCT[r] / 100);
  private readonly milieux: { vigueur: number; pays: number }[] = [];

  constructor(p: ParametresDuGenerateur, private readonly vigueurEn: (x: number, y: number) => number, triees: number[]) {
    let debut = 0;
    RELIEFS_DU_BAS_VERS_LE_HAUT.forEach((r, pays) => {
      const nombre = p.partsDuRelief[r] * triees.length;
      if (nombre > 0) this.milieux.push({ vigueur: triees[Math.min(triees.length - 1, Math.floor(debut + nombre / 2))], pays });
      debut += nombre;
    });
  }

  en = (x: number, y: number): number => {
    const v = this.vigueurEn(x, y);
    const apres = this.milieux.findIndex((m) => m.vigueur >= v);
    if (apres === -1) return this.valeurs[this.milieux[this.milieux.length - 1].pays];
    if (apres === 0) return this.valeurs[this.milieux[0].pays];
    const [a, b] = [this.milieux[apres - 1], this.milieux[apres]];
    const part = b.vigueur === a.vigueur ? 0 : (v - a.vigueur) / (b.vigueur - a.vigueur);
    return this.valeurs[a.pays] + part * (this.valeurs[b.pays] - this.valeurs[a.pays]);
  };

  corriger(mesures: [Relief, number][]): void {
    RELIEFS_DU_BAS_VERS_LE_HAUT.forEach((r, pays) => {
      const pentes = mesures.filter(([classe]) => classe === r).map(([, pente]) => pente).sort((a, b) => a - b);
      const mediane = pentes[Math.floor(pentes.length / 2)] ?? 0;
      if (mediane > 0) this.valeurs[pays] *= PENTE_VOULUE_PCT[r] / 100 / mediane;
    });
  }
}

// Un bosquet plus petit qu'une unité de gestion minimale ne pourrait être géré par
// personne : il retourne à l'agricole. Une clairière minuscule retourne à la forêt. La
// surface boisée reste la même : les massifs avancent ou reculent d'autant sur leurs
// lisières, dans l'ordre d'attrait.
function nettoyerLesLisieres(p: ParametresDuGenerateur, g: { largeur: number; hauteur: number; pasM: number }, occupation: Grille['occupation'], ordreForet: number[], nForet: number, separees: Separees): void {
  const exclues = new Set<number>(); // bosquets retirés : la forêt n'y revient pas
  const comblees = new Set<number>(); // clairières comblées : la forêt n'en repart pas
  const enLisiere = (i: number, autre: Occupation) => voisines(g, i).some((v) => occupation[v] === autre && !separees(i, v));
  const changerLesPetites = (o: Occupation, tailleMin: number, devient: Occupation, changees: Set<number>, entre?: Separees): number => {
    const { numero, tailles } = composantes(g, (i) => occupation[i] === o, entre);
    let nombre = 0;
    numero.forEach((m, i) => {
      if (m === -1 || tailles[m] >= tailleMin) return;
      // Un bosquet retiré, coincé contre l'eau, reviendrait sans fin.
      if (exclues.has(i) && !enLisiere(i, devient)) return;
      occupation[i] = devient;
      changees.add(i);
      nombre++;
    });
    return nombre;
  };

  for (let passe = 0; passe < PASSES_MAX; passe++) {
    const retirees = changerLesPetites('foret', cellulesPourHa(g, p.surfaceUniteHa.min), 'agricole', exclues, separees);
    // Un champ des deux côtés d'un ruisseau n'est pas une clairière.
    const ajoutees = changerLesPetites('agricole', cellulesPourHa(g, CLAIRIERE_MIN_HA), 'foret', comblees);
    if (retirees + ajoutees === 0) return;
    let manque = retirees - ajoutees;
    for (let r = nForet; r < ordreForet.length && manque > 0; r++) {
      const i = ordreForet[r];
      if (occupation[i] === 'foret' || exclues.has(i) || !enLisiere(i, 'foret')) continue;
      occupation[i] = 'foret';
      manque--;
    }
    for (let r = nForet - 1; r >= 0 && manque < 0; r--) {
      const i = ordreForet[r];
      if (occupation[i] !== 'foret' || comblees.has(i) || !enLisiere(i, 'agricole')) continue;
      occupation[i] = 'agricole';
      manque++;
    }
  }
}
