// Valeur des actifs et valeur nette du joueur.
//
// D-0026 : valeur nette = trésorerie + valeur des actifs.
// D-0063 : un actif vaut la moyenne des transactions de sa catégorie sur
// duree_moyenne, hors transactions d'un acteur avec lui-même.
// D-0131 (point 13) : sans transaction, il vaut sa valeur de référence réelle.

export interface TransactionDActif {
  categorie: string;
  jour: number;
  prixCentimes: number;
  vendeur: number;
  acheteur: number;
}

export interface Actif {
  id: number;
  categorie: string;
}

export function valeurDUnActif(
  actif: Actif,
  transactions: TransactionDActif[],
  jour: number,
  dureeMoyenneJours: number,
  valeurDeReference: Record<string, number>,
): number {
  const retenues = transactions.filter(
    (t) => t.categorie === actif.categorie && t.vendeur !== t.acheteur && dansLaFenetre(t.jour, jour, dureeMoyenneJours),
  );
  if (retenues.length === 0) {
    const reference = valeurDeReference[actif.categorie];
    if (reference === undefined) throw new RangeError(`catégorie sans valeur de référence : ${actif.categorie}`);
    return reference;
  }
  const somme = retenues.reduce((total, t) => total + t.prixCentimes, 0);
  return Math.round(somme / retenues.length);
}

export function valeurNette(
  tresorerieCentimes: number,
  actifs: Actif[],
  transactions: TransactionDActif[],
  jour: number,
  dureeMoyenneJours: number,
  valeurDeReference: Record<string, number>,
): number {
  return actifs.reduce(
    (total, actif) => total + valeurDUnActif(actif, transactions, jour, dureeMoyenneJours, valeurDeReference),
    tresorerieCentimes,
  );
}

// Fenêtre glissante [jour − fenetreJours, jour] ; D-0207 M7 : les bords comptent.
export function dansLaFenetre(jourTransaction: number, jour: number, fenetreJours: number): boolean {
  const age = jour - jourTransaction;
  return age >= 0 && age <= fenetreJours;
}
