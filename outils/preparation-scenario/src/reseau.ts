// Réseau du bassin (D-0190, D-0197 C5, C8 ; ARCHITECTURE §8.8, §8.9), tracé sur les lignes
// qui séparent les îlots (ilots.ts, lignes.ts).
//
// - Routes publiques : les plus anciennes lignes, plus les meilleurs chemins entre les pôles
//   (villes et usines), qui sont les grandes routes.
// - Routes forestières, puis pistes : les lignes suivantes, de la plus ancienne à la plus
//   récente, jusqu'à la densité de D-0197 C5 dans chaque relief. Hors forêt, une ligne qui
//   les prolonge est une petite route de campagne, donc publique.
// - Chemins : les lignes qui restent en forêt. Ils se voient sur la carte et n'ont aucun
//   effet sur les règles (demande du fondateur, 2026-12-23).
// - Places de dépôt : une pour `haDeForetParPlaceDeDepot` hectares de chaque massif, au bord
//   d'une route.
// Toutes les longueurs sont des mètres entiers.

import { cellulesPourHa, coordonnees, M2_PAR_HA, surfaceCelluleM2, type Grille, type Relief } from './grille';
import type { Ilots } from './ilots';
import { graphe, type GrapheDesLignes, type Ligne } from './lignes';
import type { ParametresDuGenerateur } from './parametres';
import { prolonger } from './prolongements';
import type { Rives } from './cours-d-eau';
import { Tas } from './tas';
import type { Tireur } from './tirage';

const RELIEFS: Relief[] = ['plaine', 'colline', 'montagne'];

// Dessin du réseau public, sans source : une maille de 4 km de côté environ.
const MAILLE_DES_ROUTES_PUBLIQUES_HA = 1600;
const PART_DES_IMPASSES_GARDEES = 0.15; // quelques bouts de piste ne mènent nulle part, comme en vrai
const PASSES_MAX = 12; // technique : retirer des impasses laisse un manque, à combler de nouveau
// Coût d'un trajet : un mètre de dénivelé compte pour dix mètres de route.
const COUT_DU_DENIVELE = 10;
const COUT_AU_BORD_DE_L_EAU = 3;
const RECUL_AU_BORD_DE_L_EAU = 0.25;
const COUT_SUR_UNE_ROUTE = 0.4; // une route existante attire les nouvelles liaisons
const COUT_D_UN_DEMI_TOUR = 1500; // en mètres de route
const HAMEAU_HA = 15; // plus petit, un groupe de maisons est au bord d'une route existante
const SORTIES_DU_BASSIN = 4; // grandes routes qui continuent au-delà du bassin
const LONGUEUR_COUPEE_M = 250; // une route plus longue peut porter une place de dépôt en son milieu

export type SorteDeTroncon = 'route_publique' | 'route_forestiere' | 'piste';

export interface Noeud {
  id: string;
  x: number;
  y: number;
}

export interface TronconGenere {
  id: string;
  de: string;
  a: string;
  sorte: SorteDeTroncon;
  relief: Relief;
  longueurM: number;
  points: [number, number][];
  entreVilles: boolean; // une grande route
}

export interface Reseau {
  noeuds: Noeud[];
  troncons: TronconGenere[];
  chemins: [number, number][][]; // tracés, pour l'écran seulement
  horsDuBassin: [number, number][][]; // suite des grandes routes, pour l'écran seulement
  placesDeDepot: string[];
  usines: string[];
  villes: string[];
}

// Centre de chaque paquet de cellules d'une occupation donnée : la cellule du paquet la
// plus proche de son barycentre. Les plus grands paquets d'abord.
function centresDesPaquets(g: Grille, occupation: 'urbain' | 'activite', tailleMin: number): number[] {
  const vues = new Set<number>();
  const centres: { cellule: number; taille: number }[] = [];
  for (let depart = 0; depart < g.occupation.length; depart++) {
    if (g.occupation[depart] !== occupation || vues.has(depart)) continue;
    const paquet: number[] = [];
    const file = [depart];
    vues.add(depart);
    for (let t = 0; t < file.length; t++) {
      const i = file[t];
      paquet.push(i);
      const { x, y } = coordonnees(g, i);
      for (const [vx, vy] of [[x, y - 1], [x - 1, y], [x + 1, y], [x, y + 1]]) {
        if (vx < 0 || vy < 0 || vx >= g.largeur || vy >= g.hauteur) continue;
        const v = vy * g.largeur + vx;
        if (g.occupation[v] === occupation && !vues.has(v)) {
          vues.add(v);
          file.push(v);
        }
      }
    }
    const mx = paquet.reduce((s, i) => s + coordonnees(g, i).x, 0) / paquet.length;
    const my = paquet.reduce((s, i) => s + coordonnees(g, i).y, 0) / paquet.length;
    const centre = paquet.reduce((m, i) => {
      const d = (c: number) => Math.abs(coordonnees(g, c).x - mx) + Math.abs(coordonnees(g, c).y - my);
      return d(i) < d(m) ? i : m;
    });
    centres.push({ cellule: centre, taille: paquet.length });
  }
  centres.sort((a, b) => b.taille - a.taille || a.cellule - b.cellule);
  return centres.filter((c, rang) => rang === 0 || c.taille >= tailleMin).map((c) => c.cellule);
}

// Lignes retenues, et ce qu'il faut savoir pour qu'elles forment un tout.
export class Trace {
  readonly sorte: (SorteDeTroncon | null)[];
  readonly entreVilles: boolean[];
  private readonly gardees = new Set<number>(); // impasses tirées au sort pour rester

  constructor(
    readonly plan: GrapheDesLignes,
    private readonly poles: ReadonlySet<number>,
  ) {
    this.sorte = plan.lignes.map(() => null);
    this.entreVilles = plan.lignes.map(() => false);
  }

  autreBout(ligne: number, noeud: number): number {
    const l = this.plan.lignes[ligne];
    return l.de === noeud ? l.a : l.de;
  }

  private cout(ligne: number): number {
    const l = this.plan.lignes[ligne];
    const base = (l.longueurM + COUT_DU_DENIVELE * l.denivelesM) * (l.bordeLEau || l.coursDEau ? COUT_AU_BORD_DE_L_EAU : 1);
    return this.sorte[ligne] === null || this.sorte[ligne] === 'piste' ? base : base * COUT_SUR_UNE_ROUTE;
  }

  // Direction d'une ligne au bout où se trouve un nœud, en s'éloignant de lui.
  private depart(ligne: number, noeud: number): number {
    const { de, points } = this.plan.lignes[ligne];
    const [[x1, y1], [x2, y2]] = de === noeud ? points : [...points].reverse();
    return Math.atan2(y2 - y1, x2 - x1);
  }

  // Tourner coûte : une route file droit plutôt que de zigzaguer d'un carrefour à l'autre.
  private virage(arrivee: number, suite: number, noeud: number): number {
    const angle = this.depart(suite, noeud) - this.depart(arrivee, noeud) - Math.PI;
    return COUT_D_UN_DEMI_TOUR * (Math.abs(Math.atan2(Math.sin(angle), Math.cos(angle))) / Math.PI);
  }

  // Meilleur chemin depuis un ensemble de nœuds jusqu'au premier nœud qui convient. Une étape
  // est une ligne parcourue dans un sens : le coût d'un virage dépend d'où l'on vient.
  cheminVers(departs: number[], convient: (noeud: number) => boolean): number[] | null {
    if (departs.some(convient)) return [];
    const { lignes, lignesDuNoeud } = this.plan;
    const etape = (ligne: number, depuis: number) => 2 * ligne + (lignes[ligne].de === depuis ? 0 : 1);
    const cout = new Map<number, number>();
    const venuDe = new Map<number, number>();
    const finies = new Set<number>();
    const tas = new Tas();
    const proposer = (e: number, total: number, precedente: number | null) => {
      if (finies.has(e) || total >= (cout.get(e) ?? Infinity)) return;
      cout.set(e, total);
      if (precedente !== null) venuDe.set(e, precedente);
      tas.ajouter(total, e);
    };
    for (const d of departs) for (const ligne of lignesDuNoeud[d]) proposer(etape(ligne, d), this.cout(ligne), null);
    for (let courante = tas.retirer(); courante !== null; courante = tas.retirer()) {
      if (finies.has(courante)) continue;
      finies.add(courante);
      const ligne = courante >> 1;
      const noeud = courante % 2 === 0 ? lignes[ligne].a : lignes[ligne].de;
      if (convient(noeud)) {
        const chemin = [ligne];
        for (let e = venuDe.get(courante); e !== undefined; e = venuDe.get(e)) chemin.push(e >> 1);
        return chemin;
      }
      for (const suite of lignesDuNoeud[noeud]) {
        if (suite !== ligne) proposer(etape(suite, noeud), cout.get(courante)! + this.cout(suite) + this.virage(ligne, suite, noeud), courante);
      }
    }
    return null;
  }

  // Groupes de nœuds reliés par les lignes retenues, le plus grand d'abord.
  groupes(retenue: (ligne: number) => boolean): number[][] {
    const vus = new Set<number>();
    const groupes: number[][] = [];
    this.plan.lignes.forEach((l, rang) => {
      if (!retenue(rang) || vus.has(l.de)) return;
      const groupe = [l.de];
      vus.add(l.de);
      for (let t = 0; t < groupe.length; t++) {
        for (const ligne of this.plan.lignesDuNoeud[groupe[t]]) {
          const voisin = this.autreBout(ligne, groupe[t]);
          if (!retenue(ligne) || vus.has(voisin)) continue;
          vus.add(voisin);
          groupe.push(voisin);
        }
      }
      groupes.push(groupe);
    });
    return groupes.sort((a, b) => b.length - a.length || a[0] - b[0]);
  }

  estCamionnable = (ligne: number) => this.sorte[ligne] !== null && this.sorte[ligne] !== 'piste';

  // Sorte d'une ligne ajoutée pour prolonger ou relier des routes.
  private sorteDeLiaison(l: Ligne): SorteDeTroncon {
    return l.partEnForet >= 0.5 ? 'route_forestiere' : 'route_publique';
  }

  // Tout ce qu'un camion emprunte tient ensemble : chaque morceau isolé rejoint le principal.
  relierLesRoutes(sorte?: SorteDeTroncon): void {
    const [principal, ...isoles] = this.groupes(this.estCamionnable);
    if (principal === undefined) return;
    const relies = new Set(principal);
    for (const groupe of isoles) {
      if (relies.has(groupe[0])) continue;
      const chemin = this.cheminVers(groupe, (noeud) => relies.has(noeud));
      if (chemin === null) continue; // autre rive du bassin : pas de passage
      for (const ligne of chemin) {
        if (!this.estCamionnable(ligne)) this.sorte[ligne] = sorte ?? this.sorteDeLiaison(this.plan.lignes[ligne]);
        relies.add(this.plan.lignes[ligne].de).add(this.plan.lignes[ligne].a);
      }
      for (const noeud of groupe) relies.add(noeud);
    }
  }

  // Un morceau que rien ne relie ne sert à personne.
  retirerLesIsoles(retenue: (ligne: number) => boolean): void {
    const [principal] = this.groupes(retenue);
    const relies = new Set(principal);
    this.plan.lignes.forEach((l, rang) => {
      if (retenue(rang) && !relies.has(l.de)) this.sorte[rang] = null;
    });
  }

  retirerLesImpasses(retirable: (ligne: number) => boolean, tireur: Tireur): void {
    const degre = (noeud: number) => this.plan.lignesDuNoeud[noeud].filter((l) => this.sorte[l] !== null).length;
    const file = this.plan.noeuds.map((_, k) => k);
    for (let t = 0; t < file.length; t++) {
      const noeud = file[t];
      if (this.poles.has(noeud) || degre(noeud) !== 1) continue;
      const ligne = this.plan.lignesDuNoeud[noeud].find((l) => this.sorte[l] !== null)!;
      if (this.gardees.has(ligne) || !retirable(ligne)) continue;
      const l = this.plan.lignes[ligne];
      if (l.partEnForet >= 0.5 && tireur.uniforme() < PART_DES_IMPASSES_GARDEES) {
        this.gardees.add(ligne);
        continue;
      }
      this.sorte[ligne] = null;
      file.push(this.autreBout(ligne, noeud));
    }
  }

  longueurEnForet(sorte: SorteDeTroncon, relief: Relief): number {
    return this.plan.lignes.reduce((s, l, rang) => (this.sorte[rang] === sorte && l.relief === relief ? s + l.longueurM : s), 0);
  }
}

// Deux villes sont reliées si aucune troisième ne se trouve entre elles : un réseau avec des
// boucles, sans liaison inutile.
function paires(points: { x: number; y: number }[]): [number, number][] {
  const d2 = (a: number, b: number) => (points[a].x - points[b].x) ** 2 + (points[a].y - points[b].y) ** 2;
  const liees: [number, number][] = [];
  for (let a = 0; a < points.length; a++) {
    for (let b = a + 1; b < points.length; b++) {
      if (points.every((_, c) => c === a || c === b || d2(a, c) + d2(b, c) >= d2(a, b))) liees.push([a, b]);
    }
  }
  return liees;
}

// Pôles : villes, puis usines en zone d'activité (D-0197 C8), au bord du nœud le plus proche
// parmi ceux qui conviennent.
export function polesDuBassin(g: Grille, p: ParametresDuGenerateur, noeuds: { x: number; y: number }[], convient: (noeud: number) => boolean = () => true): Poles {
  const noeudLePlusProche = ({ x, y }: { x: number; y: number }): number => {
    let [meilleur, distance] = [-1, Infinity];
    noeuds.forEach((n, k) => {
      const d = (n.x - x) ** 2 + (n.y - y) ** 2;
      if (d < distance && convient(k)) [meilleur, distance] = [k, d];
    });
    return meilleur;
  };
  const centre = (cellule: number) => {
    const { x, y } = coordonnees(g, cellule);
    const demiPas = Math.floor(g.pasM / 2);
    return { x: x * g.pasM + demiPas, y: y * g.pasM + demiPas };
  };
  const villes = centresDesPaquets(g, 'urbain', cellulesPourHa(g, HAMEAU_HA)).map(centre);
  const sites = centresDesPaquets(g, 'activite', 1).map(centre);
  const usines = Array.from({ length: p.nombreDUsines }, (_, k) => sites[k % Math.max(1, sites.length)] ?? villes[0]);
  return { villes, usines, noeudsDesVilles: villes.map(noeudLePlusProche), noeudsDesUsines: usines.map(noeudLePlusProche) };
}

export function genererReseau(g: Grille, massif: number[], ilots: Ilots, rives: Rives, p: ParametresDuGenerateur, tireur: Tireur): Reseau {
  const plan = graphe(g, ilots, rives);
  const poles = polesDuBassin(g, p, plan.noeuds);
  const { villes, noeudsDesVilles, noeudsDesUsines } = poles;
  const trace = new Trace(plan, new Set([...noeudsDesVilles, ...noeudsDesUsines]));

  const maille = (MAILLE_DES_ROUTES_PUBLIQUES_HA * M2_PAR_HA) / surfaceCelluleM2(g);
  plan.lignes.forEach((l, rang) => {
    if (l.anciennete >= maille && !l.coursDEau) trace.sorte[rang] = 'route_publique';
  });
  trace.relierLesRoutes('route_publique');
  const grandeRoute = (chemin: number[] | null) => {
    for (const ligne of chemin ?? []) {
      trace.sorte[ligne] = 'route_publique';
      trace.entreVilles[ligne] = true;
    }
  };
  // Un hameau n'attire pas de grande route : seules les villes de D-0283 en ont.
  for (const [a, b] of paires(villes.slice(0, Math.max(2, p.nombreDeVilles)))) {
    grandeRoute(trace.cheminVers([noeudsDesVilles[a]], (n) => n === noeudsDesVilles[b]));
  }
  // Les grandes routes ne s'arrêtent pas au bord du bassin : elles en sortent de plusieurs côtés.
  const auBord = plan.noeuds.map((_, k) => k).filter((k) => plan.lignesDuNoeud[k].length === 1);
  const milieu = (g.largeur * g.pasM) / 2;
  const cote = (k: number) => ((Math.atan2(plan.noeuds[k].y - milieu, plan.noeuds[k].x - milieu) + Math.PI) / (2 * Math.PI)) * SORTIES_DU_BASSIN;
  const horsDuBassin: [number, number][][] = [];
  for (let c = 0; c < SORTIES_DU_BASSIN; c++) {
    const sorties = auBord.filter((k) => Math.abs(cote(k) - c - 0.5) < 0.25);
    if (sorties.length === 0) continue;
    const chemin = trace.cheminVers(sorties, (n) => noeudsDesVilles.slice(0, p.nombreDeVilles).includes(n) || plan.lignesDuNoeud[n].some((l) => trace.entreVilles[l]));
    grandeRoute(chemin);
    const sortie = sorties.find((k) => chemin?.includes(plan.lignesDuNoeud[k][0]));
    if (sortie !== undefined) horsDuBassin.push(prolonger(g, plan.noeuds[sortie]));
  }
  for (const usine of [...noeudsDesUsines, ...noeudsDesVilles]) {
    for (const ligne of trace.cheminVers([usine], (n) => plan.lignesDuNoeud[n].some((l) => trace.estCamionnable(l))) ?? []) trace.sorte[ligne] = 'route_publique';
  }

  // Forêt : les lignes, de la plus ancienne à la plus récente, jusqu'à la densité voulue.
  const haParCellule = surfaceCelluleM2(g) / M2_PAR_HA;
  const foretHa: Record<Relief, number> = { plaine: 0, colline: 0, montagne: 0 };
  g.occupation.forEach((o, i) => {
    if (o === 'foret') foretHa[g.relief[i]] += haParCellule;
  });
  const parAnciennete = plan.lignes.map((_, rang) => rang).filter((rang) => plan.lignes[rang].anciennete > 0);
  // Une route qui longe l'eau passe après celles qui la franchissent.
  const priorite = (rang: number) => plan.lignes[rang].anciennete * (plan.lignes[rang].coursDEau ? RECUL_AU_BORD_DE_L_EAU : 1);
  parAnciennete.sort((a, b) => priorite(b) - priorite(a) || a - b);
  // Une ligne qui relie deux points déjà desservis ne fait pas d'impasse : elle passe avant.
  const dessert = (noeud: number) => plan.lignesDuNoeud[noeud].some((l) => trace.sorte[l] !== null);
  function* enReliantDAbord(oui: boolean): Generator<number> {
    if (oui) for (const rang of parAnciennete) if (dessert(plan.lignes[rang].de) && dessert(plan.lignes[rang].a)) yield rang;
    yield* parAnciennete;
  }
  const completer = (sorte: SorteDeTroncon, densite: Record<Relief, number>, apres: () => void) => {
    for (let passe = 0; passe < PASSES_MAX; passe++) {
      let complet = true;
      for (const r of RELIEFS) {
        let manque = densite[r] * foretHa[r] - trace.longueurEnForet(sorte, r);
        if (manque <= 0) continue;
        complet = false;
        // Les prolongements hors forêt suivent le même rang : une ligne reste entière.
        for (const rang of enReliantDAbord(sorte === 'piste' || passe > 0)) {
          const l = plan.lignes[rang];
          if (manque <= 0) break;
          if (trace.sorte[rang] !== null || l.relief !== r || l.bordeLEau) continue;
          if (l.partEnForet >= 0.5) {
            trace.sorte[rang] = sorte;
            manque -= l.longueurM;
          } else if (sorte !== 'piste') trace.sorte[rang] = 'route_publique';
        }
      }
      if (complet) return;
      if (passe < PASSES_MAX - 1) apres();
    }
  };
  const ancienne = trace.sorte.map((s) => s !== null);
  completer('route_forestiere', p.routesForestieresMHa, () => {
    trace.relierLesRoutes();
    trace.retirerLesImpasses((ligne) => !ancienne[ligne], tireur);
  });
  trace.relierLesRoutes();
  trace.retirerLesIsoles(trace.estCamionnable);
  completer('piste', p.pistesMHa, () => {
    trace.retirerLesIsoles((ligne) => trace.sorte[ligne] !== null);
    trace.retirerLesImpasses((ligne) => trace.sorte[ligne] === 'piste', tireur);
  });

  return { ...assembler(g, massif, p, trace, poles), horsDuBassin };
}

export interface Poles {
  villes: { x: number; y: number }[];
  usines: { x: number; y: number }[];
  noeudsDesVilles: number[];
  noeudsDesUsines: number[];
}

// Range les cellules d'un massif par carreaux d'environ une place de dépôt, en serpentin :
// des pas réguliers dans cet ordre répartissent les places sur tout le massif.
function parCarreaux(g: Grille, cellules: number[], cote: number): number[] {
  const rang = (i: number) => {
    const { x, y } = coordonnees(g, i);
    const cy = Math.floor(y / cote);
    const cx = Math.floor(x / cote);
    const colonnes = Math.ceil(g.largeur / cote);
    return cy * colonnes + (cy % 2 === 0 ? cx : colonnes - 1 - cx);
  };
  const rangs = new Map(cellules.map((i) => [i, rang(i)]));
  return [...cellules].sort((a, b) => rangs.get(a)! - rangs.get(b)! || a - b);
}

// Du tracé aux nœuds et tronçons du paquet, avec les places de dépôt au bord des routes.
export function assembler(g: Grille, massif: number[], p: ParametresDuGenerateur, trace: Trace, poles: Poles): Omit<Reseau, 'horsDuBassin'> {
  const { plan } = trace;
  const noeuds: Noeud[] = [];
  const troncons: TronconGenere[] = [];
  const idDuNoeud = new Map<number, string>();
  const ajouterNoeud = (prefixe: string, x: number, y: number) => {
    noeuds.push({ id: `${prefixe}-${noeuds.length}`, x, y });
    return noeuds[noeuds.length - 1].id;
  };
  const noeudDuPlan = (k: number) => {
    if (!idDuNoeud.has(k)) idDuNoeud.set(k, ajouterNoeud('n', plan.noeuds[k].x, plan.noeuds[k].y));
    return idDuNoeud.get(k)!;
  };
  const ajouterTroncon = (de: string, a: string, sorte: SorteDeTroncon, relief: Relief, points: [number, number][], longueurM: number, entreVilles: boolean) => {
    troncons.push({ id: `t-${troncons.length}`, de, a, sorte, relief, longueurM, points, entreVilles });
  };

  const poser = (prefixe: string, points: { x: number; y: number }[], rattachements: number[]) =>
    points.map(({ x, y }, k) => {
      const id = ajouterNoeud(prefixe, x, y);
      const n = plan.noeuds[rattachements[k]];
      ajouterTroncon(id, noeudDuPlan(rattachements[k]), 'route_publique', 'plaine', [[x, y], [n.x, n.y]], Math.max(g.pasM, Math.round(Math.hypot(n.x - x, n.y - y))), false);
      return id;
    });
  const villes = poser('ville', poles.villes, poles.noeudsDesVilles);
  const usines = poser('usine', poles.usines, poles.noeudsDesUsines);

  // Une place de dépôt se pose à un carrefour ou au milieu d'une route, en forêt ou en lisière.
  const candidats = new Map<string, Noeud>();
  const proposer = (id: string, k: number) => candidats.set(id, { id, ...plan.noeuds[k] });
  plan.lignes.forEach((l, rang) => {
    const sorte = trace.sorte[rang];
    if (sorte === null) return;
    const [de, a] = [noeudDuPlan(l.de), noeudDuPlan(l.a)];
    const enLisiere = l.partEnForet > 0 && sorte !== 'piste';
    if (!enLisiere || l.longueurM < LONGUEUR_COUPEE_M) {
      ajouterTroncon(de, a, sorte, l.relief, l.points, l.longueurM, trace.entreVilles[rang]);
    } else {
      const [debut, fin] = couperAuMilieu(l.points, l.longueurM);
      const milieu = ajouterNoeud('n', ...fin[0]);
      const premiere = Math.max(1, Math.round(l.longueurM / 2));
      ajouterTroncon(de, milieu, sorte, l.relief, debut, premiere, trace.entreVilles[rang]);
      ajouterTroncon(milieu, a, sorte, l.relief, fin, l.longueurM - premiere, trace.entreVilles[rang]);
      candidats.set(milieu, noeuds[noeuds.length - 1]);
    }
    if (enLisiere) {
      proposer(de, l.de);
      proposer(a, l.a);
    }
  });

  const cellulesParMassif = new Map<number, number[]>();
  massif.forEach((m, i) => {
    if (m < 0) return;
    const liste = cellulesParMassif.get(m);
    if (liste === undefined) cellulesParMassif.set(m, [i]);
    else liste.push(i);
  });
  const haParCellule = surfaceCelluleM2(g) / M2_PAR_HA;
  const coteDUnCarreau = Math.max(1, Math.round(Math.sqrt(p.haDeForetParPlaceDeDepot / haParCellule)));
  const placesDeDepot: string[] = [];
  // Un massif trop petit pour une place à lui est desservi par la plus proche (D-0192).
  for (const [, cellules] of [...cellulesParMassif.entries()].sort((a, b) => a[0] - b[0])) {
    const nombre = Math.round((cellules.length * haParCellule) / p.haDeForetParPlaceDeDepot);
    if (nombre === 0) continue;
    const pas = cellules.length / nombre;
    const rangees = parCarreaux(g, cellules, coteDUnCarreau);
    for (let k = 0; k < nombre; k++) {
      const { x, y } = coordonnees(g, rangees[Math.floor((k + 0.5) * pas)]);
      let [meilleur, distance] = ['', Infinity];
      for (const [id, n] of candidats) {
        const d = (n.x - x * g.pasM) ** 2 + (n.y - y * g.pasM) ** 2;
        if (d < distance) [meilleur, distance] = [id, d];
      }
      if (meilleur === '') throw new Error('pas assez de carrefours pour les places de dépôt');
      candidats.delete(meilleur);
      placesDeDepot.push(meilleur);
    }
  }

  const chemins = plan.lignes.filter((l, rang) => trace.sorte[rang] === null && l.partEnForet >= 0.5 && l.anciennete > 0 && !l.coursDEau).map((l) => l.points);
  return { noeuds, troncons, chemins, placesDeDepot, usines, villes };
}

function couperAuMilieu(points: [number, number][], longueurM: number): [[number, number][], [number, number][]] {
  let reste = longueurM / 2;
  for (let k = 1; k < points.length; k++) {
    const [[x1, y1], [x2, y2]] = [points[k - 1], points[k]];
    const pas = Math.hypot(x2 - x1, y2 - y1);
    if (pas >= reste || k === points.length - 1) {
      const t = pas === 0 ? 0 : Math.min(1, reste / pas);
      const milieu: [number, number] = [Math.round(x1 + (x2 - x1) * t), Math.round(y1 + (y2 - y1) * t)];
      return [[...points.slice(0, k), milieu], [milieu, ...points.slice(k)]];
    }
    reste -= pas;
  }
  throw new RangeError('route sans longueur');
}
