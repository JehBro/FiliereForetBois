// Arbres modèles de la carte (D-0276) : une silhouette par groupe d'essences, une taille par
// stade, un nombre proportionnel à la densité. Même graine, mêmes arbres (D-0030).

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { GroupeDArbres, StadeDeCroissance, UniteDuFond } from '../../../noyau/src/bassin/fond-de-carte';
import type { Emprises } from '../vues/emprises';
import type { Bassin } from '../vues/bassin';
import { arbresAffiches } from '../vues/carte';

// Choix d'affichage, sans effet sur le jeu.
const TIGES_PAR_ARBRE = 7;
const ARBRES_MAX_PAR_UNITE = 5000;
const ARBRES_MAX_A_L_ECRAN = 60_000;
// Semis, fourrés et rejets de taillis sont trop fins pour être comptés comme tiges : on les
// montre quand même.
const TIGES_HA_DES_JEUNES = 900;
const REJETS_HA_DU_TAILLIS = 500;

// Hauteur dessinée, en mètres, un peu plus que nature pour rester lisible.
const HAUTEUR_M: Record<StadeDeCroissance, number> = { semis: 3, fourre: 7, perchis: 14, jeune_futaie: 22, futaie_adulte: 32, gros_bois: 40 };
const HAUTEUR_DU_TAILLIS_M = 13;
// Largeur du houppier par rapport à la silhouette : un jeune peuplement est serré, les cimes
// s'y touchent.
const LARGEUR: Record<StadeDeCroissance, number> = { semis: 1.4, fourre: 1.4, perchis: 1.3, jeune_futaie: 1, futaie_adulte: 0.9, gros_bois: 0.9 };
const LARGEUR_DU_TAILLIS = 1.4;
// Pas qui répartissent les arbres d'une cellule sans trou ni paquet (suite R2 de Roberts).
const PAS_REGULIERS = [0.7548776662, 0.5698402910];

const TRONC = '#7a5b40';
const FEUILLAGE: Record<GroupeDArbres, string> = {
  pins: '#5d8a5a',
  epicea_sapin: '#2f5d4a',
  douglas_meleze: '#4a7d5c',
  chene_chataignier: '#8aa04a',
  hetre_peuplier: '#a3bd62',
};
const GROUPES = Object.keys(FEUILLAGE) as GroupeDArbres[];

function peindre(geometrie: THREE.BufferGeometry, couleur: string): THREE.BufferGeometry {
  const sansIndex = geometrie.index === null ? geometrie : geometrie.toNonIndexed();
  const c = new THREE.Color(couleur);
  const couleurs = new Float32Array(sansIndex.getAttribute('position').count * 3);
  for (let i = 0; i < couleurs.length; i += 3) c.toArray(couleurs, i);
  sansIndex.setAttribute('color', new THREE.BufferAttribute(couleurs, 3));
  sansIndex.deleteAttribute('uv');
  return sansIndex;
}

// Un arbre de hauteur 1, le pied à l'origine.
function silhouette(groupe: GroupeDArbres): THREE.BufferGeometry {
  const tronc = (hauteur: number) => peindre(new THREE.CylinderGeometry(0.02, 0.03, hauteur, 4, 1, true).translate(0, hauteur / 2, 0), TRONC);
  const cone = (rayon: number, hauteur: number, bas: number) => peindre(new THREE.ConeGeometry(rayon, hauteur, 7).translate(0, bas + hauteur / 2, 0), FEUILLAGE[groupe]);
  const boule = (rayon: number, aplatissement: number, centre: number) =>
    peindre(new THREE.IcosahedronGeometry(rayon, 1).scale(1, aplatissement, 1).translate(0, centre, 0), FEUILLAGE[groupe]);
  switch (groupe) {
    case 'pins':
      return mergeGeometries([tronc(0.7), boule(0.24, 0.75, 0.8)]);
    case 'epicea_sapin':
      return mergeGeometries([tronc(0.15), cone(0.2, 0.9, 0.1)]);
    case 'douglas_meleze':
      return mergeGeometries([tronc(0.25), cone(0.24, 0.5, 0.2), cone(0.17, 0.5, 0.5)]);
    case 'chene_chataignier':
      return mergeGeometries([tronc(0.4), boule(0.36, 0.85, 0.66)]);
    case 'hetre_peuplier':
      return mergeGeometries([tronc(0.4), boule(0.25, 1.35, 0.65)]);
  }
}

// Suite de nombres entre 0 et 1 propre à une cellule.
function suite(graine: number): () => number {
  let a = (graine * 2_654_435_761) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

function tirerLeGroupe(arbres: UniteDuFond['arbres'], tirage: number): GroupeDArbres {
  let reste = tirage * 100;
  const parts = Object.entries(arbres) as [GroupeDArbres, number][];
  for (const [groupe, part] of parts) {
    if (reste < part) return groupe;
    reste -= part;
  }
  return parts[0][0];
}

export class ForetDessinee {
  readonly groupe = new THREE.Group();
  private readonly instances: Record<string, THREE.InstancedMesh> = {};

  constructor(
    private readonly bassin: Bassin,
    private readonly emprises: Emprises,
    private readonly hauteurDuSol: (x: number, y: number) => number,
  ) {
    const matiere = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    for (const groupe of GROUPES) {
      const instances = new THREE.InstancedMesh(silhouette(groupe), matiere, ARBRES_MAX_A_L_ECRAN);
      instances.count = 0;
      instances.frustumCulled = false;
      this.instances[groupe] = instances;
      this.groupe.add(instances);
    }
  }

  // Plante les cellules données ; le compte par unité suit la densité et son plafond. Trop
  // d'arbres pour la carte graphique : on en retire partout dans la même proportion.
  planter(cellules: number[]): void {
    const { fond } = this.bassin;
    const boisees = cellules.filter((c) => this.bassin.uniteDeLaCellule(c) !== null);
    const voulus = boisees.reduce((s, c) => s + this.arbresParCellule(this.bassin.uniteDeLaCellule(c)!), 0);
    const part = Math.min(1, ARBRES_MAX_A_L_ECRAN / Math.max(voulus, 1));
    const comptes = Object.fromEntries(GROUPES.map((g) => [g, 0]));
    const matrice = new THREE.Matrix4();
    for (const cellule of boisees) {
      const alea = suite(cellule + 1);
      const nombre = Math.floor(this.arbresParCellule(this.bassin.uniteDeLaCellule(cellule)!) * part + alea());
      const [departX, departY] = [alea(), alea()];
      for (let i = 0; i < nombre; i++) {
        const x = ((cellule % fond.largeur) + ((departX + i * PAS_REGULIERS[0]) % 1)) * fond.pasM;
        const y = (Math.floor(cellule / fond.largeur) + ((departY + i * PAS_REGULIERS[1]) % 1)) * fond.pasM;
        const [tirageDuGroupe, tirageDeLaTaille, tirageDuTour] = [alea(), alea(), alea()];
        // Près d'une limite adoucie, l'arbre suit la parcelle où tombe son pied.
        const unite = this.bassin.uniteEn(x, y);
        if (unite === null || this.emprises.couvre(x, y)) continue;
        const u = fond.unites[unite];
        const groupe = tirerLeGroupe(u.arbres, tirageDuGroupe);
        if (comptes[groupe] === ARBRES_MAX_A_L_ECRAN) continue;
        const h = (u.taillis ? HAUTEUR_DU_TAILLIS_M : HAUTEUR_M[u.stade]) * (0.8 + 0.4 * tirageDeLaTaille);
        const largeur = h * (u.taillis ? LARGEUR_DU_TAILLIS : LARGEUR[u.stade]);
        matrice.makeRotationY(tirageDuTour * Math.PI).scale(new THREE.Vector3(largeur, h, largeur));
        matrice.setPosition(x, this.hauteurDuSol(x, y), y);
        this.instances[groupe].setMatrixAt(comptes[groupe]++, matrice);
      }
    }
    for (const groupe of GROUPES) {
      this.instances[groupe].count = comptes[groupe];
      this.instances[groupe].instanceMatrix.needsUpdate = true;
    }
  }

  private arbresParCellule(unite: number): number {
    const u = this.bassin.fond.unites[unite];
    const jeune = u.stade === 'semis' || u.stade === 'fourre';
    const tigesHa = u.taillis ? u.tigesHa + REJETS_HA_DU_TAILLIS : jeune ? TIGES_HA_DES_JEUNES : u.tigesHa;
    return arbresAffiches(tigesHa * u.surfaceHa, TIGES_PAR_ARBRE, ARBRES_MAX_PAR_UNITE) / this.bassin.cellulesParUnite()[unite].length;
  }
}
