// Petits graphiques de la fiche de parcelle. Une seule couleur par graphique, une bulle au
// survol, et les valeurs dans un tableau pour qui ne voit pas le dessin.

import { element } from './elements';

const ESPACE_SVG = 'http://www.w3.org/2000/svg';
// En unités du dessin, qui s'étire à la largeur de la page.
interface Taille {
  largeur: number;
  hauteur: number;
}
const DANS_LA_FICHE: Taille = { largeur: 320, hauteur: 150 };
// À côté d'un tableau.
export const DEMI_ECRAN: Taille = { largeur: 520, hauteur: 240 };
const SUR_UN_ECRAN: Taille = { largeur: 860, hauteur: 220 };
const MARGES = { haut: 20, bas: 34, gauche: 8, droite: 8 };
const LARGEUR_MAX_DE_BARRE = 24;
const ARRONDI = 4;
const REPERES_MAX = 13;

export interface Point {
  repere: string; // sous l'axe
  valeur: number;
  texte: string; // valeur écrite
  signalee?: boolean; // barre à part ; un texte dit pourquoi
}

function trait(nom: string, attributs: Record<string, string | number>, texte?: string): SVGElement {
  const noeud = document.createElementNS(ESPACE_SVG, nom);
  for (const [cle, valeur] of Object.entries(attributs)) noeud.setAttribute(cle, String(valeur));
  if (texte !== undefined) noeud.textContent = texte;
  return noeud;
}

const enX = (rang: number, nombre: number, { largeur }: Taille) => MARGES.gauche + ((rang + 0.5) * (largeur - MARGES.gauche - MARGES.droite)) / nombre;

// L'axe part de zéro, ou de la plus petite valeur si elle est négative.
interface Etendue {
  minimum: number;
  maximum: number;
}

function enY(valeur: number, { minimum, maximum }: Etendue, { hauteur }: Taille): number {
  const base = hauteur - MARGES.bas;
  return maximum === minimum ? base : base - ((valeur - minimum) / (maximum - minimum)) * (base - MARGES.haut);
}

// Sous le point s'il y a la place avant les repères de l'axe.
const hauteurDuTexte = (y: number, dessous: boolean, base: number) => (dessous && y + 19 < base ? y + 19 : y - 7);

// Cadre commun : axe, repères, zones de survol plus larges que les marques, tableau.
function graphique(titre: string, axe: string, points: Point[], marques: (etendue: Etendue) => SVGElement[], ecrites: ReadonlySet<number>, taille = DANS_LA_FICHE, ecriteDessous = -1): HTMLElement {
  const { largeur: largeurTotale, hauteur: hauteurTotale } = taille;
  const valeurs = points.map((p) => p.valeur);
  const etendue = { minimum: Math.min(0, ...valeurs), maximum: Math.max(0, ...valeurs) };
  const base = hauteurTotale - MARGES.bas;
  const zero = enY(0, etendue, taille);
  const svg = trait('svg', { viewBox: `0 0 ${largeurTotale} ${hauteurTotale}`, 'aria-hidden': 'true' });
  svg.append(trait('line', { x1: MARGES.gauche, x2: largeurTotale - MARGES.droite, y1: zero, y2: zero, class: 'graphique-axe' }), ...marques(etendue));
  // Au-delà d'une année de mois, un repère sur deux ou trois, en partant du dernier.
  const ecartDesReperes = Math.ceil(points.length / REPERES_MAX);
  const bulle = element('p', { class: 'graphique-bulle', hidden: '' });
  points.forEach((p, rang) => {
    const x = enX(rang, points.length, taille);
    if ((points.length - 1 - rang) % ecartDesReperes === 0) svg.append(trait('text', { x, y: base + 14, class: 'graphique-repere' }, p.repere));
    if (ecrites.has(rang)) svg.append(trait('text', { x, y: hauteurDuTexte(enY(p.valeur, etendue, taille), rang === ecriteDessous, base), class: 'graphique-valeur' }, p.texte));
    const largeur = (largeurTotale - MARGES.gauche - MARGES.droite) / points.length;
    const zone = trait('rect', { x: x - largeur / 2, y: 0, width: largeur, height: base, class: 'graphique-zone' });
    zone.addEventListener('pointerenter', () => {
      bulle.hidden = false;
      bulle.textContent = `${p.repere} : ${p.texte}`;
      bulle.style.left = `${Math.min(80, Math.max(20, (x / largeurTotale) * 100))}%`;
    });
    zone.addEventListener('pointerleave', () => (bulle.hidden = true));
    svg.append(zone);
  });
  svg.append(trait('text', { x: largeurTotale / 2, y: hauteurTotale - 4, class: 'graphique-repere' }, axe));
  const tableau = element('table', {}, element('caption', {}, titre));
  tableau.append(...points.map((p) => element('tr', {}, element('th', { scope: 'row' }, p.repere), element('td', {}, p.texte))));
  return element('figure', { class: 'graphique' }, element('figcaption', {}, titre), svg as unknown as Node, bulle, element('div', { class: 'invisible' }, tableau));
}

export function histogramme(titre: string, axe: string, points: Point[]): HTMLElement {
  const plusHaute = points.reduce((haut, p, rang) => (p.valeur > points[haut].valeur ? rang : haut), 0);
  const marques = (etendue: Etendue) =>
    points.filter((p) => p.valeur > 0).map((p) => {
      const largeur = Math.min(LARGEUR_MAX_DE_BARRE, ((DANS_LA_FICHE.largeur - MARGES.gauche - MARGES.droite) / points.length) * 0.7);
      const gauche = enX(points.indexOf(p), points.length, DANS_LA_FICHE) - largeur / 2;
      const base = DANS_LA_FICHE.hauteur - MARGES.bas;
      const haut = Math.min(enY(p.valeur, etendue, DANS_LA_FICHE), base - 1);
      const r = Math.min(ARRONDI, base - haut);
      const chemin = `M${gauche} ${base}V${haut + r}q0 ${-r} ${r} ${-r}H${gauche + largeur - r}q${r} 0 ${r} ${r}V${base}Z`;
      return trait('path', { d: chemin, class: p.signalee ? 'graphique-barre graphique-barre-signalee' : 'graphique-barre' });
    });
  return graphique(titre, axe, points, marques, new Set([plusHaute]));
}

export function courbe(titre: string, axe: string, points: Point[]): HTMLElement {
  return graphique(titre, axe, points, ligneEtPoints(points, DANS_LA_FICHE), new Set(points.keys()));
}

// Trop de points pour écrire chaque valeur : la plus haute, la plus basse et la dernière.
export function courbeDansLeTemps(titre: string, axe: string, points: Point[], taille = SUR_UN_ECRAN): HTMLElement {
  const extreme = (meilleure: (a: number, b: number) => boolean) => points.reduce((garde, p, rang) => (meilleure(p.valeur, points[garde].valeur) ? rang : garde), points.length - 1);
  const [haute, basse] = [extreme((a, b) => a > b), extreme((a, b) => a < b)];
  // La valeur basse s'écrit sous son point : au-dessus, la courbe la traverserait.
  return graphique(titre, axe, points, ligneEtPoints(points, taille), new Set([points.length - 1, haute, basse]), taille, basse === haute ? -1 : basse);
}

const ligneEtPoints = (points: Point[], taille: Taille) => (etendue: Etendue) => {
  const places = points.map((p, rang) => ({ x: enX(rang, points.length, taille), y: enY(p.valeur, etendue, taille) }));
  const ligne = trait('polyline', { points: places.map(({ x, y }) => `${x},${y}`).join(' '), class: 'graphique-ligne' });
  return [ligne, ...places.map(({ x, y }) => trait('circle', { cx: x, cy: y, r: 5, class: 'graphique-point' }))];
};

// Parts d'un tout, avec leur nom et leur valeur écrits : la couleur ne porte rien seule.
export function barreDeParts(titre: string, parts: { nom: string; part: number; texte: string; couleur: string }[]): HTMLElement {
  const presentes = parts.filter((p) => p.part > 0);
  const barre = element('div', { class: 'parts-barre', 'aria-hidden': 'true' }, ...presentes.map((p) => {
    const segment = element('span', { title: `${p.nom} : ${p.texte}` });
    segment.style.flexGrow = String(p.part);
    segment.style.background = p.couleur;
    return segment;
  }));
  const liste = element('ul', { class: 'parts-legende' }, ...presentes.map((p) => {
    const pastille = element('span', { class: 'carte-pastille', 'aria-hidden': 'true' });
    pastille.style.background = p.couleur;
    return element('li', {}, pastille, `${p.nom} : ${p.texte}`);
  }));
  return element('figure', { class: 'graphique' }, element('figcaption', {}, titre), barre, liste);
}
