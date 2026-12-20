// Hasard à graine : la seule source d'aléa du noyau.
//
// D-0136 : une seule source de hasard, à graine, pour que la même partie
// donne exactement le même résultat sur le serveur, sur le poste de
// développement et dans les navigateurs.
// D-0138 : l'état du générateur fait partie des photos de la partie ; il est
// donc fait de données simples, sérialisables en JSON.
//
// Générateur : xoshiro128** (Blackman et Vigna, domaine public), choisi parce
// qu'il n'utilise que des opérations entières sur 32 bits, exactes en
// JavaScript. Son état de départ est rempli par splitmix32.

import { brasser, empreinteDuTexte, estMot32, NOMBRE_DE_MOTS_32, rotationGauche } from './mots32';

/** État du générateur : quatre mots de 32 bits. Jamais modifié en place. */
export interface EtatHasard {
  readonly mots: readonly [number, number, number, number];
}

function verifierGraine(graine: number, nom: string): void {
  if (!estMot32(graine)) {
    throw new RangeError(`${nom} refusée : ${graine} n'est pas un entier de 0 à 2^32 - 1`);
  }
}

/** Une étape de splitmix32 : sert seulement à remplir l'état de départ. */
function etapeSplitmix(compteur: number): { compteur: number; sortie: number } {
  const suivant = (compteur + 0x9e3779b9) >>> 0; // constante : incrément de splitmix32 (nombre d'or)
  return { compteur: suivant, sortie: brasser(suivant) };
}

export function creerHasard(graine: number): EtatHasard {
  verifierGraine(graine, 'graine');
  const premier = etapeSplitmix(graine);
  const deuxieme = etapeSplitmix(premier.compteur);
  const troisieme = etapeSplitmix(deuxieme.compteur);
  const quatrieme = etapeSplitmix(troisieme.compteur);
  return { mots: [premier.sortie, deuxieme.sortie, troisieme.sortie, quatrieme.sortie] };
}

/** Un mot de 32 bits tiré par xoshiro128**, et l'état suivant. */
function tirerMot(etat: EtatHasard): { mot: number; etat: EtatHasard } {
  const [a, b, c, d] = etat.mots;
  const mot = Math.imul(rotationGauche(Math.imul(b, 5), 7), 9) >>> 0; // constante : sortie de xoshiro128**
  const decale = (b << 9) >>> 0; // constante : xoshiro128**
  const c1 = (c ^ a) >>> 0;
  const d1 = (d ^ b) >>> 0;
  const b1 = (b ^ c1) >>> 0;
  const a1 = (a ^ d1) >>> 0;
  const c2 = (c1 ^ decale) >>> 0;
  const d2 = rotationGauche(d1, 11); // constante : xoshiro128**
  return { mot, etat: { mots: [a1, b1, c2, d2] } };
}

// Tire un entier entre min et max inclus, avec la même chance pour chaque valeur.
// Les mots qui créeraient un biais (reste de la division) sont rejetés et on
// en tire un autre : la suite reste déterministe, seul le nombre de mots
// consommés varie.
export function tirerEntier(
  etat: EtatHasard,
  min: number,
  max: number,
): { valeur: number; etat: EtatHasard } {
  if (!Number.isSafeInteger(min) || !Number.isSafeInteger(max) || min > max) {
    throw new RangeError(`bornes refusées : [${min}, ${max}]`);
  }
  const etendue = max - min + 1;
  if (etendue > NOMBRE_DE_MOTS_32) {
    throw new RangeError(`bornes refusées : plus de 2^32 valeurs entre ${min} et ${max}`);
  }
  const limiteSansBiais = NOMBRE_DE_MOTS_32 - (NOMBRE_DE_MOTS_32 % etendue);
  let tirage = tirerMot(etat);
  while (tirage.mot >= limiteSansBiais) {
    tirage = tirerMot(tirage.etat);
  }
  return { valeur: min + (tirage.mot % etendue), etat: tirage.etat };
}

// Graine propre à un objet et à une date (estimation d'une parcelle, flou
// d'une prévision). Elle ne dépend que de ses trois arguments, donc pas de
// l'ordre dans lequel les objets sont lus (ARCHITECTURE §3, règle 3).
export function deriverGraine(grainePartie: number, identiteObjet: string, jourDeJeu: number): number {
  verifierGraine(grainePartie, 'graine de partie');
  if (!estMot32(jourDeJeu)) {
    throw new RangeError(`jour de jeu refusé : ${jourDeJeu}`);
  }
  // brasser est une bijection : à objet égal, deux parties ou deux dates
  // différentes donnent toujours deux graines différentes.
  const avecLaPartie = brasser(empreinteDuTexte(identiteObjet) ^ grainePartie);
  return brasser(avecLaPartie ^ jourDeJeu);
}
