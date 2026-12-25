// Le mode test (V15, U-0109, D-0274 point 5), sans dessin : réservé aux administrateurs.

export interface ParametreDuJeu {
  nom: string;
  unite: string;
  valeurDuFichier: unknown;
  valeur: unknown;
}

export interface MondeDEssai {
  version: string;
  region: string;
  jourDeJeu: number;
  parametres: ParametreDuJeu[];
  reglages: { nom: string; ancienneValeur: unknown; valeur: unknown; instantReelMs: number; jourDeJeu: number }[];
  vitesses: unknown[];
}

const LIGNES_MONTREES = 40;

// Un nombre s'écrit à la française ; une table garde l'écriture du fichier.
export function valeurEnTexte(valeur: unknown): string {
  return typeof valeur === 'number' ? String(valeur).replace('.', ',') : JSON.stringify(valeur);
}

// undefined si le texte n'est pas une valeur.
export function valeurSaisie(texte: string, modele: unknown): unknown {
  if (typeof modele === 'number') {
    const nombre = Number(texte.trim().replace(',', '.'));
    return texte.trim() === '' || !Number.isFinite(nombre) ? undefined : nombre;
  }
  try {
    return JSON.parse(texte);
  } catch {
    return undefined;
  }
}

export const estRegle = ({ valeur, valeurDuFichier }: ParametreDuJeu) => JSON.stringify(valeur) !== JSON.stringify(valeurDuFichier);

const sansAccent = (texte: string) => texte.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replaceAll('_', ' ');

// Sans recherche, les réglages déjà changés ; sinon, tous ceux dont le nom contient chaque mot.
export function chercher(parametres: ParametreDuJeu[], recherche: string): { trouves: ParametreDuJeu[]; caches: number } {
  const mots = sansAccent(recherche).split(/\s+/).filter((m) => m !== '');
  const tous = mots.length === 0 ? parametres.filter(estRegle) : parametres.filter(({ nom }) => mots.every((m) => sansAccent(nom).includes(m)));
  return { trouves: tous.slice(0, LIGNES_MONTREES), caches: Math.max(0, tous.length - LIGNES_MONTREES) };
}
