// Petits graphiques de la fiche de parcelle. Une seule couleur par graphique, une bulle au
// survol, et les valeurs dans un tableau pour qui ne voit pas le dessin.

import { element } from './elements';

const ESPACE_SVG = 'http://www.w3.org/2000/svg';
const LARGEUR = 320;
const HAUTEUR = 150;
const MARGES = { haut: 20, bas: 34, gauche: 8, droite: 8 };
const LARGEUR_MAX_DE_BARRE = 24;
const ARRONDI = 4;

export interface Point {
  repere: string; // sous l'axe
  valeur: number;
  texte: string; // valeur écrite
}

function trait(nom: string, attributs: Record<string, string | number>, texte?: string): SVGElement {
  const noeud = document.createElementNS(ESPACE_SVG, nom);
  for (const [cle, valeur] of Object.entries(attributs)) noeud.setAttribute(cle, String(valeur));
  if (texte !== undefined) noeud.textContent = texte;
  return noeud;
}

const enX = (rang: number, nombre: number) => MARGES.gauche + ((rang + 0.5) * (LARGEUR - MARGES.gauche - MARGES.droite)) / nombre;

function enY(valeur: number, maximum: number): number {
  const base = HAUTEUR - MARGES.bas;
  return maximum === 0 ? base : base - (valeur / maximum) * (base - MARGES.haut);
}

// Cadre commun : axe, repères, zones de survol plus larges que les marques, tableau.
function graphique(titre: string, axe: string, points: Point[], marques: (maximum: number) => SVGElement[], ecrites: ReadonlySet<number>): HTMLElement {
  const maximum = Math.max(...points.map((p) => p.valeur));
  const base = HAUTEUR - MARGES.bas;
  const svg = trait('svg', { viewBox: `0 0 ${LARGEUR} ${HAUTEUR}`, 'aria-hidden': 'true' });
  svg.append(trait('line', { x1: MARGES.gauche, x2: LARGEUR - MARGES.droite, y1: base, y2: base, class: 'graphique-axe' }), ...marques(maximum));
  const bulle = element('p', { class: 'graphique-bulle', hidden: '' });
  points.forEach((p, rang) => {
    const x = enX(rang, points.length);
    svg.append(trait('text', { x, y: base + 14, class: 'graphique-repere' }, p.repere));
    if (ecrites.has(rang)) svg.append(trait('text', { x, y: enY(p.valeur, maximum) - 7, class: 'graphique-valeur' }, p.texte));
    const largeur = (LARGEUR - MARGES.gauche - MARGES.droite) / points.length;
    const zone = trait('rect', { x: x - largeur / 2, y: 0, width: largeur, height: base, class: 'graphique-zone' });
    zone.addEventListener('pointerenter', () => {
      bulle.hidden = false;
      bulle.textContent = `${p.repere} : ${p.texte}`;
      bulle.style.left = `${Math.min(80, Math.max(20, (x / LARGEUR) * 100))}%`;
    });
    zone.addEventListener('pointerleave', () => (bulle.hidden = true));
    svg.append(zone);
  });
  svg.append(trait('text', { x: LARGEUR / 2, y: HAUTEUR - 4, class: 'graphique-repere' }, axe));
  const tableau = element('table', {}, element('caption', {}, titre));
  tableau.append(...points.map((p) => element('tr', {}, element('th', { scope: 'row' }, p.repere), element('td', {}, p.texte))));
  return element('figure', { class: 'graphique' }, element('figcaption', {}, titre), svg as unknown as Node, bulle, element('div', { class: 'invisible' }, tableau));
}

export function histogramme(titre: string, axe: string, points: Point[]): HTMLElement {
  const plusHaute = points.reduce((haut, p, rang) => (p.valeur > points[haut].valeur ? rang : haut), 0);
  const marques = (maximum: number) =>
    points.filter((p) => p.valeur > 0).map((p) => {
      const largeur = Math.min(LARGEUR_MAX_DE_BARRE, ((LARGEUR - MARGES.gauche - MARGES.droite) / points.length) * 0.7);
      const gauche = enX(points.indexOf(p), points.length) - largeur / 2;
      const base = HAUTEUR - MARGES.bas;
      const haut = Math.min(enY(p.valeur, maximum), base - 1);
      const r = Math.min(ARRONDI, base - haut);
      const chemin = `M${gauche} ${base}V${haut + r}q0 ${-r} ${r} ${-r}H${gauche + largeur - r}q${r} 0 ${r} ${r}V${base}Z`;
      return trait('path', { d: chemin, class: 'graphique-barre' });
    });
  return graphique(titre, axe, points, marques, new Set([plusHaute]));
}

export function courbe(titre: string, axe: string, points: Point[]): HTMLElement {
  const marques = (maximum: number) => {
    const places = points.map((p, rang) => ({ x: enX(rang, points.length), y: enY(p.valeur, maximum) }));
    const ligne = trait('polyline', { points: places.map(({ x, y }) => `${x},${y}`).join(' '), class: 'graphique-ligne' });
    return [ligne, ...places.map(({ x, y }) => trait('circle', { cx: x, cy: y, r: 5, class: 'graphique-point' }))];
  };
  return graphique(titre, axe, points, marques, new Set(points.keys()));
}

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
