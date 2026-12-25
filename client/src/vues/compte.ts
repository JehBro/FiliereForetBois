// Le compte du joueur (V14, U-0108, U-0013, U-0014, D-0074, D-0263 point 6) et ses réglages (V20,
// D-0274 point 6), sans dessin. Phrases courtes, lisibles par un enfant.

import { taillesDeTexte } from './charte';

export interface Compte {
  email: string;
  pseudonyme: string;
  // Délai avant que l'adresse d'un compte supprimé soit effacée.
  joursAvantEffacement: number;
  administrateur: boolean;
}

export const CE_QUE_NOUS_GARDONS = [
  'Votre adresse e-mail, pour vous envoyer le lien de connexion.',
  'Votre pseudonyme, le nom que voient les autres joueurs.',
  'Votre partie et la liste de vos décisions.',
  'Vos remarques sur le jeu, si vous en envoyez.',
];

export function phraseDeLaSuppression({ joursAvantEffacement }: Compte): string {
  return `Votre partie et votre pseudonyme disparaissent tout de suite. Votre adresse e-mail est effacée au bout de ${joursAvantEffacement} jours. On ne peut pas revenir en arrière.`;
}

export const PHRASE_DU_RECOMMENCEMENT = 'Votre partie actuelle est effacée : argent, forêts, scierie, objectifs. Vous choisissez ensuite un nouveau départ. On ne peut pas revenir en arrière.';

export function nomDuFichier(contenu: string, aujourdhui: Date): string {
  return `foretbois-${contenu}-${aujourdhui.toISOString().slice(0, 10)}.json`;
}

// V20 : ce que chaque joueur règle pour lui (D-0276 point 7, D-0329 P4). Aucun son en janvier.
export function reglagesDeV20(): ('taille_du_texte' | 'animations')[] {
  return ['taille_du_texte', 'animations'];
}

// Rangé dans le navigateur ; sans choix, les animations sont visibles.
export const animationsCoupees = (range: string | null): boolean => range === 'non';

const NOMS_DES_TAILLES = ['Normale', 'Grande', 'Très grande'];

export function choixDeLaTaille(): { taille: number; nom: string }[] {
  return taillesDeTexte().map((taille, rang) => ({ taille, nom: NOMS_DES_TAILLES[rang] }));
}

// Ce qui était rangé dans le navigateur peut dater d'une autre version du jeu.
export function tailleRangee(texte: string | null): number {
  const taille = Number(texte);
  return taillesDeTexte().includes(taille) ? taille : 1;
}
