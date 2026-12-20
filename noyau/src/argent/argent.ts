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
