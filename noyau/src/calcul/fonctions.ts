// Fonctions mathématiques du noyau, au résultat identique dans tous les moteurs.
//
// D-0136 : Math.exp, Math.log, Math.pow et l'opérateur puissance peuvent
// donner des résultats différents selon le moteur JavaScript (S-0165). On les
// recalcule ici avec les seules opérations + - × ÷, que la norme IEEE 754
// impose correctement arrondies, donc identiques partout. Les multiplications
// et divisions par 2 sont exactes.

const LN2 = 0.6931471805599453; // constante : logarithme népérien de 2, arrondi au double le plus proche
const TERMES_DE_SERIE = 30; // constante : nombre de termes des séries, largement au-delà de la précision d'un double

// 2 puissance n, n entier, par multiplications ou divisions exactes par 2.
function puissanceDeDeux(n: number): number {
  let resultat = 1;
  const facteur = n >= 0 ? 2 : 0.5; // constante : base 2
  for (let i = 0; i < Math.abs(n); i++) resultat *= facteur;
  return resultat;
}

// Exponentielle : x = n × ln 2 + r avec |r| ≤ ln 2 / 2, puis série de Taylor de e^r.
export function exponentielle(x: number): number {
  if (!Number.isFinite(x)) throw new RangeError(`exponentielle : argument non fini ${x}`);
  const n = Math.round(x / LN2);
  const r = x - n * LN2;
  let terme = 1;
  let somme = 1;
  for (let i = 1; i <= TERMES_DE_SERIE; i++) {
    terme = (terme * r) / i;
    somme += terme;
  }
  return somme * puissanceDeDeux(n);
}

// Logarithme népérien : x = m × 2^e avec m dans [1, 2[, puis
// ln m = 2 × atanh((m − 1) / (m + 1)), série qui converge vite car le quotient reste sous 1/3.
export function logarithme(x: number): number {
  if (!Number.isFinite(x) || x <= 0) throw new RangeError(`logarithme : argument hors domaine ${x}`);
  let mantisse = x;
  let exposant = 0;
  while (mantisse >= 2) { // constante : base 2
    mantisse /= 2; // constante : base 2
    exposant += 1;
  }
  while (mantisse < 1) {
    mantisse *= 2; // constante : base 2
    exposant -= 1;
  }
  const z = (mantisse - 1) / (mantisse + 1);
  const zCarre = z * z;
  let puissanceImpaire = z;
  let somme = 0;
  for (let i = 0; i < TERMES_DE_SERIE; i++) {
    somme += puissanceImpaire / (2 * i + 1); // constante : rangs impairs de la série de atanh
    puissanceImpaire *= zCarre;
  }
  return 2 * somme + exposant * LN2; // constante : ln m = 2 × atanh(z)
}

const DEGRES_DU_DEMI_TOUR = 180; // constante : unité d'angle
const PI = 3.141592653589793; // constante : arrondi au double le plus proche

// Sinus et cosinus d'un angle de 0 à 90 degrés, par leurs séries de Taylor.
export function sinusEtCosinus(degres: number): { sinus: number; cosinus: number } {
  if (!(degres >= 0 && degres <= DEGRES_DU_DEMI_TOUR / 2)) throw new RangeError(`angle refusé : ${degres}`); // constante : un angle droit
  const x = (degres * PI) / DEGRES_DU_DEMI_TOUR;
  let terme = 1;
  const sommes = [0, 0];
  for (let i = 0; i < TERMES_DE_SERIE; i++) {
    // Les termes pairs font le cosinus, les impairs le sinus ; le signe change tous les deux rangs.
    sommes[i % 2] += Math.floor(i / 2) % 2 === 0 ? terme : -terme; // constante : parité
    terme = (terme * x) / (i + 1);
  }
  return { cosinus: sommes[0], sinus: sommes[1] };
}

// base puissance exposant, pour une base positive ou nulle.
export function puissance(base: number, exposant: number): number {
  if (!Number.isFinite(base) || base < 0) throw new RangeError(`puissance : base hors domaine ${base}`);
  if (base === 0) {
    if (exposant <= 0) throw new RangeError(`puissance : 0 à la puissance ${exposant}`);
    return 0;
  }
  return exponentielle(exposant * logarithme(base));
}
