// Empreinte d'un état : identique pour deux états égaux, quel que soit l'ordre
// de leurs clés. Elle sert à vérifier qu'une partie rejouée retrouve exactement
// le même monde (D-0136, D-0138).

import { brasser, empreinteDuTexte } from '../hasard/mots32';

// Texte JSON dont les clés de chaque objet sont triées.
function jsonCanonique(valeur: unknown): string {
  if (Array.isArray(valeur)) {
    return `[${valeur.map((element) => (element === undefined ? 'null' : jsonCanonique(element))).join(',')}]`;
  }
  if (valeur !== null && typeof valeur === 'object') {
    const cles = Object.keys(valeur)
      .filter((cle) => (valeur as Record<string, unknown>)[cle] !== undefined)
      .sort();
    const paires = cles.map((cle) => `${JSON.stringify(cle)}:${jsonCanonique((valeur as Record<string, unknown>)[cle])}`);
    return `{${paires.join(',')}}`;
  }
  return JSON.stringify(valeur);
}

function enHexadecimal(mot: number): string {
  return mot.toString(16).padStart(8, '0'); // constante : 32 bits = 8 chiffres hexadécimaux
}

// Deux empreintes de 32 bits calculées différemment, mises bout à bout (64 bits) :
// une collision fortuite entre deux états différents devient négligeable.
export function empreinte(etat: unknown): string {
  const texte = jsonCanonique(etat);
  const premiere = empreinteDuTexte(texte);
  const seconde = brasser(empreinteDuTexte(`${texte.length}:${texte}`) ^ premiere);
  return enHexadecimal(premiere) + enHexadecimal(seconde);
}
