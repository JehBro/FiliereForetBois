/**
 * Données de test des bots. Ce sont des VALEURS DE TEST, choisies pour que les montants tombent
 * juste au centime. Les PARAMÈTRES d'I-0061 §16 ne sont jamais figés : chaque test passe les siens.
 * Seules les valeurs marquées FAIT (rendement matière S-0236, 4,18 offres par lot S-0174, part sous
 * contrat S-0172, taux de récolte S-0081 et S-0083) reprennent un chiffre sourcé.
 */
import type { Position, Tirage } from './contrat';

/** Euros vers centimes. */
export const euros = (montant: number) => Math.round(montant * 100);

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

/** Tirage qui rend toujours la même valeur. */
export const tirageConstant = (valeur: number): Tirage => ({ uniforme: () => valeur });

/** Un vendeur qui espère 200 € et n'accepte pas moins de 150 €. */
export const vendeur = (urgence: number, caractere = 1): Position => ({
  espoir: euros(200),
  limite: euros(150),
  urgence,
  caractere,
});

/** Un acheteur qui espère payer 150 € et ne paiera pas plus de 200 €. */
export const acheteur = (urgence: number, caractere = 1): Position => ({
  espoir: euros(150),
  limite: euros(200),
  urgence,
  caractere,
});

export const DUR = 0.5;
export const CONCILIANT = 2;
