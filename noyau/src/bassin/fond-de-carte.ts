// Fond de carte : ce que le navigateur affiche du bassin au premier jour (V1, D-0264).
//
// Tiré du paquet de bassin par l'outil de préparation, bien plus léger que lui : le
// territoire est une grille d'images, pas une liste de polygones. Il ne contient que ce qui
// se voit du ciel ou sur une carte publique : ni volume, ni valeur, ni nom de propriétaire.

// Suite de couples [valeur, nombre de cellules], ligne par ligne depuis le coin nord-ouest.
export type Plages = number[];

export type StadeDeCroissance = 'semis' | 'fourre' | 'perchis' | 'jeune_futaie' | 'futaie_adulte' | 'gros_bois';
export type GroupeDArbres = 'pins' | 'epicea_sapin' | 'douglas_meleze' | 'chene_chataignier' | 'hetre_peuplier';

export interface UniteDuFond {
  type: string; // type de peuplement, « 1 » à « 7 »
  publique: boolean;
  surfaceHa: number;
  desserte: string;
  stade: StadeDeCroissance;
  taillis: boolean;
  tigesHa: number;
  // Part de chaque groupe d'arbres, en pour cent (D-0276 point 2).
  arbres: Partial<Record<GroupeDArbres, number>>;
}

export interface ScierieDuFond {
  id: string;
  taille: string;
  x: number;
  y: number;
}

export interface FondDeCarte {
  region: string;
  pasM: number;
  largeur: number; // en cellules
  hauteur: number;
  // Une altitude toutes les `pasCellules` cellules, ligne par ligne.
  relief: { pasCellules: number; largeur: number; hauteur: number; altitudesM: number[] };
  // Rang dans `occupations`.
  occupation: Plages;
  occupations: string[];
  // 0 hors forêt, sinon rang de l'unité ou du massif + 1.
  unite: Plages;
  massif: Plages;
  typeDuMassif: string[]; // type de peuplement le plus étendu de chaque massif
  unites: UniteDuFond[];
  // Segments [x1, y1, x2, y2, …] en mètres, par sorte de route.
  routes: Record<string, number[]>;
  placesDeDepot: number[]; // [x, y, …] en mètres
  scieries: ScierieDuFond[];
}
