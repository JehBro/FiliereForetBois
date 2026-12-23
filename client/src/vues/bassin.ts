// Le bassin tel que la carte le montre (V1) : lecture du fond de carte, calques de couleur,
// légende, info-bulle et sélection. Aucun dessin ici.

import type { FondDeCarte, Plages, UniteDuFond } from '../../../noyau/src/bassin/fond-de-carte';
import type { NiveauDeZoom } from './carte';

// D-0264 point 3 : un seul calque de couleur à la fois. Les aléas, les stocks et les forêts
// à vendre viendront avec la vue de la partie.
export type CalqueDeCouleur = 'type' | 'propriete' | 'desserte';

export interface EntreeDeLegende {
  libelle: string;
  couleur: string;
}

export const CALQUES_DE_COULEUR: { id: CalqueDeCouleur; libelle: string }[] = [
  { id: 'type', libelle: 'Type de peuplement' },
  { id: 'propriete', libelle: 'Propriété' },
  { id: 'desserte', libelle: 'Desserte' },
];

const TYPES: Record<string, EntreeDeLegende> = {
  '1': { libelle: 'Chênes', couleur: '#c49a3a' },
  '2': { libelle: 'Autres feuillus', couleur: '#9cbf5b' },
  '3': { libelle: 'Feuillus irréguliers', couleur: '#5f9d63' },
  '4': { libelle: 'Résineux de plantation', couleur: '#3f8fa8' },
  '5': { libelle: 'Résineux de montagne', couleur: '#2b5f75' },
  '6': { libelle: 'Taillis', couleur: '#cc8763' },
  '7': { libelle: 'Peupleraie', couleur: '#b7a0cf' },
};

const PROPRIETES: Record<string, EntreeDeLegende> = {
  miennes: { libelle: 'Mes parcelles', couleur: '#d55e00' },
  publique: { libelle: 'Forêt publique', couleur: '#2f7f68' },
  privee: { libelle: 'Forêt privée', couleur: '#a9cba0' },
};

const DESSERTES: Record<string, EntreeDeLegende> = {
  route_empierree: { libelle: 'Route empierrée', couleur: '#3d7a4e' },
  piste: { libelle: 'Piste', couleur: '#d9b13b' },
  sans_desserte: { libelle: 'Sans desserte', couleur: '#b05a34' },
};

const OCCUPATIONS: Record<string, EntreeDeLegende> = {
  foret: { libelle: 'Forêt', couleur: '#a9cba0' },
  agricole: { libelle: 'Champs et prés', couleur: '#ece7cf' },
  urbain: { libelle: 'Ville et village', couleur: '#cdc4c0' },
  activite: { libelle: 'Zone d’activité', couleur: '#b3adbd' },
  eau: { libelle: 'Eau', couleur: '#a8cfe5' },
  lande: { libelle: 'Lande', couleur: '#d6cfa4' },
};

const STADES: Record<UniteDuFond['stade'], string> = {
  semis: 'semis',
  fourre: 'fourré',
  perchis: 'perchis',
  jeune_futaie: 'jeune futaie',
  futaie_adulte: 'futaie adulte',
  gros_bois: 'gros bois',
};

const TAILLES_DE_SCIERIE: Record<string, string> = { grande_canter: 'grande', moyenne: 'moyenne', petite_ruban: 'petite' };

const LEGENDES: Record<CalqueDeCouleur, Record<string, EntreeDeLegende>> = { type: TYPES, propriete: PROPRIETES, desserte: DESSERTES };

// Couleurs qu'un calque peut mettre côte à côte sur la carte.
export function couleursDesCalques(calque: CalqueDeCouleur): string[] {
  return [...Object.values(LEGENDES[calque]), ...Object.entries(OCCUPATIONS).filter(([o]) => o !== 'foret').map(([, e]) => e)].map((e) => e.couleur);
}

export interface Selection {
  surfaceHa: number;
  nombre: number;
  parType: { libelle: string; surfaceHa: number }[];
}

export class Bassin {
  readonly largeurM: number;
  readonly hauteurM: number;
  private readonly unites: Int32Array;
  private readonly massifs: Int32Array;
  private readonly occupations: Int32Array;

  constructor(
    readonly fond: FondDeCarte,
    // Rangs des unités du joueur.
    readonly miennes: ReadonlySet<number>,
  ) {
    const taille = fond.largeur * fond.hauteur;
    this.unites = deplier(fond.unite, taille);
    this.massifs = deplier(fond.massif, taille);
    this.occupations = deplier(fond.occupation, taille);
    this.largeurM = fond.largeur * fond.pasM;
    this.hauteurM = fond.hauteur * fond.pasM;
  }

  // null hors de la carte ou hors forêt.
  uniteEn(xM: number, yM: number): number | null {
    const x = Math.floor(xM / this.fond.pasM);
    const y = Math.floor(yM / this.fond.pasM);
    if (x < 0 || y < 0 || x >= this.fond.largeur || y >= this.fond.hauteur) return null;
    return this.uniteDeLaCellule(y * this.fond.largeur + x);
  }

  uniteDeLaCellule(cellule: number): number | null {
    return this.unites[cellule] === 0 ? null : this.unites[cellule] - 1;
  }

  occupationEn(xM: number, yM: number): string | null {
    const x = Math.floor(xM / this.fond.pasM);
    const y = Math.floor(yM / this.fond.pasM);
    if (x < 0 || y < 0 || x >= this.fond.largeur || y >= this.fond.hauteur) return null;
    return OCCUPATIONS[this.fond.occupations[this.occupations[y * this.fond.largeur + x]]].libelle;
  }

  // Cellules de chaque unité ; sert à la sélection et aux arbres.
  readonly cellulesParUnite = (() => {
    let index: number[][] | undefined;
    return (): number[][] => {
      if (index === undefined) {
        index = this.fond.unites.map(() => []);
        for (let c = 0; c < this.unites.length; c++) if (this.unites[c] !== 0) index[this.unites[c] - 1].push(c);
      }
      return index;
    };
  })();

  // De loin, un massif a la couleur de son type le plus étendu (D-0264 point 2).
  couleurDeLaCellule(cellule: number, calque: CalqueDeCouleur, niveau: NiveauDeZoom): string {
    const unite = this.uniteDeLaCellule(cellule);
    if (calque === 'type' && niveau === 'bassin' && this.massifs[cellule] !== 0) {
      return (TYPES[this.fond.typeDuMassif[this.massifs[cellule] - 1]] ?? OCCUPATIONS.foret).couleur;
    }
    if (unite === null) return OCCUPATIONS[this.fond.occupations[this.occupations[cellule]]].couleur;
    return LEGENDES[calque][this.cleDeLUnite(unite, calque)].couleur;
  }

  private cleDeLUnite(unite: number, calque: CalqueDeCouleur): string {
    const u = this.fond.unites[unite];
    if (calque === 'type') return u.type;
    if (calque === 'desserte') return u.desserte;
    if (this.miennes.has(unite)) return 'miennes';
    return u.publique ? 'publique' : 'privee';
  }

  // Seulement ce qui est présent sur cette carte.
  legende(calque: CalqueDeCouleur): EntreeDeLegende[] {
    const presentes = new Set(this.fond.unites.map((_, unite) => this.cleDeLUnite(unite, calque)));
    const occupations = this.fond.occupations.filter((o) => o !== 'foret').map((o) => OCCUPATIONS[o]);
    return [...Object.entries(LEGENDES[calque]).filter(([cle]) => presentes.has(cle)).map(([, entree]) => entree), ...occupations];
  }

  // D-0264 point 5. La valeur et les alertes viendront de la vue de la partie.
  infoBulle(unite: number): string[] {
    const u = this.fond.unites[unite];
    const proprietaire = this.miennes.has(unite) ? 'à vous' : u.publique ? 'forêt publique' : 'forêt privée';
    return [
      `Parcelle ${unite + 1} · ${nombreHa(u.surfaceHa)}`,
      `${TYPES[u.type].libelle}, ${u.taillis ? 'cépées' : STADES[u.stade]}`,
      `${majuscule(proprietaire)} · ${DESSERTES[u.desserte].libelle.toLowerCase()}`,
    ];
  }

  scieries(): { nom: string; detail: string; x: number; y: number }[] {
    return this.fond.scieries.map((s, rang) => ({ nom: `Scierie ${rang + 1}`, detail: TAILLES_DE_SCIERIE[s.taille] ?? s.taille, x: s.x, y: s.y }));
  }

  // D-0264 point 7 : le panneau additionne ce qui s'additionne.
  selection(unites: Iterable<number>): Selection {
    const parType = new Map<string, number>();
    let surfaceHa = 0;
    let nombre = 0;
    for (const unite of unites) {
      const u = this.fond.unites[unite];
      nombre++;
      surfaceHa += u.surfaceHa;
      parType.set(u.type, (parType.get(u.type) ?? 0) + u.surfaceHa);
    }
    const triees = [...parType].sort((a, b) => b[1] - a[1]);
    return { nombre, surfaceHa, parType: triees.map(([type, ha]) => ({ libelle: TYPES[type].libelle, surfaceHa: ha })) };
  }

  // Côtés de cellule entre deux unités, en mètres [x1, y1, x2, y2, …]. Avec `parmi`, seul
  // le contour de ces unités.
  limites(parmi?: ReadonlySet<number>): number[] {
    const { largeur, hauteur, pasM } = this.fond;
    const cle = (cellule: number): number => {
      const u = this.unites[cellule];
      if (parmi === undefined) return u;
      return u !== 0 && parmi.has(u - 1) ? 1 : 0;
    };
    const cotes: number[] = [];
    for (let y = 0; y < hauteur; y++) {
      for (let x = 0; x < largeur; x++) {
        const ici = cle(y * largeur + x);
        if (x + 1 < largeur && cle(y * largeur + x + 1) !== ici) cotes.push((x + 1) * pasM, y * pasM, (x + 1) * pasM, (y + 1) * pasM);
        if (y + 1 < hauteur && cle((y + 1) * largeur + x) !== ici) cotes.push(x * pasM, (y + 1) * pasM, (x + 1) * pasM, (y + 1) * pasM);
      }
    }
    return cotes;
  }

  // Altitude sur les triangles du relief dessiné : ce qu'on pose dessus colle au sol.
  altitudeEn(xM: number, yM: number): number {
    const { pasCellules, largeur, hauteur, altitudesM } = this.fond.relief;
    const pas = pasCellules * this.fond.pasM;
    const gx = Math.min(Math.max(xM / pas, 0), largeur - 1.001);
    const gy = Math.min(Math.max(yM / pas, 0), hauteur - 1.001);
    const x = Math.floor(gx);
    const y = Math.floor(gy);
    const [u, v] = [gx - x, gy - y];
    const en = (i: number, j: number) => altitudesM[j * largeur + i];
    if (u + v <= 1) return en(x, y) + u * (en(x + 1, y) - en(x, y)) + v * (en(x, y + 1) - en(x, y));
    return en(x + 1, y + 1) + (1 - u) * (en(x, y + 1) - en(x + 1, y + 1)) + (1 - v) * (en(x + 1, y) - en(x + 1, y + 1));
  }
}

export function deplier(plages: Plages, taille: number): Int32Array {
  const valeurs = new Int32Array(taille);
  let debut = 0;
  for (let i = 0; i < plages.length; i += 2) {
    valeurs.fill(plages[i], debut, debut + plages[i + 1]);
    debut += plages[i + 1];
  }
  if (debut !== taille) throw new RangeError(`fond de carte illisible : ${debut} cellules au lieu de ${taille}`);
  return valeurs;
}

export function nombreHa(ha: number): string {
  return `${ha.toLocaleString('fr-FR', { maximumFractionDigits: ha < 10 ? 1 : 0 })} ha`;
}

const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

export interface DateDeJeu {
  annee: number;
  mois: number; // 1 à 12
  jourDuMois: number;
}

export function dateEnClair({ annee, mois, jourDuMois }: DateDeJeu): string {
  return `${jourDuMois === 1 ? '1er' : jourDuMois} ${MOIS[mois - 1]}, année ${annee}`;
}

function majuscule(texte: string): string {
  return texte.charAt(0).toUpperCase() + texte.slice(1);
}
