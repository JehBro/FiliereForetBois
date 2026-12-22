// Tirage en cloche du noyau : une seule fonction pour tout le jeu (ARCHITECTURE §3).
//
// D-0200 : on additionne 12 tirages uniformes sur [0, 1[ (loi d'Irwin-Hall,
// moyenne 6, écart-type 1) et on retire 6. Le résultat est proche d'une loi
// normale centrée réduite, borné à ±6. Ni logarithme ni trigonométrie : même
// résultat sur toutes les machines (D-0136).
// Repris par D-0205 (erreur d'estimation) et D-0206 (vitesse de dégradation).

const NOMBRE_DE_TIRAGES = 12; // constante : D-0200, 12 tirages uniformes
const MOYENNE_DE_LA_SOMME = 6; // constante : moyenne de 12 tirages uniformes sur [0, 1[

// `uniforme` rend un réel de [0, 1[ ; il est appelé 12 fois, dans l'ordre.
export function ecartEnCloche(uniforme: () => number): number {
  let somme = 0;
  for (let i = 0; i < NOMBRE_DE_TIRAGES; i++) somme += uniforme();
  return somme - MOYENNE_DE_LA_SOMME;
}
