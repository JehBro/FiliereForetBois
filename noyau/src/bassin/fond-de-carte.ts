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
  largeur: number; // en cellules ; la fenêtre carrée qui contient le bassin
  hauteur: number;
  // Une altitude toutes les `pasCellules` cellules, ligne par ligne. Le premier point est à
  // `origineCellules` du coin de la fenêtre, en x comme en y : le relief couvre aussi les
  // alentours.
  relief: { pasCellules: number; origineCellules: number; largeur: number; hauteur: number; altitudesM: number[] };
  // Alentours du bassin, pour remplir l'écran : rien n'y est jouable. Rang dans
  // `occupations`, et type de peuplement en forêt (0 ailleurs).
  alentours: { pasCellules: number; origineCellules: number; largeur: number; hauteur: number; occupation: Plages; type: Plages };
  // Rang dans `occupations` ; la cellule hors du bassin y a son propre rang.
  occupation: Plages;
  occupations: string[];
  // 0 hors forêt, sinon rang de l'unité ou du massif + 1.
  unite: Plages;
  massif: Plages;
  typeDuMassif: string[]; // type de peuplement le plus étendu de chaque massif
  unites: UniteDuFond[];
  // Segments [x1, y1, x2, y2, …] en mètres, par sorte de route.
  routes: Record<string, number[]>;
  // Même forme, par ordre du cours d'eau : « 1 » pour un ruisseau de tête, plus pour une rivière.
  coursDEau: Record<string, number[]>;
  placesDeDepot: number[]; // [x, y, …] en mètres
  scieries: ScierieDuFond[];
}
