// Scieries : produire, importer (D-0184, I-0061 §9).

// Un poste de moins après assez de semaines de marge négative, un de plus quand la
// marge redevient positive, entre zéro et le maximum.
export function postesDeLaSemaine(
  postes: number,
  postesMax: number,
  semainesDeMargeNegative: number,
  margeActuelle: number,
  semainesSeuil: number,
): number {
  if (margeActuelle < 0 && semainesDeMargeNegative >= semainesSeuil) return Math.max(0, postes - 1);
  if (margeActuelle > 0) return Math.min(postesMax, postes + 1);
  return postes;
}

// R07-07 : l'import est une offre comme une autre, venue du marché extérieur.
export function importer(meilleurPrixRenduBassin: number, prixExterieur: number, transport: number): boolean {
  return meilleurPrixRenduBassin > prixExterieur + transport;
}
