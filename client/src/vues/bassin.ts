// Le bassin tel que la carte le montre (V1) : lecture du fond de carte, calques de couleur,
// légende, info-bulle et sélection. Aucun dessin ici.

import type { FondDeCarte, Plages, UniteDuFond } from '../../../noyau/src/bassin/fond-de-carte';
import { type Cadastre, type Redessin } from '../../../noyau/src/bassin/redessins';
import type { NiveauDeZoom } from './carte';
import { contourAdouci, poidsDesVoisines, VOISINES_PAR_COTE } from './lissage';

// D-0264 point 3 : un seul calque de couleur à la fois. Les aléas et les stocks viendront
// avec la vue de la partie.
export type CalqueDeCouleur = 'type' | 'propriete' | 'desserte' | 'vente';

export interface EntreeDeLegende {
  libelle: string;
  couleur: string;
}

export const CALQUES_DE_COULEUR: { id: CalqueDeCouleur; libelle: string }[] = [
  { id: 'type', libelle: 'Type de peuplement' },
  { id: 'propriete', libelle: 'Propriété' },
  { id: 'desserte', libelle: 'Desserte' },
  { id: 'vente', libelle: 'Forêts à vendre ou à gérer' },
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
  gerees: { libelle: 'Que je gère', couleur: '#e6b800' },
  publique: { libelle: 'Forêt publique', couleur: '#2f7f68' },
  privee: { libelle: 'Forêt privée', couleur: '#a9cba0' },
};

const DESSERTES: Record<string, EntreeDeLegende> = {
  route_empierree: { libelle: 'Route empierrée', couleur: '#3d7a4e' },
  piste: { libelle: 'Piste', couleur: '#d9b13b' },
  sans_desserte: { libelle: 'Sans desserte', couleur: '#b05a34' },
};

const VENTES: Record<string, EntreeDeLegende> = {
  a_vendre: { libelle: 'À vendre', couleur: '#7a4fa3' },
  a_gerer: { libelle: 'Cherche un gestionnaire', couleur: '#0b5f8a' },
  miennes: { libelle: 'Mes parcelles', couleur: '#d55e00' },
  gerees: { libelle: 'Que je gère', couleur: '#e6b800' },
  pas_a_vendre: { libelle: 'Autres forêts', couleur: '#a9cba0' },
};

const OCCUPATIONS: Record<string, EntreeDeLegende> = {
  foret: { libelle: 'Forêt', couleur: '#a9cba0' },
  agricole: { libelle: 'Champs et prés', couleur: '#ece7cf' },
  urbain: { libelle: 'Ville et village', couleur: '#cdc4c0' },
  activite: { libelle: 'Zone d’activité', couleur: '#b3adbd' },
  eau: { libelle: 'Eau', couleur: '#a8cfe5' },
  lande: { libelle: 'Lande', couleur: '#d6cfa4' },
  hors_bassin: { libelle: 'Hors du bassin', couleur: '#ffffff' },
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

const LEGENDES: Record<CalqueDeCouleur, Record<string, EntreeDeLegende>> = { type: TYPES, propriete: PROPRIETES, desserte: DESSERTES, vente: VENTES };

// Couleurs qu'un calque peut mettre côte à côte sur la carte.
export function couleursDesCalques(calque: CalqueDeCouleur): string[] {
  return [...Object.values(LEGENDES[calque]), ...Object.entries(OCCUPATIONS).filter(([o]) => o !== 'foret' && o !== 'hors_bassin').map(([, e]) => e)].map((e) => e.couleur);
}

export interface Selection {
  surfaceHa: number;
  nombre: number;
  parType: { libelle: string; surfaceHa: number }[];
}

// Les numéros des occupations du sol commencent loin au-dessus de ceux des forêts, qui deviennent plus
// nombreuses quand le joueur les découpe. La carte graphique les lit sur trois octets.
const PREMIERE_OCCUPATION = 2 ** 23;
const M2_PAR_HA = 10_000;

export class Bassin {
  readonly largeurM: number;
  readonly hauteurM: number;
  private readonly unites: Int32Array;
  private readonly massifs: Int32Array;
  private readonly occupations: Int32Array;
  private readonly horsBassin: number;
  private readonly alentours: { occupations: Int32Array; types: Int32Array };
  // Un numéro par parcelle, puis un par occupation du sol hors forêt.
  readonly identites: Int32Array;
  // Les forêts réunies ou découpées par le joueur, déjà portées sur la carte (U-0167).
  redessins: Redessin[] = [];
  private index: number[][] | null = null;

  constructor(
    readonly fond: FondDeCarte,
    // Rangs des unités du joueur, puis de celles qui sont à vendre ; ils changent en cours de partie.
    public miennes: ReadonlySet<number>,
    public aVendre: ReadonlySet<number> = new Set(),
    // Confiées au joueur, puis celles dont le propriétaire cherche un gestionnaire (U-0110).
    public gerees: ReadonlySet<number> = new Set(),
    public aGerer: ReadonlySet<number> = new Set(),
  ) {
    const taille = fond.largeur * fond.hauteur;
    this.unites = deplier(fond.unite, taille);
    this.massifs = deplier(fond.massif, taille);
    this.occupations = deplier(fond.occupation, taille);
    this.horsBassin = fond.occupations.indexOf('hors_bassin');
    const { largeur, hauteur, occupation, type } = fond.alentours;
    this.alentours = { occupations: deplier(occupation, largeur * hauteur), types: deplier(type, largeur * hauteur) };
    this.identites = this.unites.map((u, c) => (u === 0 ? PREMIERE_OCCUPATION + this.occupations[c] : u));
    this.largeurM = fond.largeur * fond.pasM;
    this.hauteurM = fond.hauteur * fond.pasM;
  }

  // Image réduite du bassin vu de loin, pour la mini-carte : rouge, vert, bleu, opacité.
  vignette(calque: CalqueDeCouleur, pas: number): { largeur: number; hauteur: number; octets: Uint8ClampedArray<ArrayBuffer> } {
    const [largeur, hauteur] = [Math.floor(this.fond.largeur / pas), Math.floor(this.fond.hauteur / pas)];
    const octets = new Uint8ClampedArray(largeur * hauteur * 4);
    for (let i = 0; i < largeur * hauteur; i++) {
      const cellule = Math.floor(i / largeur) * pas * this.fond.largeur + (i % largeur) * pas;
      octets.set([...octetsDe(this.couleurDeLaCellule(cellule, calque, 'bassin')), this.estHorsDuBassin(cellule) ? 0 : 255], i * 4);
    }
    return { largeur, hauteur, octets };
  }

  // null hors de la carte ou hors forêt.
  uniteEn(xM: number, yM: number): number | null {
    const cellule = this.celluleLaPlusPresente(xM, yM);
    return cellule === null ? null : this.uniteDeLaCellule(cellule);
  }

  // Cellule qui représente un point, limites adoucies comprises ; null hors de la carte.
  private celluleLaPlusPresente(xM: number, yM: number): number | null {
    const { largeur, hauteur, pasM } = this.fond;
    if (xM < 0 || yM < 0 || xM >= this.largeurM || yM >= this.hauteurM) return null;
    const [x, y] = [xM / pasM - 0.5, yM / pasM - 0.5];
    const [x0, y0] = [Math.floor(x), Math.floor(y)];
    const poidsX = poidsDesVoisines(x - x0);
    const poidsY = poidsDesVoisines(y - y0);
    const totaux = new Map<number, { poids: number; cellule: number }>();
    for (let j = 0; j < VOISINES_PAR_COTE; j++) {
      for (let i = 0; i < VOISINES_PAR_COTE; i++) {
        const cellule = Math.min(Math.max(y0 + j - 1, 0), hauteur - 1) * largeur + Math.min(Math.max(x0 + i - 1, 0), largeur - 1);
        const total = totaux.get(this.identites[cellule]);
        if (total === undefined) totaux.set(this.identites[cellule], { poids: poidsX[i] * poidsY[j], cellule });
        else total.poids += poidsX[i] * poidsY[j];
      }
    }
    let gagnante = { poids: 0, cellule: 0 };
    for (const total of totaux.values()) if (total.poids > gagnante.poids) gagnante = total;
    return gagnante.cellule;
  }

  uniteDeLaCellule(cellule: number): number | null {
    return this.unites[cellule] === 0 ? null : this.unites[cellule] - 1;
  }

  estHorsDuBassin(cellule: number): boolean {
    return this.occupations[cellule] === this.horsBassin;
  }

  occupationEn(xM: number, yM: number): string {
    const cellule = this.celluleLaPlusPresente(xM, yM);
    return cellule === null ? OCCUPATIONS.hors_bassin.libelle : OCCUPATIONS[this.fond.occupations[this.occupations[cellule]]].libelle;
  }

  // Cellules de chaque unité ; sert à la sélection et aux arbres.
  cellulesParUnite(): number[][] {
    if (this.index === null) {
      this.index = this.fond.unites.map(() => []);
      for (let c = 0; c < this.unites.length; c++) if (this.unites[c] !== 0) this.index[this.unites[c] - 1].push(c);
    }
    return this.index;
  }

  // U-0167 : porte sur la carte les redessins que le serveur vient d'appliquer. Le cadastre n'est lu que
  // pour les découpes. Rend vrai si la carte a changé.
  async suivreLesRedessins(redessins: Redessin[], lireLeCadastre: (forets: number[]) => Promise<Cadastre>): Promise<boolean> {
    const nouveaux = redessins.slice(this.redessins.length);
    if (nouveaux.length === 0) return false;
    const decoupees = nouveaux.flatMap((r) => (r.type === 'detacher' ? r.parcelles.map(([foret]) => foret) : []));
    const cadastre = await lireLeCadastre(decoupees);
    for (const redessin of nouveaux) this.redessiner(redessin, cadastre);
    this.redessins = redessins;
    return true;
  }

  private redessiner(redessin: Redessin, cadastre: Cadastre): void {
    const { unites } = this.fond;
    const origine = unites[redessin.unite];
    if (redessin.type === 'reunir') {
      const { unite, avec } = redessin;
      this.donner(this.cellulesParUnite()[avec], unite);
      unites[unite] = { ...origine, surfaceHa: origine.surfaceHa + unites[avec].surfaceHa };
      unites[avec] = { ...unites[avec], surfaceHa: 0 };
      return;
    }
    const surfaceHa = redessin.surfaceM2 / M2_PAR_HA;
    unites[redessin.unite] = { ...origine, surfaceHa: origine.surfaceHa - surfaceHa };
    unites[redessin.nouvelle] = { ...origine, surfaceHa };
    const siennes = redessin.parcelles.flatMap(([foret, rang]) => deplierLesSuites(cadastre(foret)[rang].cellules)).filter((c) => this.unites[c] === redessin.unite + 1);
    this.donner(siennes, redessin.nouvelle);
  }

  private donner(cellules: number[], unite: number): void {
    for (const c of cellules) this.unites[c] = this.identites[c] = unite + 1;
    this.index = null;
  }

  // Une forêt réunie à une autre se retrouve sous le numéro de celle-ci.
  rangActuel(unite: number): number {
    return this.redessins.reduce((rang, r) => (r.type === 'reunir' && r.avec === rang ? r.unite : rang), unite);
  }

  // Les alentours du bassin, en grosses cellules : ils continuent le paysage.
  couleurDesAlentours(cellule: number, calque: CalqueDeCouleur): string {
    const type = this.alentours.types[cellule];
    if (calque === 'type' && type !== 0) return TYPES[type].couleur;
    return OCCUPATIONS[this.fond.occupations[this.alentours.occupations[cellule]]].couleur;
  }

  private celluleDesAlentours(cellule: number): number {
    const { pasCellules, origineCellules, largeur } = this.fond.alentours;
    const enGros = (c: number) => Math.floor((c - origineCellules) / pasCellules);
    return enGros(Math.floor(cellule / this.fond.largeur)) * largeur + enGros(cellule % this.fond.largeur);
  }

  // De loin, un massif a la couleur de son type le plus étendu (D-0264 point 2).
  couleurDeLaCellule(cellule: number, calque: CalqueDeCouleur, niveau: NiveauDeZoom): string {
    if (this.estHorsDuBassin(cellule)) return this.couleurDesAlentours(this.celluleDesAlentours(cellule), calque);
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
    if (this.gerees.has(unite)) return 'gerees';
    if (calque === 'vente') return this.aVendre.has(unite) ? 'a_vendre' : this.aGerer.has(unite) ? 'a_gerer' : 'pas_a_vendre';
    return u.publique ? 'publique' : 'privee';
  }

  // Seulement ce qui est présent sur cette carte.
  legende(calque: CalqueDeCouleur): EntreeDeLegende[] {
    const presentes = new Set(this.fond.unites.map((_, unite) => this.cleDeLUnite(unite, calque)));
    const occupations = this.fond.occupations.filter((o) => o !== 'foret' && o !== 'hors_bassin').map((o) => OCCUPATIONS[o]);
    return [...Object.entries(LEGENDES[calque]).filter(([cle]) => presentes.has(cle)).map(([, entree]) => entree), ...occupations];
  }

  nomDuType(type: string): string {
    return TYPES[type].libelle;
  }

  nomDeLaDesserte(desserte: string): string {
    return DESSERTES[desserte].libelle;
  }

  // D-0264 point 5. La valeur et les alertes viendront de la vue de la partie.
  infoBulle(unite: number): string[] {
    const u = this.fond.unites[unite];
    const proprietaire = this.miennes.has(unite) ? 'à vous' : this.gerees.has(unite) ? 'forêt privée que vous gérez' : u.publique ? 'forêt publique' : 'forêt privée';
    return [
      `Parcelle ${unite + 1} · ${nombreHa(u.surfaceHa)}`,
      `${TYPES[u.type].libelle}, ${u.taillis ? 'cépées' : STADES[u.stade]}`,
      `${majuscule(proprietaire)}${this.aVendre.has(unite) ? ', à vendre' : ''} · ${DESSERTES[u.desserte].libelle.toLowerCase()}`,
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

  // Un point au milieu de la parcelle, pour y centrer la carte.
  milieuDe(unite: number): { x: number; y: number } {
    const cellules = this.cellulesParUnite()[unite];
    if (cellules.length === 0) return this.milieuSansCellule(unite);
    const milieu = cellules[Math.floor(cellules.length / 2)];
    const { largeur, pasM } = this.fond;
    return { x: ((milieu % largeur) + 0.5) * pasM, y: (Math.floor(milieu / largeur) + 0.5) * pasM };
  }

  // Une part minuscule peut n'avoir gagné aucune cellule de la carte.
  private milieuSansCellule(unite: number): { x: number; y: number } {
    for (const r of [...this.redessins].reverse()) {
      if (r.type !== 'detacher') continue;
      if (r.nouvelle === unite) return r.detachee.centre;
      if (r.unite === unite) return r.reste.centre;
    }
    return { x: this.largeurM / 2, y: this.hauteurM / 2 };
  }

  // null tant que le joueur ne possède rien.
  distanceDeMesParcellesKm(unite: number): number | null {
    if (this.miennes.size === 0) return null;
    const ici = this.milieuDe(unite);
    return Math.min(...[...this.miennes].map((m) => this.milieuDe(m)).map(({ x, y }) => Math.hypot(x - ici.x, y - ici.y))) / 1000;
  }

  // Contour adouci de quelques parcelles, en mètres : [x1, y1, x2, y2, …].
  contour(unites: ReadonlySet<number>): number[] {
    const cellules = new Set([...unites].flatMap((u) => this.cellulesParUnite()[u]));
    return contourAdouci(cellules, this.fond.largeur).map((v) => v * this.fond.pasM);
  }

  // Altitude sur les triangles du relief dessiné : ce qu'on pose dessus colle au sol.
  altitudeEn(xM: number, yM: number): number {
    const { pasCellules, origineCellules, largeur, hauteur, altitudesM } = this.fond.relief;
    const pas = pasCellules * this.fond.pasM;
    const gx = Math.min(Math.max(xM / pas - origineCellules / pasCellules, 0), largeur - 1.001);
    const gy = Math.min(Math.max(yM / pas - origineCellules / pasCellules, 0), hauteur - 1.001);
    const x = Math.floor(gx);
    const y = Math.floor(gy);
    const [u, v] = [gx - x, gy - y];
    const en = (i: number, j: number) => altitudesM[j * largeur + i];
    if (u + v <= 1) return en(x, y) + u * (en(x + 1, y) - en(x, y)) + v * (en(x, y + 1) - en(x, y));
    return en(x + 1, y + 1) + (1 - u) * (en(x, y + 1) - en(x + 1, y + 1)) + (1 - v) * (en(x + 1, y) - en(x + 1, y + 1));
  }
}

// Un cours d'eau est une rivière à partir de cet ordre ; affichage seulement.
const ORDRE_D_UNE_RIVIERE = 3;

export function coursDEauParSorte(coursDEau: FondDeCarte['coursDEau']): { riviere: number[]; ruisseau: number[] } {
  const parSorte = { riviere: [] as number[], ruisseau: [] as number[] };
  for (const [ordre, segments] of Object.entries(coursDEau)) {
    const liste = parSorte[Number(ordre) >= ORDRE_D_UNE_RIVIERE ? 'riviere' : 'ruisseau'];
    for (const v of segments) liste.push(v);
  }
  return parSorte;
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

// Couples [première cellule, nombre de cellules qui se suivent].
export function deplierLesSuites(suites: number[]): number[] {
  const cellules: number[] = [];
  for (let i = 0; i < suites.length; i += 2) for (let c = 0; c < suites[i + 1]; c++) cellules.push(suites[i] + c);
  return cellules;
}

export function octetsDe(couleur: string): [number, number, number] {
  return [1, 3, 5].map((d) => parseInt(couleur.slice(d, d + 2), 16)) as [number, number, number];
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

export function nomDuMois({ mois }: Pick<DateDeJeu, 'mois'>): string {
  return majuscule(MOIS[mois - 1]);
}

// Une partie ordinaire compte ses années depuis l'arrivée du joueur ; un scénario se joue à de vraies dates.
const PREMIERE_ANNEE_CIVILE = 1900;

export function dateEnClair({ annee, mois, jourDuMois }: DateDeJeu): string {
  return `${jourDuMois === 1 ? '1er' : jourDuMois} ${MOIS[mois - 1]}${annee < PREMIERE_ANNEE_CIVILE ? `, année ${annee}` : ` ${annee}`}`;
}

function majuscule(texte: string): string {
  return texte.charAt(0).toUpperCase() + texte.slice(1);
}
