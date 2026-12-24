// D'où vient l'argent du joueur, tel que le score le montre (D-0115, D-0312).

import type { Centimes } from '../argent/argent';

export type OffreBoutique = 'sans_avantage' | 'avec_credits';

const ACHETEE = 'achetee';

export const partsDuScore = (offre: OffreBoutique): string[] => ['marche', 'primes', 'filet', ...(offre === 'avec_credits' ? [ACHETEE] : [])];

// D-0312 : un crédit acheté ne fait monter dans aucun classement.
export const montantPourLeClassement = (parts: Record<string, Centimes>): Centimes => Object.entries(parts).reduce((somme, [part, montant]) => (part === ACHETEE ? somme : somme + montant), 0);
