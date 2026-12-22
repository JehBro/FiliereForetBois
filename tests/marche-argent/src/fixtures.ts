/**
 * Données de test du marché, de l'argent et des règles publiques. Ce sont des VALEURS DE TEST,
 * choisies pour que les montants tombent juste au centime, sauf dans les tests d'arrondi (D-0204). Quand une valeur reprend un chiffre sourcé (taux de CVO,
 * impôt sur les sociétés, amende L163-2), la source est citée, mais aucun test ne fige un PARAMÈTRE.
 */
import type { Tirage } from './contrat';

/** Euros vers centimes. */
export const euros = (montant: number) => Math.round(montant * 100);

export const UN_AN = 365; // D-0183

/** Hasard de test, déterministe (mulberry32). Le jeu prend son hasard dans le socle (D-0136). */
export function tirageDeTest(graine: number): Tirage {
  let a = graine >>> 0;
  return {
    uniforme() {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
  };
}

/** Tirage qui rend toujours la même valeur : pour forcer ou empêcher un contrôle. */
export const tirageConstant = (valeur: number): Tirage => ({ uniforme: () => valeur });

/** Vérifie un refus sans le confondre avec un module pas encore construit. */
export function verifierRefus(appel: () => unknown): void {
  let erreur: unknown = null;
  try {
    appel();
  } catch (e) {
    erreur = e;
  }
  if (erreur === null) throw new Error("aucun refus : l'appel a été accepté");
  if (erreur instanceof Error && /pas encore construit/.test(erreur.message)) throw erreur;
}

/** Mélange déterministe d'une liste (pour vérifier que l'ordre de dépôt ne compte pas). */
export function melanger<T>(liste: T[], graine: number): T[] {
  const tirage = tirageDeTest(graine);
  const copie = [...liste];
  for (let i = copie.length - 1; i > 0; i--) {
    const j = Math.floor(tirage.uniforme() * (i + 1));
    [copie[i], copie[j]] = [copie[j], copie[i]];
  }
  return copie;
}
