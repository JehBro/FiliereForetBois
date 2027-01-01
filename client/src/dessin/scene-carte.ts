// La maquette du bassin : une scène 3D vue par une caméra sans perspective, à angle fixe
// (D-0126). Elle dessine et dit ce qui est sous le pointeur ; elle ne décide de rien.
//
// Repère : x vers l'est, z vers le sud, y vers le haut, en mètres.

import * as THREE from 'three';
import { Emprises } from '../vues/emprises';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { coursDEauParSorte, octetsDe, type Bassin, type CalqueDeCouleur } from '../vues/bassin';
import { calquesVisibles, equidistanceDesCourbes, niveauDeZoom, type Calque, type NiveauDeZoom } from '../vues/carte';
import { ForetDessinee } from './arbres';
import { ecrireLesIdentites, matiereDuSol, textureDesAltitudes, textureDesIdentites, type ReglagesDuSol } from './sol';

// Choix d'affichage, sans effet sur le jeu : largeurs de terrain, en mètres, où l'on change
// de niveau de zoom (D-0195).
const SEUILS = { bassinAuDelaDe: 20_000, massifAuDelaDe: 1_800 };
const LARGEUR_VUE_MIN_M = 500;
// Le relief est à sa vraie hauteur ; seul l'ombrage est renforcé, comme sur une carte.
const RENFORT_DE_L_OMBRAGE = 2;
// Le bord du monde dessiné reste toujours plus loin que l'écran, hauteurs comprises.
const RESERVE_AU_BORD_M = 2_500;
const GLISSEMENT_MIN_M = 4_000; // de quoi décaler le bassin entier à côté du panneau
const VOILE_DES_ALENTOURS = 0.45;
const DIRECTION_DE_LA_CAMERA = new THREE.Vector3(-1, 1.05, 1).normalize();
const RECUL_DE_LA_CAMERA_M = 200_000;
const COULEUR_DE_L_EAU = '#7db4d6';
const PAS_DES_ROUTES_M = 150; // une route est découpée pour suivre le relief

const MARGE_DES_ARBRES_PX = 160;

const ROUTES: { sorte: string; calque: Calque; couleur: string; epaisseur: number }[] = [
  { sorte: 'chemin', calque: 'chemins', couleur: '#d9c9a3', epaisseur: 1.4 },
  { sorte: 'piste', calque: 'pistes', couleur: '#8a5f33', epaisseur: 1.5 },
  { sorte: 'route_forestiere', calque: 'routes_forestieres', couleur: '#fff8e6', epaisseur: 2.2 },
  { sorte: 'route_publique', calque: 'routes_de_campagne', couleur: '#6b625d', epaisseur: 2 },
  { sorte: 'grande_route', calque: 'grandes_routes', couleur: '#4a4340', epaisseur: 3.5 },
];

export interface Point {
  x: number;
  y: number;
}

export class SceneDeLaCarte {
  private readonly rendu: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.OrthographicCamera();
  private readonly texture: THREE.DataTexture;
  private readonly alentours: THREE.DataTexture;
  private readonly sol: ReglagesDuSol;
  private readonly foret: ForetDessinee;
  private readonly parCalque = new Map<Calque, THREE.Object3D[]>();
  private readonly traits: LineMaterial[] = [];
  private contourDeLaSelection: LineSegments2 | null = null;
  private contourDeMesParcelles: LineSegments2 | null = null;
  private centre: Point;
  private largeurVueM: number;
  private calque: CalqueDeCouleur = 'type';
  private niveauPeint: NiveauDeZoom | null = null;
  private imagePrevue = false;
  // Vue pour laquelle les arbres sont plantés.
  private plantee: { centre: Point; largeurVueM: number } | null = null;

  constructor(
    private readonly toile: HTMLCanvasElement,
    private readonly bassin: Bassin,
    // Appelé après chaque image : les étiquettes HTML suivent la carte.
    private readonly apresLImage: () => void,
  ) {
    this.rendu = new THREE.WebGLRenderer({ canvas: toile, antialias: true, alpha: true });
    this.rendu.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.centre = { x: bassin.largeurM / 2, y: bassin.hauteurM / 2 };
    this.largeurVueM = this.largeurVueMaxM();

    this.scene.add(new THREE.HemisphereLight('#ffffff', '#cfc6b4', 1.9));
    const soleil = new THREE.DirectionalLight('#fff4dc', 1.7);
    soleil.position.set(0.7, 1, 0.5);
    this.scene.add(soleil);

    const { largeur, hauteur, relief, alentours } = bassin.fond;
    this.texture = new THREE.DataTexture(new Uint8Array(largeur * hauteur * 4), largeur, hauteur);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.magFilter = THREE.NearestFilter;
    this.texture.minFilter = THREE.LinearMipmapLinearFilter;
    this.texture.generateMipmaps = true;
    this.alentours = new THREE.DataTexture(new Uint8Array(alentours.largeur * alentours.hauteur * 4), alentours.largeur, alentours.hauteur);
    this.alentours.colorSpace = THREE.SRGBColorSpace;
    this.sol = {
      identites: { value: textureDesIdentites(bassin.identites, (c) => !bassin.estHorsDuBassin(c), largeur, hauteur) },
      altitudes: { value: textureDesAltitudes(bassin.fond.relief.altitudesM, bassin.fond.relief.largeur, bassin.fond.relief.hauteur) },
      taille: { value: new THREE.Vector2(largeur, hauteur) },
      alentours: { value: this.alentours },
      origineDesAlentours: { value: alentours.origineCellules },
      pasDesAlentours: { value: alentours.pasCellules },
      origineDuRelief: { value: relief.origineCellules },
      pasDuRelief: { value: relief.pasCellules },
      voile: { value: 0 },
      limites: { value: 0 },
      equidistance: { value: 1 },
    };
    this.scene.add(this.terrain());

    // Sous les routes, pour qu'un pont passe au-dessus de l'eau.
    const eaux = coursDEauParSorte(bassin.fond.coursDEau);
    this.ajouterDesTraits('ruisseaux', this.decouper(eaux.ruisseau), COULEUR_DE_L_EAU, 1.4);
    this.ajouterDesTraits('rivieres', this.decouper(eaux.riviere), COULEUR_DE_L_EAU, 2.6);
    for (const { sorte, calque, couleur, epaisseur } of ROUTES) this.ajouterDesTraits(calque, this.decouper(bassin.fond.routes[sorte] ?? []), couleur, epaisseur);
    this.montrerMesParcelles();
    this.ajouterLesPlacesDeDepot();

    this.foret = new ForetDessinee(bassin, new Emprises({ ...bassin.fond.routes, ...eaux }), (x, y) => this.hauteurDuSol(x, y));
    this.scene.add(this.foret.groupe);
    this.redimensionner();
  }

  // ------------------------------------------------------------ construction

  private hauteurDuSol(x: number, y: number): number {
    return this.bassin.altitudeEn(x, y);
  }

  private terrain(): THREE.Mesh {
    const { relief, pasM } = this.bassin.fond;
    const pas = relief.pasCellules * pasM;
    const origine = relief.origineCellules * pasM;
    const positions: number[] = [];
    const uv: number[] = [];
    const triangles: number[] = [];
    for (let j = 0; j < relief.hauteur; j++) {
      for (let i = 0; i < relief.largeur; i++) {
        const [x, z] = [origine + i * pas, origine + j * pas];
        positions.push(x, relief.altitudesM[j * relief.largeur + i], z);
        uv.push(x / this.bassin.largeurM, z / this.bassin.hauteurM); // 0 à 1 dans la fenêtre du bassin
        if (i + 1 === relief.largeur || j + 1 === relief.hauteur) continue;
        const a = j * relief.largeur + i;
        const b = a + relief.largeur;
        triangles.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
    const geometrie = new THREE.BufferGeometry();
    geometrie.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometrie.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geometrie.setIndex(triangles);
    geometrie.computeVertexNormals();
    const normales = geometrie.getAttribute('normal');
    const normale = new THREE.Vector3();
    for (let k = 0; k < normales.count; k++) {
      normale.fromBufferAttribute(normales, k);
      normale.y /= RENFORT_DE_L_OMBRAGE;
      normale.normalize();
      normales.setXYZ(k, normale.x, normale.y, normale.z);
    }
    return new THREE.Mesh(geometrie, matiereDuSol(this.texture, this.sol));
  }

  private ajouterAuCalque(calque: Calque, objet: THREE.Object3D): void {
    this.parCalque.set(calque, [...(this.parCalque.get(calque) ?? []), objet]);
    this.scene.add(objet);
  }

  private traitsPoses(segments: number[], couleur: string, epaisseur: number): LineSegments2 {
    const positions: number[] = [];
    for (let i = 0; i < segments.length; i += 2) positions.push(segments[i], this.hauteurDuSol(segments[i], segments[i + 1]) + 2, segments[i + 1]);
    const matiere = new LineMaterial({ color: couleur, linewidth: epaisseur });
    this.traits.push(matiere);
    return new LineSegments2(new LineSegmentsGeometry().setPositions(positions), matiere);
  }

  private ajouterDesTraits(calque: Calque, segments: number[], couleur: string, epaisseur: number): void {
    if (segments.length > 0) this.ajouterAuCalque(calque, this.traitsPoses(segments, couleur, epaisseur));
  }

  // Un contour choisi reste visible sous les cimes.
  private passerDevantLesArbres(trait: LineSegments2): void {
    trait.renderOrder = 1;
    trait.material.transparent = true;
    trait.material.depthTest = false;
  }

  private decouper(segments: number[]): number[] {
    const morceaux: number[] = [];
    for (let i = 0; i < segments.length; i += 4) {
      const [x1, y1, x2, y2] = segments.slice(i, i + 4);
      const nombre = Math.max(1, Math.ceil(Math.hypot(x2 - x1, y2 - y1) / PAS_DES_ROUTES_M));
      for (let k = 0; k < nombre; k++) {
        for (const t of [k / nombre, (k + 1) / nombre]) morceaux.push(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t);
      }
    }
    return morceaux;
  }

  private ajouterLesPlacesDeDepot(): void {
    const { placesDeDepot } = this.bassin.fond;
    const positions: number[] = [];
    for (let i = 0; i < placesDeDepot.length; i += 2) {
      positions.push(placesDeDepot[i], this.hauteurDuSol(placesDeDepot[i], placesDeDepot[i + 1]) + 4, placesDeDepot[i + 1]);
    }
    const geometrie = new THREE.BufferGeometry();
    geometrie.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    this.ajouterAuCalque('places_de_depot', new THREE.Points(geometrie, new THREE.PointsMaterial({ color: '#7a4a21', size: 7, sizeAttenuation: false })));
  }

  // ------------------------------------------------------------ vue

  private demiCoteDuMondeM(): number {
    const { fond, largeurM, hauteurM } = this.bassin;
    return Math.min(largeurM, hauteurM) / 2 - fond.relief.origineCellules * fond.pasM;
  }

  // Profondeur de terrain couverte par l'écran, pour un mètre en largeur.
  private profondeurParLargeur(): number {
    const { clientWidth, clientHeight } = this.toile;
    return (clientWidth === 0 ? 1 : clientHeight / clientWidth) / DIRECTION_DE_LA_CAMERA.y;
  }

  // L'écran est un rectangle tourné de 45 degrés sur le terrain : le plus large qui tienne
  // dans le monde dessiné, pour n'en montrer jamais le bord.
  private largeurVueMaxM(): number {
    return (2 * Math.SQRT2 * (this.demiCoteDuMondeM() - RESERVE_AU_BORD_M - GLISSEMENT_MIN_M)) / (1 + this.profondeurParLargeur());
  }

  equidistance(): number {
    return equidistanceDesCourbes(this.largeurVueM);
  }

  metresParPixel(): number {
    return this.largeurVueM / this.toile.clientWidth;
  }

  niveau(): NiveauDeZoom {
    return niveauDeZoom(this.largeurVueM, SEUILS);
  }

  redimensionner(): void {
    const { clientWidth, clientHeight } = this.toile;
    if (clientWidth === 0 || clientHeight === 0) return;
    this.rendu.setSize(clientWidth, clientHeight, false);
    this.plantee = null;
    this.centrer(this.centre); // la forme de l'écran change ce qu'on peut montrer
    for (const trait of this.traits) trait.resolution.set(clientWidth, clientHeight);
    this.demanderUneImage();
  }

  private regler(): void {
    const proportion = this.toile.clientHeight / this.toile.clientWidth;
    const demi = this.largeurVueM / 2;
    Object.assign(this.camera, { left: -demi, right: demi, top: demi * proportion, bottom: -demi * proportion, near: 0, far: RECUL_DE_LA_CAMERA_M * 2 });
    const cible = new THREE.Vector3(this.centre.x, this.hauteurDuSol(this.centre.x, this.centre.y), this.centre.y);
    this.camera.position.copy(cible).addScaledVector(DIRECTION_DE_LA_CAMERA, RECUL_DE_LA_CAMERA_M);
    this.camera.lookAt(cible);
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();
  }

  // Point du terrain sous un point de l'écran, en pixels depuis le coin de la toile.
  terrainSous(px: number, py: number): Point {
    this.regler();
    const origine = new THREE.Vector3((px / this.toile.clientWidth) * 2 - 1, 1 - (py / this.toile.clientHeight) * 2, -1).unproject(this.camera);
    // Sans perspective, tous les rayons ont la même direction. Quelques pas suffisent pour
    // trouver où celui-ci touche le relief.
    let altitude = this.hauteurDuSol(this.centre.x, this.centre.y);
    let x = 0;
    let y = 0;
    for (let i = 0; i < 12; i++) {
      const t = (origine.y - altitude) / DIRECTION_DE_LA_CAMERA.y;
      x = origine.x - DIRECTION_DE_LA_CAMERA.x * t;
      y = origine.z - DIRECTION_DE_LA_CAMERA.z * t;
      altitude = (altitude + this.hauteurDuSol(x, y)) / 2;
    }
    return { x, y };
  }

  aLEcran(p: Point): { px: number; py: number } {
    const v = new THREE.Vector3(p.x, this.hauteurDuSol(p.x, p.y), p.y).project(this.camera);
    return { px: ((v.x + 1) / 2) * this.toile.clientWidth, py: ((1 - v.y) / 2) * this.toile.clientHeight };
  }

  // Direction du nord à l'écran, en radians dans le sens des aiguilles depuis le haut. La
  // caméra ne tourne pas : elle est la même partout.
  angleDuNord(): number {
    const [sud, nord] = [this.aPlat({ x: 0, y: 1 }), this.aPlat({ x: 0, y: 0 })];
    return Math.atan2(nord.x - sud.x, sud.y - nord.y);
  }

  // Où tombe un point du bassin, vu à plat sous le même angle, en mètres depuis le centre.
  aPlat(p: Point): Point {
    const [x, y] = [p.x - this.bassin.largeurM / 2, p.y - this.bassin.hauteurM / 2];
    return { x: (x + y) * Math.SQRT1_2, y: (y - x) * Math.SQRT1_2 * DIRECTION_DE_LA_CAMERA.y };
  }

  depuisAPlat(p: Point): Point {
    const [somme, difference] = [p.x / Math.SQRT1_2, p.y / (Math.SQRT1_2 * DIRECTION_DE_LA_CAMERA.y)];
    return { x: this.bassin.largeurM / 2 + (somme - difference) / 2, y: this.bassin.hauteurM / 2 + (somme + difference) / 2 };
  }

  // Rectangle de terrain montré à l'écran, dans le même repère que aPlat.
  vueAPlat(): { x: number; y: number; largeur: number; hauteur: number } {
    const c = this.aPlat(this.centre);
    const hauteur = this.metresParPixel() * this.toile.clientHeight;
    return { x: c.x - this.largeurVueM / 2, y: c.y - hauteur / 2, largeur: this.largeurVueM, hauteur };
  }

  glisser(de: { px: number; py: number }, vers: { px: number; py: number }): void {
    const [a, b] = [this.terrainSous(de.px, de.py), this.terrainSous(vers.px, vers.py)];
    this.centrer({ x: this.centre.x + a.x - b.x, y: this.centre.y + a.y - b.y });
  }

  centrer(p: Point, largeurVueM = this.largeurVueM): void {
    this.largeurVueM = borner(largeurVueM, LARGEUR_VUE_MIN_M, this.largeurVueMaxM());
    const { largeurM, hauteurM } = this.bassin;
    const demiEcranM = (this.largeurVueM * (1 + this.profondeurParLargeur())) / (2 * Math.SQRT2);
    const libreM = this.demiCoteDuMondeM() - RESERVE_AU_BORD_M - demiEcranM;
    const [ecartX, ecartY] = [Math.min(libreM, largeurM / 2), Math.min(libreM, hauteurM / 2)];
    this.centre = { x: borner(p.x, largeurM / 2 - ecartX, largeurM / 2 + ecartX), y: borner(p.y, hauteurM / 2 - ecartY, hauteurM / 2 + ecartY) };
    this.demanderUneImage();
  }

  // Zoome en gardant sous le pointeur le même point du terrain.
  zoomer(facteur: number, px = this.toile.clientWidth / 2, py = this.toile.clientHeight / 2): void {
    const avant = this.terrainSous(px, py);
    this.largeurVueM = borner(this.largeurVueM * facteur, LARGEUR_VUE_MIN_M, this.largeurVueMaxM());
    const apres = this.terrainSous(px, py);
    this.centrer({ x: this.centre.x + avant.x - apres.x, y: this.centre.y + avant.y - apres.y });
  }

  colorier(calque: CalqueDeCouleur): void {
    this.calque = calque;
    this.niveauPeint = null;
    this.demanderUneImage();
  }

  montrerLaSelection(unites: ReadonlySet<number>): void {
    this.contourDeLaSelection = this.remplacerLeContour(this.contourDeLaSelection, unites, '#000000', 3.5);
  }

  // D-0264 point 4 : mes parcelles se reconnaissent à leur contour épais.
  montrerMesParcelles(): void {
    this.contourDeMesParcelles = this.remplacerLeContour(this.contourDeMesParcelles, this.bassin.miennes, '#d55e00', 4);
  }

  // U-0167 : des forêts ont été réunies ou découpées.
  redessinerLesForets(): void {
    ecrireLesIdentites(this.sol.identites.value, this.bassin.identites, (c) => !this.bassin.estHorsDuBassin(c));
    this.plantee = null;
    this.colorier(this.calque);
  }

  private remplacerLeContour(ancien: LineSegments2 | null, unites: ReadonlySet<number>, couleur: string, epaisseur: number): LineSegments2 | null {
    if (ancien !== null) {
      this.scene.remove(ancien);
      ancien.geometry.dispose();
      this.traits.splice(this.traits.indexOf(ancien.material), 1);
      ancien.material.dispose();
    }
    this.demanderUneImage();
    const trace = this.bassin.contour(unites);
    if (trace.length === 0) return null;
    const contour = this.traitsPoses(trace, couleur, epaisseur);
    contour.material.resolution.set(this.toile.clientWidth, this.toile.clientHeight);
    this.passerDevantLesArbres(contour);
    this.scene.add(contour);
    return contour;
  }

  // Unités dont une cellule tombe dans un rectangle de l'écran.
  unitesDansLeRectangle(a: { px: number; py: number }, b: { px: number; py: number }): Set<number> {
    const trouvees = new Set<number>();
    const [gauche, droite] = [Math.min(a.px, b.px), Math.max(a.px, b.px)];
    const [haut, bas] = [Math.min(a.py, b.py), Math.max(a.py, b.py)];
    for (const cellule of this.cellulesAutourDe([[gauche, haut], [droite, haut], [droite, bas], [gauche, bas]], 0)) {
      const unite = this.bassin.uniteDeLaCellule(cellule);
      if (unite === null || trouvees.has(unite)) continue;
      const { largeur, pasM } = this.bassin.fond;
      const p = this.aLEcran({ x: ((cellule % largeur) + 0.5) * pasM, y: (Math.floor(cellule / largeur) + 0.5) * pasM });
      if (p.px >= gauche && p.px <= droite && p.py >= haut && p.py <= bas) trouvees.add(unite);
    }
    return trouvees;
  }

  // Cellules du rectangle de terrain qui entoure des points de l'écran, avec une marge.
  private cellulesAutourDe(points: number[][], marge: number): number[] {
    const { largeur, hauteur, pasM } = this.bassin.fond;
    const terrain = points.map(([px, py]) => this.terrainSous(px, py));
    const bornes = (valeurs: number[], max: number) => [
      borner(Math.floor(Math.min(...valeurs) / pasM) - marge, 0, max - 1),
      borner(Math.ceil(Math.max(...valeurs) / pasM) + marge, 0, max - 1),
    ];
    const [x1, x2] = bornes(terrain.map((t) => t.x), largeur);
    const [y1, y2] = bornes(terrain.map((t) => t.y), hauteur);
    const cellules: number[] = [];
    for (let y = y1; y <= y2; y++) for (let x = x1; x <= x2; x++) cellules.push(y * largeur + x);
    return cellules;
  }

  // ------------------------------------------------------------ image

  demanderUneImage(): void {
    if (this.imagePrevue) return;
    this.imagePrevue = true;
    requestAnimationFrame(() => {
      this.imagePrevue = false;
      this.dessiner();
    });
  }

  private dessiner(): void {
    this.regler();
    const niveau = this.niveau();
    if (niveau !== this.niveauPeint) this.peindre(niveau);
    // Chaque niveau ajoute ses détails à ceux des niveaux plus lointains.
    const visibles = new Set<Calque>(calquesVisibles('bassin'));
    if (niveau !== 'bassin') for (const c of calquesVisibles('massif')) visibles.add(c);
    if (niveau === 'unite_de_gestion') for (const c of calquesVisibles('unite_de_gestion')) visibles.add(c);
    this.parCalque.forEach((objets, calque) => objets.forEach((o) => (o.visible = visibles.has(calque))));

    this.sol.limites.value = visibles.has('unites_de_gestion') ? 0.75 : 0;
    this.sol.voile.value = niveau === 'bassin' ? 0 : VOILE_DES_ALENTOURS;
    this.sol.equidistance.value = this.equidistance();

    this.foret.groupe.visible = visibles.has('arbres');
    if (this.foret.groupe.visible) {
      if (this.ilFautReplanter()) this.replanter();
    }
    this.rendu.render(this.scene, this.camera);
    this.apresLImage();
  }

  // Replanter coûte plus cher que dessiner : on plante un peu plus large que l'écran, et on
  // ne recommence que si la vue sort de cette marge.
  private ilFautReplanter(): boolean {
    if (this.plantee === null) return true;
    const glisse = Math.hypot(this.centre.x - this.plantee.centre.x, this.centre.y - this.plantee.centre.y) / this.metresParPixel();
    const zoom = this.largeurVueM / this.plantee.largeurVueM;
    return glisse > MARGE_DES_ARBRES_PX / 2 || zoom > 1.05 || zoom < 0.6;
  }

  private replanter(): void {
    this.plantee = { centre: this.centre, largeurVueM: this.largeurVueM };
    const { clientWidth: l, clientHeight: h } = this.toile;
    const m = MARGE_DES_ARBRES_PX;
    this.foret.planter(this.cellulesAutourDe([[-m, -m], [l + m, -m], [l + m, h + m], [-m, h + m]], 1).filter((c) => this.celluleVisible(c)));
  }

  private celluleVisible(cellule: number): boolean {
    const { largeur, pasM } = this.bassin.fond;
    const { px, py } = this.aLEcran({ x: ((cellule % largeur) + 0.5) * pasM, y: (Math.floor(cellule / largeur) + 0.5) * pasM });
    const marge = MARGE_DES_ARBRES_PX;
    return px > -marge && py > -marge && px < this.toile.clientWidth + marge && py < this.toile.clientHeight + marge;
  }

  private peindre(niveau: NiveauDeZoom): void {
    this.niveauPeint = niveau;
    this.remplir(this.texture, (cellule) => this.bassin.couleurDeLaCellule(cellule, this.calque, niveau));
    this.remplir(this.alentours, (cellule) => this.bassin.couleurDesAlentours(cellule, this.calque));
  }

  private remplir(texture: THREE.DataTexture, couleurDe: (cellule: number) => string): void {
    const pixels = new Uint32Array((texture.image.data as Uint8Array).buffer);
    const connus = new Map<string, number>();
    for (let cellule = 0; cellule < pixels.length; cellule++) {
      const couleur = couleurDe(cellule);
      let pixel = connus.get(couleur);
      if (pixel === undefined) connus.set(couleur, (pixel = new Uint32Array(Uint8Array.of(...octetsDe(couleur), 255).buffer)[0]));
      pixels[cellule] = pixel;
    }
    texture.needsUpdate = true;
  }
}

function borner(valeur: number, min: number, max: number): number {
  return Math.min(Math.max(valeur, min), max);
}
