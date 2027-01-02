// Ce qui ne change pas pendant la partie : qui est où, avec quels moyens, à quelle
// distance. Construit une fois à partir du paquet de bassin et des paramètres, hors de
// l'état sauvegardé.

import { appliquerTaux, depuisEuros, tauxEnDixMilliemes, type Centimes } from '../argent/argent';
import type { PaquetDeBassin } from '../bassin/format';
import { capaciteDeSciageMaxDuBassin, creerDepartDuBassin, nombreDeScieriesDuBassin, taillesDesScieries, type TailleDeScierie } from '../bots/depart-du-bassin';
import { capaciteConteneurM3, parametresDesDeparts, tresorerieDeDepartDuNegociant } from '../bots/departs';
import { salariesDUneLigne } from '../bots/vie-des-scieries';
import { creerCable, equipesDeDepart } from '../bots/chantiers-etf';
import { creerAleas, parametresAleasDepuis } from '../foret/aleas';
import { creerPlantation, diametreDeLaClasseCm } from '../foret/coupe-finale';
import { cotisationDFCI } from '../etat/aides-et-cotisations';
import type { HauteursMedianes } from '../foret/hauteur';
import { depuisM3, versM3, type Volume } from '../foret/grandeurs';
import { groupeDeLEssence } from '../foret/lois-du-fichier';
import { distancesDepuis } from '../geographie/reseau';
import { lireListe, lireNombre, lireTable, lireValeur, valeurDeLaTable, type Parametres } from '../parametres';
import { creerCalendrierDesVentes } from '../marche/calendrier-des-ventes';
import type { NomDeChaine } from '../recolte/operations';
import { creerRecolte, type RegleDeRecolte } from '../recolte/valeurs';
import { familleDeSciage, type FamilleDeSciage } from '../marche/prix-des-produits';
import { creerAttenteEnForet, type AttenteEnForet } from '../supply/attente-en-foret';
import { degradationDesEssences } from '../supply/degradation';
import type { ClasseQualite } from '../supply/stocks';
import { diametreMoyen } from '../foret/coupe-finale';
import { bornesDeSciage, finBoutDesBilles, facteurDeQualite, partsSciables, partsTropGrosses, type PartsSciables } from './bois-du-bassin';
import { chargeParCamionM3, coutDuVoyage, journeeDeCamionDepuis, voyagesParJour, type ParametresCoutVoyage, type ParametresJourneeDeCamion } from '../supply/transport';
import { lesPlacesDeDepot, lesProprietaires, lesUnites, type Proprietaire, type UniteDuMonde } from './unites-du-monde';
import { creerReglesDeSechage, type Sechage } from './sechage-des-scieries';
import { MILIEU_DE_LA_PLAGE } from './valeur-des-forets';
import type { DepartDuScenario } from './depart-du-scenario';
import { TAILLES_DE_LIGNE, lireValeursDeLaPartie, type CorrespondanceDEssence, type QualiteSciable, type TailleDeLigne, type ValeursDeLaPartie } from './valeurs';

export interface Scierie {
  id: string;
  rang: number;
  ligne: TailleDeLigne;
  // Ne scie que des résineux, quelle que soit sa ligne (D-0216 P2).
  resineuse?: true;
  capaciteJour: Volume; // un jour de sciage à plein régime
  capaciteParc: Volume;
  consommationJour: Volume; // moyenne sur l'année, tous jours comptés
  coutTransformationM3: Centimes; // par m³ scié à pleine cadence, salaires compris
  // Ce que chaque m³ scié coûte en plus : le coût de transformation sans les salaires permanents.
  coutVariableM3: Centimes;
  salairesMensuels: Centimes; // des permanents, payés même sans bois à scier (D-0319 P2)
  sciagesParAnM3: number; // à pleine cadence
  entretienMensuel: Centimes; // de la ligne
  cellulesDeSechoir: number; // D-0352 P1
  entretienMensuelDesSechoirs: Centimes;
  distancesM: number[]; // par unité du premier jour (UniteDuMonde.acces), en mètres par la route
}

export interface EquipeDEtf {
  id: number;
  etf: string;
  chaine: NomDeChaine;
}

export interface BoisScie {
  prixSurPied: string;
  partSciee: number; // sciages étiquetés par m³ rond (D-0243 P2)
  partTransformee: number; // sciages sortis de la ligne par m³ rond, avant tri
  prixSciagesM3: Record<QualiteSciable, Centimes>; // verts
  seVendSec: Record<QualiteSciable, boolean>;
  sechage: Sechage;
  connexesM3: Centimes; // valeur des connexes par m³ rond scié
  familles: Record<QualiteSciable, FamilleDeSciage>;
}

export interface EssenceDuMonde {
  correspondance: CorrespondanceDEssence;
  groupe: 'feuillus' | 'resineux';
  densiteKgM3: number;
  chargeCamionM3: number;
  // Prix du bois d'industrie bord de route, en centimes par m³.
  prixIndustrieM3: Centimes;
  // De son bois d'œuvre : le bois que l'IGN classe en industrie n'en fait plus partie (D-0373 P1).
  qualites: Record<ClasseQualite, number>;
  partEnIndustrie: number;
  // Prix sur pied de son bois à scier, rapporté à la qualité Q2 (D-0307 P3).
  facteurDeQualite: number;
  // Absent pour une essence qui n'est pas sciée.
  scie?: BoisScie;
}

export interface Monde {
  region: string;
  hauteurs: HauteursMedianes;
  valeurs: ValeursDeLaPartie;
  attente: AttenteEnForet;
  recolte: RegleDeRecolte;
  ventes: ReturnType<typeof creerCalendrierDesVentes>;
  plantation: ReturnType<typeof creerPlantation>;
  surfaceHa: number;
  recolteDeReferenceM3: number; // par an, à l'échelle du bassin
  proprietaires: Proprietaire[];
  unites: UniteDuMonde[];
  // Rangs des forêts réunies à une autre : elles n'existent plus.
  videes: number[];
  // Ce que tient chaque place de dépôt au bord d'une route empierrée (D-0332 P2, D-0333 P2).
  capacitesDesPlaces: Volume[];
  distanceDebardageMaxM: number;
  // Ce que tient un mètre carré empierré, en m³ (D-0334 P6).
  stockParM2DeDepot: number;
  // Où un joueur peut acheter un terrain pour son dépôt, en mètres (D-0330 P2, D-0333 P1).
  sitesDeDepot: { x: number; y: number; terrain: 'agricole' | 'zone_activite' }[];
  // Par la route, d'un de ces emplacements à chaque unité du premier jour (UniteDuMonde.acces) et à chaque scierie.
  distancesDuSite(site: number): DistancesDuSite;
  // Rangs des unités de chaque massif.
  massifs: Map<number, number[]>;
  // Équipés contre le feu dès la création du bassin (D-0334 P5).
  massifsEquipesDfci: Set<number>;
  // Telles qu'au premier jour. La ligne en service se lit avec `scierieActuelle` (exploitants.ts).
  scieries: Scierie[];
  // La même scierie avec une autre ligne ; toujours le même objet pour la même ligne.
  avecLaLigne(scierie: Scierie, ligne: TailleDeLigne): Scierie;
  // Par la route, en mètres, de la première à la seconde (par rang).
  distancesEntreScieriesM: number[][];
  bornesDeSciage: ReturnType<typeof bornesDeSciage>;
  finBoutDesBilles: ReturnType<typeof finBoutDesBilles>;
  industriels: string[];
  // D-0145 : ils achètent pour exporter.
  negociants: string[];
  etfs: string[];
  equipes: EquipeDEtf[];
  transporteur: string;
  joueur: string;
  // Ce que scierait le bassin s'il sciait autant que sa région, en m³ de sciages par an (D-0318).
  productionDeSciagesRapporteeM3: number;
  camionsParJour: number;
  journeeDeCamion: ParametresJourneeDeCamion;
  coutVoyage: ParametresCoutVoyage;
  essences: Record<string, EssenceDuMonde>;
  // Nom de chaque classe de diamètre (10 à 70), et diamètre qu'elle représente, en cm.
  classesDeDiametre: string[];
  diametresCm: number[];
  // Part de chaque essence dans la surface des forêts du premier jour.
  partsDesEssences: Record<string, number>;
  // Par essence, part de chaque classe de diamètre qui se vend comme bois d'œuvre dans le bassin.
  partsSciables: PartsSciables;
  // Par ligne puis par essence, part de chaque classe trop grosse pour elle (D-0005).
  partsTropGrosses: Record<TailleDeLigne, PartsSciables>;
  // Par essence, le bois à scier des forêts du premier jour, rangé selon le diamètre moyen de leurs arbres.
  volumesParDiametre: Record<string, number[]>;
  // CVO des scieries et des ETF, en dix-millièmes de leur chiffre d'affaires.
  tauxCvo: { scierie: number; etf: number };
  chargesMensuelles: Record<string, Centimes>;
  tresoreriesDeDepart: Record<string, Centimes>;
  // Seulement dans un scénario (U-0088).
  scenario?: DepartDuScenario;
  // Place de chaque acteur dans la liste des soldes de l'économie.
  rangsDesComptes: Map<string, number>;
}

export interface DistancesDuSite {
  unitesM: number[];
  scieriesM: number[];
}

// Une partie n'a qu'un joueur : le noyau ne connaît pas son compte.
export const JOUEUR = 'joueur';

// Le bassin préparé hors du jeu, avec ce que l'IGN mesure par essence et par type.
export interface BassinDeLaPartie {
  paquet: PaquetDeBassin;
  region: string;
  qualites: QualiteParEssence;
  hauteurs: HauteursMedianes;
}

export type QualiteParEssence = Record<string, Record<ClasseQualite, number>>;

const M2_PAR_HA = 10_000; // constante : unité de surface
const MOIS_PAR_AN = 12; // constante : calendrier
const JOURS_PAR_AN = 365; // constante : année de jeu, D-0183
const JOURS_OUVRES = 5; // constante : du lundi au vendredi
const JOURS_PAR_SEMAINE = 7; // constante : calendrier
const KG_PAR_TONNE = 1000; // constante : unité de masse
const LIGNE_DE_LA_TAILLE: Record<TailleDeScierie, TailleDeLigne> = { grande: 'grande_canter', moyenne: 'moyenne', petite: 'petite_ruban' };

export function creerMonde({ paquet: bassin, region, qualites, hauteurs }: BassinDeLaPartie, p: Parametres): Monde {
  const valeurs = lireValeursDeLaPartie(p);
  const recolte = creerRecolte(p);
  const classesDeDiametre = lesClasses(p);
  const proprietaires = lesProprietaires(bassin);
  const places = lesPlacesDeDepot(bassin, p);
  const unites = lesUnites(bassin, places.rangs, proprietaires, recolte, p);
  const surfaceHa = unites.reduce((s, u) => s + u.surfaceM2, 0) / M2_PAR_HA;
  // Un petit bassin a une filière à sa taille.
  const echelle = surfaceHa / lireNombre(p, 'surface_forestiere_bassin_ha');
  const recolteAnnuelleM3 = valeurDeLaTable(lireTable(p, 'recolte_reference_bassin_m3'), region, 'recolte_reference_bassin_m3') * echelle;

  const essences = lesEssences(valeurs, recolte, qualites, p);
  const productionRegionale = valeurDeLaTable(lireTable(p, 'production_sciages_region_m3'), region, 'production_sciages_region_m3');
  const foretsDeLaRegionHa = valeurDeLaTable(lireTable(p, 'surface_forestiere_region_ha'), region, 'surface_forestiere_region_ha');
  const nombrePrevu = Math.max(1, Math.round(valeurDeLaTable(lireTable(p, 'scieries_bots_par_bassin'), region, 'scieries_bots_par_bassin') * echelle));
  const capaciteMaxM3 = capaciteDeSciageMaxDuBassin(productionRegionale, foretsDeLaRegionHa, surfaceHa, lireNombre(p, 'marge_capacite_sciage'));
  const partsDesEssences = lesPartsDesEssences(bassin, unites);
  const chiffresDeLaLigne = creerChiffresDesLignes(essences, valeurs, p);
  const scieries = lesScieries(bassin, nombrePrevu, capaciteMaxM3, chiffresDeLaLigne, essences, partsDesEssences, p);
  const etfs = nomsNumerotes('etf', Math.max(1, Math.round(valeurDeLaTable(lireTable(p, 'etf_bots_par_bassin'), region, 'etf_bots_par_bassin') * echelle)));
  const equipes = lesEquipes(etfs, recolteAnnuelleM3, valeurs.margeEquipes, creerCable(p).equipesAuCable(region), p);
  const industriels = nomsNumerotes('industrie', Object.values(lireTable(p, 'autres_acheteurs_par_bassin')).reduce((s, n) => s + n, 0));
  const journeeDeCamion = journeeDeCamionDepuis(p);
  const camionsParJour = laFlotte(scieries, essences, journeeDeCamion, p);
  const cvo = lireTable(p, 'taux_cvo');
  const diametresCm = classesDeDiametre.map((nom, rang) => diametreDeLaClasseCm(Number(nom), rang === classesDeDiametre.length - 1, lireNombre(p, 'diametre_classe_ouverte_cm')));

  const monde: Monde = {
    region,
    hauteurs,
    valeurs,
    attente: creerAttenteEnForet(degradationDesEssences(p)),
    recolte,
    ventes: creerCalendrierDesVentes(p),
    plantation: creerPlantation(p),
    surfaceHa,
    recolteDeReferenceM3: recolteAnnuelleM3,
    proprietaires,
    unites,
    videes: [],
    ...lesMassifsEquipes(bassin, unites, region, p),
    capacitesDesPlaces: places.capacites,
    distanceDebardageMaxM: lireNombre(p, 'distance_debardage_max'),
    stockParM2DeDepot: lireNombre(p, 'stock_par_m2_place_depot'),
    ...lesSitesDeDepot(bassin, scieries.length),
    scieries,
    avecLaLigne: changerDeLigne(scieries, chiffresDeLaLigne),
    distancesEntreScieriesM: lesDistancesEntreScieries(bassin, scieries.length),
    bornesDeSciage: bornesDeSciage(p),
    finBoutDesBilles: finBoutDesBilles(p),
    industriels,
    negociants: nomsNumerotes('negociant', lireNombre(p, 'nb_bots_negociants')),
    etfs,
    equipes,
    transporteur: 'transporteur-1',
    productionDeSciagesRapporteeM3: capaciteDeSciageMaxDuBassin(productionRegionale, foretsDeLaRegionHa, surfaceHa, 1),
    joueur: JOUEUR,
    camionsParJour,
    journeeDeCamion,
    coutVoyage: {
      partFixeCentimes: depuisEuros(lireNombre(p, 'cout_fixe_voyage')),
      partParKmCentimes: depuisEuros(lireNombre(p, 'cout_km')),
      palierKm: lireNombre(p, 'palier_km'),
      partParKmAuDelaCentimes: depuisEuros(lireNombre(p, 'cout_km_au_dela')),
    },
    essences,
    classesDeDiametre,
    diametresCm,
    partsDesEssences,
    partsSciables: partsDuBoisDOeuvre(partsSciables(Object.keys(essences), scieries.map((s) => s.ligne), diametresCm, p), essences),
    partsTropGrosses: partsTropGrosses(Object.keys(essences), [...TAILLES_DE_LIGNE], diametresCm, p),
    tauxCvo: { scierie: tauxEnDixMilliemes(cvo.exploitation_sciage_connexes), etf: tauxEnDixMilliemes(cvo.etf) },
    chargesMensuelles: {},
    tresoreriesDeDepart: {},
    volumesParDiametre: {},
    rangsDesComptes: new Map(),
  };
  monde.volumesParDiametre = lesVolumesParDiametre(bassin, monde);
  monde.chargesMensuelles = lesCharges(monde, p);
  monde.tresoreriesDeDepart = lesTresoreries(monde, p);
  monde.rangsDesComptes = new Map(Object.keys(monde.tresoreriesDeDepart).map((acteur, rang) => [acteur, rang]));
  return monde;
}

// Les distances d'un emplacement ne se calculent qu'au premier besoin : il y en a des milliers.
function lesSitesDeDepot({ reseau, unites }: PaquetDeBassin, nombreDeScieries: number): Pick<Monde, 'sitesDeDepot' | 'distancesDuSite'> {
  const { usines = [], sitesDeDepot = [] } = reseau;
  const lieux = new Map(reseau.noeuds.map(({ id, x, y }) => [id, { x, y }]));
  const connues = new Map<number, DistancesDuSite>();

  function calculer(site: number): DistancesDuSite {
    const routes = reseau.troncons.filter((t) => t.type !== 'piste');
    const distances = distancesDepuis(sitesDeDepot[site].noeud, routes, routes.map((t) => t.longueurM));
    const vers = (noeud: string) => {
      const metres = distances.get(noeud);
      if (metres === undefined) throw new Error(`dépôt non relié à ${noeud}`);
      return metres;
    };
    return { unitesM: unites.map((u) => vers(u.placeDeDepot!)), scieriesM: Array.from({ length: nombreDeScieries }, (_, rang) => vers(usines[rang % usines.length])) };
  }

  return {
    sitesDeDepot: sitesDeDepot.map(({ noeud, terrain }) => ({ ...lieux.get(noeud)!, terrain })),
    distancesDuSite(site) {
      const deja = connues.get(site) ?? calculer(site);
      connues.set(site, deja);
      return deja;
    },
  };
}

function lesMassifs(unites: UniteDuMonde[]): Map<number, number[]> {
  const massifs = new Map<number, number[]>();
  for (const [rang, { massif }] of unites.entries()) {
    const rangs = massifs.get(massif);
    if (rangs === undefined) massifs.set(massif, [rang]);
    else rangs.push(rang);
  }
  return massifs;
}

function lesMassifsEquipes(bassin: PaquetDeBassin, unites: UniteDuMonde[], region: string, p: Parametres): Pick<Monde, 'massifs' | 'massifsEquipesDfci'> {
  const massifs = lesMassifs(unites);
  const { massifEquipeDFCIAuDepart } = creerAleas(parametresAleasDepuis(p));
  const table = lireValeur(p, 'massifs_equipes_dfci_depart') as Record<string, string[]>;
  // L'essence d'un massif est celle qui y couvre le plus de surface.
  const essenceDe = (rangs: number[]) => Object.entries(surfacesParEssence(bassin, unites, rangs)).reduce((a, b) => (b[1] > a[1] ? b : a), ['', 0])[0];
  return { massifs, massifsEquipesDfci: new Set([...massifs].filter(([, rangs]) => massifEquipeDFCIAuDepart(region, essenceDe(rangs), table)).map(([massif]) => massif)) };
}

function surfacesParEssence(bassin: PaquetDeBassin, unites: UniteDuMonde[], rangs: Iterable<number>): Record<string, number> {
  const surfaces: Record<string, number> = {};
  for (const rang of rangs) for (const { essence, dixMilliemes } of bassin.unites[rang].depart?.essences ?? []) surfaces[essence] = (surfaces[essence] ?? 0) + dixMilliemes * unites[rang].surfaceM2;
  return surfaces;
}

function lesPartsDesEssences(bassin: PaquetDeBassin, unites: UniteDuMonde[]): Record<string, number> {
  const surfaces = surfacesParEssence(bassin, unites, unites.keys());
  const total = Object.values(surfaces).reduce((s, x) => s + x, 0);
  return Object.fromEntries(Object.entries(surfaces).map(([essence, surface]) => [essence, surface / total]));
}

// Une coupe donne des grumes du diamètre moyen de ses arbres : toute la forêt compte dans cette classe.
function lesVolumesParDiametre(bassin: PaquetDeBassin, { unites, essences, diametresCm, partsSciables }: Monde): Record<string, number[]> {
  const volumes = Object.fromEntries(Object.keys(essences).map((essence) => [essence, diametresCm.map(() => 0)]));
  for (const [rang, { depart }] of bassin.unites.entries()) {
    if (depart === undefined || depart.volumeParClasse.every((v) => v === 0)) continue;
    const moyenCm = diametreMoyen(depart.volumeParClasse.map((volume, classe) => ({ volume, diametreCm: diametresCm[classe] })));
    const ecart = (classe: number) => Math.abs(diametresCm[classe] - moyenCm);
    const classeMoyenne = diametresCm.reduce((proche, _, classe) => (ecart(classe) < ecart(proche) ? classe : proche), 0);
    for (const { essence, dixMilliemes } of depart.essences) {
      const aScier = depart.volumeParClasse.reduce((s, v, classe) => s + v * partsSciables[essence][classe], 0);
      volumes[essence][classeMoyenne] += aScier * dixMilliemes * unites[rang].surfaceM2;
    }
  }
  return volumes;
}

export const distanceDeLaForetM = ({ unites }: Pick<Monde, 'unites'>, { distancesM }: Scierie, unite: number): number => distancesM[unites[unite].acces];

export function enKm(metres: number): number {
  return metres / 1000; // constante : mètres dans un kilomètre
}

export function coutDuTrajet(monde: Monde, distanceM: number): Centimes {
  const km = enKm(distanceM);
  return coutDuVoyage(0, 0, { distanceReseauKm: () => km, distanceVolDOiseauKm: () => km }, monde.coutVoyage);
}

function nomsNumerotes(nom: string, nombre: number): string[] {
  return Array.from({ length: nombre }, (_, i) => `${nom}-${i + 1}`);
}

// Le bois d'une scierie bot n'est pas connu d'avance : son rendement est la moyenne des essences sciées.
function rendementMoyen(essences: Record<string, EssenceDuMonde>, part: 'partSciee' | 'partTransformee'): number {
  const parts = Object.values(essences).flatMap((e) => (e.scie === undefined ? [] : [e.scie[part]]));
  return parts.reduce((s, x) => s + x, 0) / parts.length;
}

type ChiffresDUneLigne = Pick<Scierie, 'ligne' | 'capaciteJour' | 'capaciteParc' | 'consommationJour' | 'coutTransformationM3' | 'coutVariableM3' | 'salairesMensuels' | 'sciagesParAnM3' | 'entretienMensuel'>;

// Ce qu'une scierie tient de la taille de sa ligne.
function creerChiffresDesLignes(essences: Record<string, EssenceDuMonde>, valeurs: ValeursDeLaPartie, p: Parametres): (ligne: TailleDeLigne) => ChiffresDUneLigne {
  const catalogue = lireValeur(p, 'catalogue_lignes') as Record<TailleDeLigne, { debit_ligne_m3_jour: number }>;
  const joursParAn = lireNombre(p, 'jours_travailles_an');
  const joursDeParc = lireNombre(p, 'capacite_stock_entree_jours') + lireNombre(p, 'capacite_boxes_jours');
  const prix = lireTable(p, 'prix_achat_neuf');
  const entretien = valeurDeLaTable(lireTable(p, 'entretien_par_actif'), 'ligne_scierie', 'entretien_par_actif');
  const salaries = lireValeur(p, 'salaries_par_ligne') as Record<TailleDeLigne, number | null>;
  const salaire = depuisEuros(lireNombre(p, 'cout_salarial'));
  return (ligne) => {
    const debit = catalogue[ligne].debit_ligne_m3_jour;
    const boisScieParAn = debit * joursParAn;
    // cout_transformation_m3 comprend déjà les salaires : les permanents en sortent, pour être payés
    // chaque mois sans l'être deux fois. Les saisonniers y restent (R-39).
    const permanents = salariesDUneLigne(ligne, salaries, lireNombre(p, 'part_saisonniere_petite'))?.permanents ?? 0;
    const salairesMensuels = Math.round(permanents * salaire);
    const salairesParM3 = (salairesMensuels * MOIS_PAR_AN) / (boisScieParAn * rendementMoyen(essences, 'partTransformee'));
    return {
      ligne,
      // Les jours travaillés de l'année se répartissent sur tous les jours ouvrés.
      capaciteJour: depuisM3((boisScieParAn * JOURS_PAR_SEMAINE) / (JOURS_PAR_AN * JOURS_OUVRES)),
      capaciteParc: depuisM3(debit * joursDeParc),
      consommationJour: depuisM3(boisScieParAn / JOURS_PAR_AN),
      coutTransformationM3: valeurs.coutTransformationM3[ligne],
      coutVariableM3: Math.max(0, Math.round(valeurs.coutTransformationM3[ligne] - salairesParM3)),
      salairesMensuels,
      sciagesParAnM3: boisScieParAn * rendementMoyen(essences, 'partSciee'),
      entretienMensuel: Math.round((depuisEuros(valeurDeLaTable(prix, ligne, 'prix_achat_neuf')) * entretien) / MOIS_PAR_AN),
    };
  };
}

function changerDeLigne(scieries: Scierie[], chiffresDeLaLigne: (ligne: TailleDeLigne) => ChiffresDUneLigne): Monde['avecLaLigne'] {
  const connues = new Map<string, Scierie>();
  return ({ rang }, ligne) => {
    const depart = scieries[rang];
    if (depart.ligne === ligne) return depart;
    const cle = `${rang}:${ligne}`;
    const connue = connues.get(cle) ?? { ...depart, ...chiffresDeLaLigne(ligne) };
    connues.set(cle, connue);
    return connue;
  };
}

// D-0318 P1 : autant de scieries que dans la région, à la taille de ce qu'elle scie.
function lesScieries(bassin: PaquetDeBassin, nombrePrevu: number, capaciteMaxM3: number, chiffresDeLaLigne: (ligne: TailleDeLigne) => ChiffresDUneLigne, essences: Record<string, EssenceDuMonde>, partsDesEssences: Record<string, number>, p: Parametres): Scierie[] {
  const capaciteDe = (taille: TailleDeScierie) => chiffresDeLaLigne(LIGNE_DE_LA_TAILLE[taille]).sciagesParAnM3;
  const capacites = { grande: capaciteDe('grande'), moyenne: capaciteDe('moyenne'), petite: capaciteDe('petite') };
  // Un petit bassin d'essai garde toujours une scierie.
  const nombre = Math.max(1, nombreDeScieriesDuBassin(nombrePrevu, capaciteMaxM3, capacites.petite));
  const tailles = taillesDesScieries(nombre, capaciteMaxM3, capacites, lireNombre(p, 'grandes_lignes_max_par_bassin'));
  const sechoirs = creerReglesDeSechage(p);
  const { noeuds, troncons, usines } = bassin.reseau;
  if (usines === undefined || usines.length === 0) throw new Error('bassin sans emplacement d\'usine');
  const connus = new Set(noeuds.map((n) => n.id));
  const routes = troncons.filter((t) => t.type !== 'piste');
  const longueurs = routes.map((t) => t.longueurM);

  return tailles.map((taille, rang): Scierie => {
    const ligne = LIGNE_DE_LA_TAILLE[taille];
    const usine = usineDe(bassin, rang);
    if (!connus.has(usine)) throw new Error(`usine ${usine} absente du réseau`);
    const distances = distancesDepuis(usine, routes, longueurs);
    const cellulesDeSechoir = sechoirs.cellulesAuDepart(sciagesASecherParAn(capacites[taille], ligne, essences, partsDesEssences));
    return {
      id: `scierie-${rang + 1}`,
      rang,
      ...chiffresDeLaLigne(ligne),
      cellulesDeSechoir,
      entretienMensuelDesSechoirs: Math.round((cellulesDeSechoir * sechoirs.entretienAnnuel) / MOIS_PAR_AN),
      distancesM: bassin.unites.map((u) => {
        const metres = distances.get(u.placeDeDepot ?? '');
        if (metres === undefined) throw new Error(`unité ${u.id} : place de dépôt non reliée à ${usine}`);
        return metres;
      }),
    };
  });
}

// Une scierie bot scie le mélange des forêts du bassin ; la grande ligne, ses seuls résineux (D-0243 P1).
function sciagesASecherParAn(sciagesParAnM3: number, ligne: TailleDeLigne, essences: Record<string, EssenceDuMonde>, partsDesEssences: Record<string, number>): Record<'feuillus' | 'resineux', number> {
  const [parGroupe, qualites] = [{ feuillus: 0, resineux: 0 }, ['Q1', 'Q2', 'Q3'] as const];
  let total = 0;
  for (const [essence, part] of Object.entries(partsDesEssences)) {
    const { scie, groupe, qualites: moyennes } = essences[essence];
    if (scie === undefined || (ligne === 'grande_canter' && groupe === 'feuillus')) continue;
    for (const q of qualites) {
      const sciages = part * moyennes[q] * scie.partSciee;
      total += sciages;
      if (scie.seVendSec[q]) parGroupe[groupe] += sciages;
    }
  }
  if (total === 0) return parGroupe;
  return { feuillus: (sciagesParAnM3 * parGroupe.feuillus) / total, resineux: (sciagesParAnM3 * parGroupe.resineux) / total };
}

const usineDe = ({ reseau: { usines = [] } }: PaquetDeBassin, rang: number): string => usines[rang % usines.length];

// D-0341 P2 : des grumes passent du parc d'une scierie à celui d'une autre.
function lesDistancesEntreScieries(bassin: PaquetDeBassin, nombre: number): number[][] {
  const routes = bassin.reseau.troncons.filter((t) => t.type !== 'piste');
  const longueurs = routes.map((t) => t.longueurM);
  const rangs = Array.from({ length: nombre }, (_, rang) => rang);
  return rangs.map((de) => {
    const distances = distancesDepuis(usineDe(bassin, de), routes, longueurs);
    return rangs.map((vers) => {
      const metres = distances.get(usineDe(bassin, vers));
      if (metres === undefined) throw new Error(`usine ${usineDe(bassin, vers)} non reliée à ${usineDe(bassin, de)}`);
      return metres;
    });
  });
}

// D-0288 P8 : le nombre d'équipes mécanisées couvre la récolte de référence et sa marge.
// D-0300 P2 : le câble est à part, une équipe au plus.
function lesEquipes(etfs: string[], recolteM3: number, marge: number, auCable: number, p: Parametres): EquipeDEtf[] {
  const mecanisees = equipesDeDepart(etfs.length, capaciteAnnuelleM3('mecanisee', p), recolteM3, marge).reduce((s, n) => s + n, 0);
  return Array.from({ length: mecanisees + auCable }, (_, i) => ({ id: i + 1, etf: etfs[i % etfs.length], chaine: i < mecanisees ? 'mecanisee' : 'cable' }));
}

// D-0301 P5 : ce qui est trop escarpé ne se coupe pas ; D-0300 P3 : au câble, rien sans équipe.
export function sePeutCouper({ unites, equipes }: Monde, rang: number): boolean {
  const { exploitable, terrain } = unites[rang];
  return exploitable && (terrain !== 'cable' || equipes.some((e) => e.chaine === 'cable'));
}

// Ni trop petit ni trop gros pour les lignes du bassin, et assez beau pour être scié (D-0373 P1).
const partsDuBoisDOeuvre = (selonLeDiametre: PartsSciables, essences: Record<string, EssenceDuMonde>): PartsSciables =>
  Object.fromEntries(Object.entries(selonLeDiametre).map(([essence, parts]) => [essence, parts.map((part) => part * (1 - essences[essence].partEnIndustrie))]));

export function capaciteAnnuelleM3(chaine: NomDeChaine, p: Parametres): number {
  return valeurDeLaTable(lireTable(p, 'capacite_chantiers_mois'), chaine, 'capacite_chantiers_mois') * MOIS_PAR_AN;
}

// D-0373 P1 : la qualité relevée sur pied, sans le bois que l'IGN classe en industrie.
function duBoisDOeuvre({ Q1, Q2, Q3 }: Record<ClasseQualite, number>): Record<ClasseQualite, number> {
  const total = Q1 + Q2 + Q3;
  return { Q1: Q1 / total, Q2: Q2 / total, Q3: Q3 / total, rebut: 0 };
}

function lesEssences(valeurs: ValeursDeLaPartie, recolte: RegleDeRecolte, qualites: QualiteParEssence, p: Parametres): Record<string, EssenceDuMonde> {
  const densites = lireTable(p, 'densite_verte');
  const camion = {
    ptraKg: lireNombre(p, 'ptra') * KG_PAR_TONNE,
    masseTracteurKg: lireNombre(p, 'masse_tracteur') * KG_PAR_TONNE,
    masseRemorqueKg: lireNombre(p, 'masse_remorque') * KG_PAR_TONNE,
  };
  const essences: Record<string, EssenceDuMonde> = {};
  for (const [essence, surPied] of Object.entries(qualites)) {
    const parts = duBoisDOeuvre(surPied);
    const correspondance = valeurs.correspondance[essence];
    if (correspondance === undefined) throw new Error(`paramètre « correspondance_essences » : pas de valeur pour « ${essence} »`);
    const densite = valeurDeLaTable(densites, correspondance.densite_verte, 'densite_verte');
    essences[essence] = {
      correspondance,
      groupe: groupeDeLEssence(essence),
      densiteKgM3: densite,
      chargeCamionM3: chargeParCamionM3(camion, densite),
      prixIndustrieM3: Math.round(depuisEuros(recolte.prixBoisIndustrieParTonne() * densite) / KG_PAR_TONNE),
      qualites: parts,
      partEnIndustrie: surPied.rebut,
      facteurDeQualite: facteurDeQualite(essence, parts, recolte),
      scie: leSciage(essence, correspondance, groupeDeLEssence(essence), densite, p),
    };
  }
  return essences;
}

function leSciage(essence: string, c: CorrespondanceDEssence, groupe: 'feuillus' | 'resineux', densiteKgM3: number, p: Parametres): BoisScie | undefined {
  if (c.prix_sur_pied === null || c.sciages === null || c.rendement === null) return undefined;
  const prix = lireTable(p, 'prix_reference_sciages');
  const prixDe = (qualite: QualiteSciable) => depuisEuros(valeurDeLaTable(prix, c.sciages![qualite], 'prix_reference_sciages'));
  const partTransformee = lireNombre(p, 'rendement_parc') * valeurDeLaTable(lireTable(p, 'rendement_sciage'), c.rendement, 'rendement_sciage');
  // R-36 : aucune vente en extérieur n'est encore distinguée des autres.
  const famille = (choix: 1 | 2 | 3) => familleDeSciage({ essence, groupe: essence === 'peuplier' ? 'peuplier' : groupe, choix, enExterieur: false }); // constante : choix 1 à 3
  const familles = { Q1: famille(1), Q2: famille(2), Q3: famille(3) }; // constante : la qualité donne le rang du choix de sciage
  const regles = creerReglesDeSechage(p);
  return {
    prixSurPied: c.prix_sur_pied,
    partTransformee,
    partSciee: partTransformee * lireNombre(p, 'rendement_tri'),
    connexesM3: Math.round((1 - partTransformee) * (densiteKgM3 / KG_PAR_TONNE) * prixDesConnexesT(groupe, p)),
    prixSciagesM3: { Q1: prixDe('Q1'), Q2: prixDe('Q2'), Q3: prixDe('Q3') },
    familles,
    seVendSec: { Q1: regles.seDemandeSeche(familles.Q1), Q2: regles.seDemandeSeche(familles.Q2), Q3: regles.seDemandeSeche(familles.Q3) },
    sechage: regles.sechage(groupe),
  };
}

// D-0243 P5, D-0288 P7 : prix moyen d'une tonne de connexes. L'écorce est comptée avec les
// plaquettes et les sciures : son épaisseur manque pour plusieurs essences (R-22).
function prixDesConnexesT(groupe: 'feuillus' | 'resineux', p: Parametres): Centimes {
  const parts = lireTable(p, 'repartition_connexes');
  const prix = lireTable(p, 'prix_reference_connexes');
  const prixDe = (nom: string) => depuisEuros(valeurDeLaTable(prix, nom, 'prix_reference_connexes'));
  return parts.plaquettes * prixDe('plaquettes') + parts.sciures * prixDe(`sciures_${groupe}`);
}

// D-0242 P3 : la flotte couvre la consommation des scieries, plus une marge. Le profil de
// la semaine réduit les voyages de certains jours, la flotte le compense. D-0289 P1 : un
// camion fait plusieurs tours par jour quand la forêt est proche.
function laFlotte(scieries: Scierie[], essences: Record<string, EssenceDuMonde>, journee: ParametresJourneeDeCamion, p: Parametres): number {
  const charges = Object.values(essences).map((e) => e.chargeCamionM3);
  const chargeMoyenne = charges.reduce((s, c) => s + c, 0) / charges.length;
  const joursDeCamion = scieries.reduce((total, sc) => {
    const distanceMoyenneM = sc.distancesM.reduce((s, d) => s + d, 0) / sc.distancesM.length;
    return total + sc.consommationJour / (depuisM3(chargeMoyenne) * voyagesParJour(enKm(distanceMoyenneM), journee));
  }, 0);
  const joursPleins = profilHebdomadaire(p).reduce((s, part) => s + part, 0);
  return Math.ceil((joursDeCamion * JOURS_PAR_SEMAINE * (1 + lireNombre(p, 'marge_flotte'))) / joursPleins);
}

export function profilHebdomadaire(p: Parametres): number[] {
  const profil = lireTable(p, 'profil_hebdomadaire');
  return Array.from({ length: JOURS_PAR_SEMAINE }, (_, jour) => valeurDeLaTable(profil, String(jour), 'profil_hebdomadaire'));
}

function lesClasses(p: Parametres): string[] {
  const arbres = lireValeur(p, 'volume_moyen_arbre') as { feuillus: Record<string, number> };
  return Object.keys(arbres.feuillus).sort((a, b) => Number(a) - Number(b));
}

// Charges fixes d'un mois : ce que l'acteur paie même s'il n'a pas d'activité.
function lesCharges(monde: Monde, p: Parametres): Record<string, Centimes> {
  const charges: Record<string, Centimes> = { [monde.joueur]: 0 };
  for (const pr of monde.proprietaires) charges[pr.id] = chargesDUneForet(pr, monde, p);
  for (const sc of monde.scieries) charges[sc.id] = sc.entretienMensuel + sc.entretienMensuelDesSechoirs + sc.salairesMensuels;
  for (const id of monde.industriels) charges[id] = 0;
  for (const etf of monde.etfs) charges[etf] = 0;
  for (const equipe of monde.equipes) charges[equipe.etf] += chargesDUneEquipe(equipe.chaine, p);
  const camion = depuisEuros(valeurDeLaTable(lireTable(p, 'prix_achat_neuf'), 'camion', 'prix_achat_neuf'));
  const entretienDuCamion = valeurDeLaTable(lireTable(p, 'entretien_par_actif'), 'camion', 'entretien_par_actif');
  charges[monde.transporteur] = Math.round((appliquerTaux(camion, tauxEnDixMilliemes(entretienDuCamion)) * monde.camionsParJour) / MOIS_PAR_AN);
  return charges;
}

// D-0084, D-0334 P5 : dans un massif équipé contre le feu, chacun paie sa part des pistes et des points d'eau.
export function chargesDUneForet({ surfaceHa, archetype, unites: siennes }: Proprietaire, { unites, massifsEquipesDfci }: Pick<Monde, 'unites' | 'massifsEquipesDfci'>, p: Parametres): Centimes {
  const surfaceEquipeeHa = siennes.reduce((s, rang) => s + (massifsEquipesDfci.has(unites[rang].massif) ? unites[rang].surfaceM2 : 0), 0) / M2_PAR_HA;
  const garderie = archetype === 'publique' ? depuisEuros(lireTable(p, 'frais_garderie').par_ha) : 0;
  const cotisation = cotisationDFCI(surfaceEquipeeHa, true, depuisEuros(lireNombre(p, 'cotisation_dfci')));
  return Math.round((surfaceHa * (depuisEuros(lireNombre(p, 'impot_forfaitaire_ha')) + garderie) + cotisation) / MOIS_PAR_AN);
}

// D-0258 : salaires de l'équipe et entretien de ses machines.
function chargesDUneEquipe(chaine: NomDeChaine, p: Parametres): Centimes {
  const composition = (lireValeur(p, 'composition_equipe') as Record<string, Record<string, number>>)[chaine];
  const prix = lireTable(p, 'prix_achat_neuf');
  const entretien = lireTable(p, 'entretien_par_actif');
  let charges = composition.salaries * depuisEuros(lireNombre(p, 'cout_salarial'));
  for (const [membre, nombre] of Object.entries(composition)) {
    if (membre === 'salaries') continue;
    const taux = membre === 'equipement_bucheron' ? entretien.equipement_bucheron : entretien.machine_chantier;
    charges += (depuisEuros(valeurDeLaTable(prix, membre, 'prix_achat_neuf')) * nombre * taux) / MOIS_PAR_AN;
  }
  return Math.round(charges);
}

// D-0285 P5 : six mois de charges. Pour une scierie, elles comprennent la transformation.
function lesTresoreries(monde: Monde, p: Parametres): Record<string, Centimes> {
  const depart = creerDepartDuBassin(p);
  const tresoreries: Record<string, Centimes> = {};
  for (const [id, charges] of Object.entries(monde.chargesMensuelles)) tresoreries[id] = depart.tresorerieDeDepartDuBot(charges);
  for (const sc of monde.scieries) tresoreries[sc.id] = depart.tresorerieDeDepartDuBot(chargesMensuellesDeLaScierie(monde, sc));
  for (const id of monde.negociants) tresoreries[id] = tresorerieDUnNegociant(monde, p);
  tresoreries[monde.joueur] = depuisEuros(lireNombre(p, 'credit_initial'));
  return tresoreries;
}

// D-0340 P1 : au prix moyen d'un bois de deuxième qualité au bord de la route, dans le mélange des forêts du bassin.
function tresorerieDUnNegociant({ essences, partsDesEssences, recolte, unites }: Monde, p: Parametres): Centimes {
  const reglage = parametresDesDeparts(p);
  const prixSurPied = lireTable(p, 'prix_reference_sur_pied');
  const travaux = unites.reduce((s, { terrain, desserte }) => s + recolte.coutAbattageDebardageM3(terrain, MILIEU_DE_LA_PLAGE, desserte), 0) / unites.length;
  const sciees = Object.entries(partsDesEssences).filter(([e]) => essences[e].scie !== undefined);
  const moyenne = (valeur: (essence: string) => number) => sciees.reduce((s, [e, part]) => s + part * valeur(e), 0) / sciees.reduce((s, [, part]) => s + part, 0);
  const capaciteM3 = moyenne((e) => capaciteConteneurM3(essences[e].densiteKgM3, reglage));
  return tresorerieDeDepartDuNegociant(reglage.nbConteneursDepart, capaciteM3, depuisEuros(moyenne((e) => prixSurPied[essences[e].scie!.prixSurPied]) + travaux));
}

export function chargesMensuellesDeLaScierie(monde: Monde, scierie: Scierie): Centimes {
  const m3ParMois = (scierie.consommationJour / depuisM3(1)) * (JOURS_PAR_AN / MOIS_PAR_AN);
  return scierie.entretienMensuel + scierie.entretienMensuelDesSechoirs + scierie.salairesMensuels + Math.round(m3ParMois * rendementMoyen(monde.essences, 'partTransformee') * scierie.coutVariableM3);
}

export function periodeDHiver(p: Parametres): { moisDeDebut: number; dureeMin: number; dureeMax: number } {
  const [dureeMin, dureeMax] = lireListe(p, 'duree_hiver_jours');
  return { moisDeDebut: Math.min(...lireListe(p, 'mois_ralentissement')), dureeMin, dureeMax };
}

// Une semaine de sciage à plein régime, en m³ de sciages, au rendement moyen des essences.
export const sciagesParSemaineM3 = ({ essences }: Monde, { capaciteJour }: Scierie): number => versM3(capaciteJour) * JOURS_OUVRES * rendementMoyen(essences, 'partSciee');
