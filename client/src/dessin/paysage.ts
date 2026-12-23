// Paysage schématique d'une région : la largeur de la montagne, de la colline et de la plaine,
// et la part du sol couverte d'arbres, suivent les chiffres reçus du serveur.
// Rien d'autre n'est une information : ni les essences, ni les lieux (D-0278, bassin fictif).

import type { Relief } from '../vues/premier-lancement';

const HAUTEUR = 100;
const PAS = 4;
const SOL = 88;
const LARGEUR_DU_PASSAGE = 16;
// Hauteur et largeur des bosses de chaque relief, en unités du dessin.
const FORMES = { montagne: { hauteur: 68, largeur: 24 }, colline: { hauteur: 26, largeur: 40 }, plaine: { hauteur: 5, largeur: 90 } };
const ORDRE = ['montagne', 'colline', 'plaine'] as const;

export function paysage(relief: Relief, partBoisee: number, largeur: number): string {
  const fond = ligne(largeur, (x) => SOL - 8 - 0.62 * altitude(x + 37, largeur, relief, 5));
  const devant = (x: number) => SOL - altitude(x, largeur, relief, 1);
  return (
    `<svg viewBox="0 0 ${largeur} ${HAUTEUR}" preserveAspectRatio="xMidYMax slice" xmlns="http://www.w3.org/2000/svg">` +
    `<path class="paysage-lointain" d="${fond}"/><path class="paysage-sol" d="${ligne(largeur, devant)}"/>` +
    `<g class="paysage-arbres">${arbres(largeur, relief, partBoisee, devant)}</g></svg>`
  );
}

function ligne(largeur: number, y: (x: number) => number): string {
  let points = `M0 ${HAUTEUR}`;
  for (let x = 0; x <= largeur; x += PAS) points += `L${x} ${y(x).toFixed(1)}`;
  return `${points}L${largeur} ${HAUTEUR}Z`;
}

// La montagne à gauche, la plaine à droite, avec un passage doux de l'une à l'autre.
function altitude(x: number, largeur: number, relief: Relief, graine: number): number {
  let somme = 0;
  let debut = 0;
  for (const nom of ORDRE) {
    const fin = debut + relief[nom] * largeur;
    const entree = debut === 0 ? 1 : passage(x, debut);
    const sortie = nom === 'plaine' ? 0 : passage(x, fin);
    const { hauteur, largeur: bosse } = FORMES[nom];
    // Des crêtes pointues en montagne, des formes rondes ailleurs.
    const forme = nom === 'montagne' ? 1 - Math.abs(2 * bruit(x / bosse, graine) - 1) : bruit(x / bosse, graine);
    somme += Math.max(0, entree - sortie) * hauteur * (0.35 + 0.65 * forme);
    debut = fin;
  }
  return somme;
}

// 0 avant la limite entre deux reliefs, 1 après. Une limite proche du bord gauche se passe plus vite.
function passage(x: number, limite: number): number {
  const demi = Math.min(LARGEUR_DU_PASSAGE, limite) + 1;
  return adouci((x - limite + demi) / (2 * demi));
}

function arbres(largeur: number, relief: Relief, partBoisee: number, sol: (x: number) => number): string {
  const emplacements = Math.floor(largeur / PAS);
  // Les bois se suivent par bosquets : on garde les emplacements où le bruit est le plus fort.
  const bosquets = Array.from({ length: emplacements }, (_, i) => ({ i, force: bruit(i / 3, 11) + 0.5 * hasard(i, 13) }));
  const boises = bosquets.sort((a, b) => b.force - a.force).slice(0, Math.round(partBoisee * emplacements));
  return boises
    .map(({ i }) => {
      const x = i * PAS + PAS / 2;
      const taille = 6 + 4 * hasard(i, 17);
      return x < relief.montagne * largeur ? conifere(x, sol(x) + 1, taille) : feuillu(x, sol(x) + 1, taille);
    })
    .join('');
}

function conifere(x: number, y: number, taille: number): string {
  return `<path d="M${x} ${(y - taille * 1.4).toFixed(1)}l${(taille * 0.38).toFixed(1)} ${(taille * 1.4).toFixed(1)}h-${(taille * 0.76).toFixed(1)}z"/>`;
}

function feuillu(x: number, y: number, taille: number): string {
  return `<ellipse cx="${x}" cy="${(y - taille * 0.6).toFixed(1)}" rx="${(taille * 0.42).toFixed(1)}" ry="${(taille * 0.55).toFixed(1)}"/>`;
}

// Le même paysage à chaque affichage : un hasard fixe, sans rapport avec celui du jeu.
function hasard(i: number, graine: number): number {
  let h = Math.imul(i + 1, 374761393) ^ Math.imul(graine, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 2 ** 32;
}

function bruit(t: number, graine: number): number {
  const i = Math.floor(t);
  return hasard(i, graine) + (hasard(i + 1, graine) - hasard(i, graine)) * adouci(t - i);
}

function adouci(t: number): number {
  const borne = Math.min(1, Math.max(0, t));
  return borne * borne * (3 - 2 * borne);
}
