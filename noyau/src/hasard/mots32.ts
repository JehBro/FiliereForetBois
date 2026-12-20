// Opérations sur des entiers non signés de 32 bits.
//
// D-0136 : le hasard doit donner exactement la même suite partout. On
// n'utilise donc que des opérations entières dont le résultat est fixé par
// la norme JavaScript (décalages, ou exclusif, Math.imul), jamais de calcul
// à virgule.

/** Nombre de valeurs distinctes d'un mot de 32 bits. */
export const NOMBRE_DE_MOTS_32 = 4294967296; // constante : 2 puissance 32

export function estMot32(valeur: number): boolean {
  return Number.isInteger(valeur) && valeur >= 0 && valeur < NOMBRE_DE_MOTS_32;
}

/** Rotation à gauche des bits d'un mot. */
export function rotationGauche(mot: number, decalage: number): number {
  return ((mot << decalage) | (mot >>> (32 - decalage))) >>> 0; // constante : largeur du mot en bits
}

// Brasse les bits d'un mot (finaliseur de MurmurHash3, domaine public).
// C'est une bijection : deux mots différents donnent toujours deux résultats
// différents, ce qui garantit que deux graines différentes restent différentes.
export function brasser(mot: number): number {
  let x = mot >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b); // constante : finaliseur MurmurHash3
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35); // constante : finaliseur MurmurHash3
  return (x ^ (x >>> 16)) >>> 0; // constante : finaliseur MurmurHash3
}

/** Empreinte d'un texte sur 32 bits (FNV-1a, domaine public). */
export function empreinteDuTexte(texte: string): number {
  let empreinte = 0x811c9dc5; // constante : base de FNV-1a 32 bits
  for (let i = 0; i < texte.length; i++) {
    empreinte = Math.imul(empreinte ^ texte.charCodeAt(i), 0x01000193); // constante : multiplicateur de FNV-1a 32 bits
  }
  return empreinte >>> 0;
}
