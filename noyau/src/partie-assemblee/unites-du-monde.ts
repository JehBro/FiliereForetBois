// Les unités de gestion vues par la partie : à qui, comment on y travaille, ce que le
// propriétaire verse sur ses ventes. Rien de cela ne change pendant la partie, sauf pour les forêts que
// le joueur redessine (monde-redessine.ts).

import { tauxEnDixMilliemes } from '../argent/argent';
import type { PaquetDeBassin } from '../bassin/format';
import { capaciteDUnePlaceDeDepot, type ReliefDUnePlace } from '../economie/depot';
import { creerAleas, parametresAleasDepuis } from '../foret/aleas';
import { depuisM3, type Volume } from '../foret/grandeurs';
import { creerStation, type ClasseDExploitabilite } from '../geographie/station';
import { lireTable, type Parametres } from '../parametres';
import type { NiveauDeDesserte, RegleDeRecolte } from '../recolte/valeurs';
import type { Archetype } from './valeurs';

export interface Proprietaire {
  id: string;
  archetype: Archetype | 'joueur';
  // Seulement en forêt publique.
  statut?: 'domaniale' | 'communale';
  unites: number[];
  surfaceHa: number;
}

export interface UniteDuMonde {
  proprietaire: Proprietaire;
  surfaceM2: number;
  // Ce qu'elle mesurait au premier jour ; 0 pour une part détachée depuis.
  surfaceDeDepartM2: number;
  // Rang de la forêt dont elle prend la route : le sien, ou celui de la forêt dont elle a été détachée.
  acces: number;
  terrain: 'mecanisable' | 'cable';
  desserte: NiveauDeDesserte;
  // Faux là où le relief interdit toute exploitation (D-0301 P5).
  exploitable: boolean;
  classe: ClasseDExploitabilite;
  enMontagne: boolean;
  // Rangs des unités qui la touchent.
  voisines: number[];
  // Ce qui la sépare de chaque voisine, dans le même ordre.
  separations: ('route' | 'piste' | null)[];
  bordeUneRoute: boolean;
  // Son milieu, en mètres ; y croît vers le sud.
  centre: { x: number; y: number };
  massif: number;
  // Sa place de dépôt, en mètres ; y croît vers le sud.
  lieu: { x: number; y: number };
  distanceARouteM: number;
  // Rang de cette place parmi celles du bassin.
  place: number;
  distanceAuBatiM: number;
  // Ce que le sol et l'exposition ajoutent aux dégâts d'une tempête.
  facteurTempete: number;
  // Hauteur rapportée à la médiane du type, en millièmes.
  indiceDeHauteur: number;
  // CVO et frais de garderie : part du prix de vente sur pied, en dix-millièmes.
  prelevementsSurLaVente: number;
}

type UniteDuPaquet = PaquetDeBassin['unites'][number];

const CM_PAR_DM = 10; // constante : unité de longueur
const M2_PAR_HA = 10_000; // constante : unité de surface
const TOUJOURS_PORTANT = 2; // constante : code IGN de la portance
const ITINERAIRE_A_CREER = 2; // constante : code IGN de l'itinéraire de débardage
const ITINERAIRE_IMPOSSIBLE = 3; // constante : code IGN de l'itinéraire de débardage

function surfaceDe(unite: UniteDuPaquet): number {
  return unite.parcelles.reduce((s, pa) => s + pa.surfaceM2, 0);
}

export function lesProprietaires(bassin: PaquetDeBassin): Proprietaire[] {
  const proprietaires = bassin.acteurs.map((a): Proprietaire => ({ id: a.id, archetype: (a.archetype ?? 'publique') as Archetype, statut: a.statut, unites: [], surfaceHa: 0 }));
  const parId = new Map(proprietaires.map((pr) => [pr.id, pr]));
  bassin.unites.forEach((u, rang) => {
    const proprietaire = parId.get(u.propriete ?? '');
    if (proprietaire === undefined) throw new Error(`unité ${u.id} : propriétaire absent du bassin`);
    proprietaire.unites.push(rang);
    proprietaire.surfaceHa += surfaceDe(u) / M2_PAR_HA;
  });
  return proprietaires;
}

export function proprietaireDuJoueur(id: string): Proprietaire {
  return { id, archetype: 'joueur', unites: [], surfaceHa: 0 };
}

// D-0333 P2 : chaque place de dépôt, au bord d'une route empierrée, tient un volume selon son relief :
// celui de la première unité qu'elle sert.
export function lesPlacesDeDepot({ unites }: PaquetDeBassin, p: Parametres): { rangs: Map<string, number>; capacites: Volume[] } {
  const table = lireTable(p, 'capacite_place_depot_m3') as Record<ReliefDUnePlace, number>;
  const rangs = new Map<string, number>();
  const capacites: Volume[] = [];
  for (const { id, placeDeDepot, relief } of unites) {
    if (placeDeDepot === undefined || relief === undefined) throw new Error(`unité ${id} : place de dépôt ou relief absent du bassin`);
    if (rangs.has(placeDeDepot)) continue;
    rangs.set(placeDeDepot, capacites.length);
    capacites.push(depuisM3(capaciteDUnePlaceDeDepot(relief, table)));
  }
  return { rangs, capacites };
}

export function lesUnites(bassin: PaquetDeBassin, places: Map<string, number>, proprietaires: Proprietaire[], recolte: RegleDeRecolte, p: Parametres): UniteDuMonde[] {
  const parId = new Map(proprietaires.map((pr) => [pr.id, pr]));
  const station = creerStation(p);
  const cvo = tauxEnDixMilliemes(lireTable(p, 'taux_cvo').proprietaire_sur_pied);
  const garderie = lireTable(p, 'frais_garderie');
  const aleas = creerAleas(parametresAleasDepuis(p));
  const lieux = new Map(bassin.reseau.noeuds.map(({ id, x, y }) => [id, { x, y }]));

  return bassin.unites.map((u, rang): UniteDuMonde => {
    const proprietaire = parId.get(u.propriete ?? '')!;
    const pente = u.depart?.terrain.penteMinPct;
    if (pente === undefined) throw new Error(`unité ${u.id} : pente absente du bassin`);
    // D-0290 P6 : la forêt publique verse ses frais de garderie en plus de la CVO.
    const partGarderie = u.relief === 'montagne' ? garderie.montagne : garderie.plaine;
    const classe = exploitabilite(u, pente, station);
    const { sol, terrain, indiceDeHauteurMilliemes } = u.depart!;
    const lieu = lieux.get(u.placeDeDepot ?? '');
    if (lieu === undefined || u.massif === undefined || u.distanceAuBatiM === undefined) throw new Error(`unité ${u.id} : place de dépôt, massif ou distance au bâti absents du bassin`);
    const engorge = [sol.gleyDm, sol.pseudogleyDm].some((dm) => station.solEngorge(dm === null ? null : dm * CM_PAR_DM));
    return {
      proprietaire,
      surfaceM2: surfaceDe(u),
      surfaceDeDepartM2: surfaceDe(u),
      acces: rang,
      terrain: recolte.cableNecessaire(pente, pisteAPortee(u)) ? 'cable' : 'mecanisable',
      desserte: recolte.niveauDeDepart(classe),
      classe,
      enMontagne: u.relief === 'montagne',
      voisines: u.voisines ?? [],
      separations: u.separations ?? [],
      bordeUneRoute: u.bordeUneRoute ?? false,
      centre: u.centre ?? lieu,
      massif: u.massif,
      lieu,
      // Les places de dépôt sont au bord des routes.
      distanceARouteM: u.distanceRouteM!,
      place: places.get(u.placeDeDepot!)!,
      distanceAuBatiM: u.distanceAuBatiM,
      facteurTempete: aleas.facteurSol({ superficiel: station.solSuperficiel(sol.profondeurDm * CM_PAR_DM), engorgeEnHiver: engorge }) * aleas.facteurExposition(terrain.expositionDegres ?? null),
      indiceDeHauteur: indiceDeHauteurMilliemes,
      exploitable: station.peutEtreMiseEnVente(classe),
      prelevementsSurLaVente: cvo + (proprietaire.archetype === 'publique' ? tauxEnDixMilliemes(partGarderie) : 0),
    };
  });
}

// R-29 : faute de distance de treuil dans le registre, une piste est à portée quand l'IGN
// relève un itinéraire de débardage qui existe déjà.
function pisteAPortee({ depart }: UniteDuPaquet): boolean {
  const itineraire = depart?.terrain.itineraire;
  return itineraire !== ITINERAIRE_A_CREER && itineraire !== ITINERAIRE_IMPOSSIBLE;
}

// D-0284 P4 : distance, pente, et terrain accidenté, sans piste ou non portant une partie
// de l'année.
function exploitabilite(unite: UniteDuPaquet, pentePct: number, station: ReturnType<typeof creerStation>): ClasseDExploitabilite {
  const { distanceDebardageM, depart } = unite;
  const { portance, asperite, itineraire } = depart!.terrain;
  if (distanceDebardageM === undefined || unite.distanceRouteM === undefined || itineraire === undefined) throw new Error(`unité ${unite.id} : débardage absent du bassin`);
  const impraticable = asperite > 0 || itineraire === ITINERAIRE_A_CREER || portance < TOUJOURS_PORTANT;
  const points = station.pointsDExploitabilite(distanceDebardageM, pentePct, impraticable);
  return station.classeDExploitabilite(points, itineraire === ITINERAIRE_IMPOSSIBLE);
}
