// Argent du jeu, compté en centimes d'euro entiers.
//
// D-0136 : l'argent se compte en centimes entiers, pour que le même calcul
// donne exactement le même résultat sur le serveur, sur le poste de
// développement et dans chaque navigateur. Des euros à virgule perdraient
// des fractions de centime (0.1 + 0.2 !== 0.3).

/** Un montant en centimes d'euro. Toujours un entier représentable exactement. */
export type Centimes = number;

// Construit un montant.
// On refuse au lieu d'arrondir : une fraction de centime signale une erreur
// de calcul en amont, qu'un arrondi silencieux cacherait.
export function centimes(valeur: number): Centimes {
  if (!Number.isSafeInteger(valeur)) {
    throw new RangeError(
      `montant refusé : ${valeur} n'est pas un nombre entier de centimes représentable exactement`,
    );
  }
  return valeur;
}

export function additionner(a: Centimes, b: Centimes): Centimes {
  return centimes(centimes(a) + centimes(b));
}

export function soustraire(a: Centimes, b: Centimes): Centimes {
  return centimes(centimes(a) - centimes(b));
}

// Un taux s'exprime en dix-millièmes (0,33 % = 33), pour calculer en entiers
// (ARCHITECTURE §8.2, D-0136).
export const DIX_MILLIEMES = 10_000; // constante : unité des taux

// Convertit un taux entre 0 et 1 du fichier de paramètres en dix-millièmes entiers.
export function tauxEnDixMilliemes(taux: number): number {
  if (!Number.isFinite(taux)) throw new RangeError(`taux refusé : ${taux}`);
  return Math.round(taux * DIX_MILLIEMES);
}

// D-0204 : un taux appliqué à un montant s'arrondit au centime le plus proche,
// la moitié vers le haut. Le calcul se fait en entiers : montant × taux / 10 000.
// Une moitié exacte sur un montant négatif n'est pas tranchée par D-0204 : refusée.
export function appliquerTaux(montant: Centimes, tauxEnDixMilliemesEntier: number): Centimes {
  centimes(montant);
  if (!Number.isSafeInteger(tauxEnDixMilliemesEntier)) {
    throw new RangeError(`taux refusé : ${tauxEnDixMilliemesEntier} n'est pas un entier de dix-millièmes`);
  }
  const produit = montant * tauxEnDixMilliemesEntier;
  if (!Number.isSafeInteger(produit)) throw new RangeError(`montant × taux trop grand : ${montant} × ${tauxEnDixMilliemesEntier}`);
  const reste = ((produit % DIX_MILLIEMES) + DIX_MILLIEMES) % DIX_MILLIEMES;
  const partieEntiere = (produit - reste) / DIX_MILLIEMES;
  const moitie = DIX_MILLIEMES / 2; // constante : la moitié d'un centime, en dix-millièmes
  if (produit < 0 && reste === moitie) {
    throw new RangeError('moitié de centime sur un montant négatif : arrondi non tranché (D-0204)');
  }
  return centimes(reste >= moitie ? partieEntiere + 1 : partieEntiere);
}
