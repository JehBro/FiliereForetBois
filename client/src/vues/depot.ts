// Les dépôts de bois du joueur (V5, D-0105, D-0330, D-0332, D-0333) : textes et nombres, sans dessin.
// Tout est calculé par le serveur ; ici, on ne fait que multiplier un tarif par la surface choisie.

import type { SorteDeDepot } from '../../../noyau/src/partie-assemblee/depot-du-joueur';
import type { DepotVu, VueDuDepot } from '../../../noyau/src/partie-assemblee/vue-du-depot';
import type { Consigne } from '../../../noyau/src/supply/consignes';
import { dateEnClair, type DateDeJeu } from './bassin';
import { nomDeLaParcelle } from './evenements';
import type { Ligne } from './fiche-de-parcelle';
import { montantExact, prixUnitaire } from './montants';

export type Depot = VueDuDepot<DateDeJeu> & { demandeEnAttente: boolean; voyageEnAttente: boolean };
export type Voyages = Depot['voyages'];
export type MonDepot = DepotVu<DateDeJeu>;
type Terrain = MonDepot['terrain'];
type Lieu = { x: number; y: number };

export const SORTES: SorteDeDepot[] = ['sec', 'arrose'];
export const NOM_DE_LA_SORTE: Record<SorteDeDepot, string> = { sec: 'Sec', arrose: 'Arrosé' };
export const NOM_DU_TERRAIN: Record<Terrain, string> = { parcelle_du_joueur: 'Dans ma forêt', agricole: 'Terrain agricole', zone_activite: 'Terrain en zone d’activité' };

export const nomDuDepot = ({ id, unite }: Pick<MonDepot, 'id' | 'unite'>): string => (unite === null ? `Dépôt ${id}` : `Dépôt ${id}, en forêt`);

export const POURQUOI_UN_DEPOT = 'En période humide, les camions ne passent plus sur les pistes : le bois qui y attend reste bloqué. Un dépôt au bord d’une route empierrée se vide toute l’année.';
export const OU_LE_POSER = {
  foret: 'Le terrain est à vous : seul l’empierrement se paie, mais la surface ne produit plus de bois. Vos chantiers voisins y posent leur bois sans camion. Personne ne le garde.',
  hors_foret: 'Le terrain s’achète et garde sa valeur. Vos camions y portent le bois, une grue le pose et le reprend. Il est gardé : personne n’y vole.',
};
export const EN_RESERVE = 'Un dépôt ne s’agrandit que sur un terrain déjà à vous. Achetez plus grand pour garder une réserve.';

export const phraseDeLaSorte = (sorte: SorteDeDepot, { conservationArroseAns }: Pick<Depot, 'conservationArroseAns'>): string =>
  (sorte === 'sec' ? 'Moins cher, mais le bois s’y abîme comme au bord de la route.' : `Le bois, tenu mouillé, n’y vieillit pas pendant ${conservationArroseAns} ans.`);

const entier = (nombre: number) => nombre.toLocaleString('fr-FR', { maximumFractionDigits: 0 });
export const m3 = (volume: number) => `${entier(volume)} m³`;
const m2 = (surface: number) => `${entier(surface)} m²`;

// Un nombre entier de m², ou null.
export function lireLaSurface(texte: string, max: number): number | null {
  const propre = texte.replace(/[\s\u202f\u00a0]|m²/g, '');
  const surface = /^\d+$/.test(propre) ? Number(propre) : 0;
  return surface >= 1 && surface <= max ? surface : null;
}

export interface ProjetChiffre {
  sorte: SorteDeDepot;
  // null : à choisir encore.
  terrain: Terrain | null;
  surfaceM2: number | null;
  terrainM2: number | null;
}

export function coutDuProjet({ sorte, terrain, surfaceM2, terrainM2 }: ProjetChiffre, { prix, aideCentimesM2 }: Pick<Depot, 'prix' | 'aideCentimesM2'>): { terrain: number; empierrement: number; arrosage: number; aide: number } | null {
  if (terrain === null || surfaceM2 === null || (terrain !== 'parcelle_du_joueur' && terrainM2 === null)) return null;
  return { terrain: Math.round(prix.terrainM2[terrain] * (terrainM2 ?? 0)), empierrement: prix.empierrementCentimesM2 * surfaceM2, arrosage: prix[sorte].arrosageCentimesM2 * surfaceM2, aide: sorte === 'arrose' ? aideCentimesM2 * surfaceM2 : 0 };
}

const tarif = (centimes: number, unite: string) => (centimes === 0 ? 'Rien' : `${prixUnitaire(centimes)} ${unite}`);

export function lignesDuProjet(projet: ProjetChiffre, depot: Pick<Depot, 'prix' | 'aideCentimesM2'>): Ligne[] {
  const { sorte, terrain, surfaceM2 } = projet;
  const { prix } = depot;
  const cout = coutDuProjet(projet, depot);
  const bois = prix[sorte][terrain === 'parcelle_du_joueur' ? 'enForet' : 'horsForet'];
  return [
    ['Place pour le bois', surfaceM2 === null ? `${entier(prix.m3ParM2)} m³ par m²` : m3(surfaceM2 * prix.m3ParM2)],
    ...(cout === null || terrain === 'parcelle_du_joueur' ? [] : [[NOM_DU_TERRAIN[terrain!], montantExact(cout.terrain)] as Ligne]),
    ['Empierrement', cout === null ? `${prixUnitaire(prix.empierrementCentimesM2)} par m²` : montantExact(cout.empierrement)],
    ...(sorte === 'sec' ? [] : [['Arrosage', cout === null ? `${prixUnitaire(prix.arrose.arrosageCentimesM2)} par m²` : montantExact(cout.arrosage)] as Ligne]),
    ...(cout === null ? [] : [['Total', montantExact(cout.terrain + cout.empierrement + cout.arrosage)] as Ligne]),
    ...(sorte === 'sec' || depot.aideCentimesM2 === 0 ? [] : [['Rendu par l’État après la tempête', cout === null ? `${prixUnitaire(depot.aideCentimesM2)} par m²` : `environ ${montantExact(cout.aide)}`] as Ligne]),
    ['Poser le bois', tarif(bois.entree, 'par m³')],
    ['Garder le bois', tarif(bois.garde, 'par m³ et par an')],
    ['Reprendre le bois', tarif(bois.sortie, 'par m³')],
  ];
}

export const phraseDeLAutorisation = ({ auDelaDeM3, mois }: Depot['autorisation'], placeM3: number | null): string =>
  (placeM3 !== null && placeM3 > auDelaDeM3 ? `Cette taille demande une autorisation : le dépôt ouvrira dans ${mois} mois.` : `Jusqu’à ${m3(auDelaDeM3)}, le dépôt ouvre tout de suite. Au-delà, il faut une autorisation, et ${mois} mois d’attente.`);

export const phraseDuPretDeDepot = ({ empruntableCentimes }: Pick<Depot, 'empruntableCentimes'>): string =>
  `Vos biens garantissent déjà ${montantExact(empruntableCentimes)} de prêt, et le dépôt en garantit une part de plus. La banque peut le saisir si vous ne payez pas. Laissez vide pour payer sans prêt.`;

export function lignesDeMonDepot({ sorte, terrain, unite, capaciteM3, volumeM3, aOuvrir, valeurCentimes, reventeCentimes, reserveM2, kmDeMaScierie }: MonDepot): Ligne[] {
  return [
    ['Terrain', unite === null ? NOM_DU_TERRAIN[terrain] : `${nomDeLaParcelle(unite)}, à vous`],
    ['Type', NOM_DE_LA_SORTE[sorte]],
    ['Bois stocké', `${m3(volumeM3)} sur ${m3(capaciteM3)}`],
    ...aOuvrir.map(({ capaciteM3: place, le }): Ligne => ['En attente d’autorisation', `${m3(place)}, le ${dateEnClair(le)}`]),
    ['Encore de quoi agrandir', reserveM2 === 0 ? 'Non' : m2(reserveM2)],
    ['Valeur', montantExact(valeurCentimes)],
    ...(reventeCentimes === null ? [] : [['Prix de revente', montantExact(reventeCentimes)] as Ligne]),
    ...(kmDeMaScierie === null ? [] : [['Distance de ma scierie', `${entier(kmDeMaScierie)} km`] as Ligne]),
  ];
}

export const phraseDesCamions = ({ enlevements, aUneScierie }: Pick<Depot, 'enlevements' | 'aUneScierie'>): string => {
  if (enlevements.destination === 'depot') return `Les camions portent votre bois coupé au dépôt hors forêt le plus proche, tant qu’il a de la place.${aUneScierie ? ' Votre scierie se sert dans vos dépôts dès que son parc a de la place.' : ''}`;
  return aUneScierie ? 'Les camions portent votre bois coupé droit à votre scierie. Elle finit aussi le bois de vos dépôts.' : 'Votre bois coupé attend au bord de la route : aucun camion ne le porte dans un dépôt.';
};

export const reglageDesCamions = (priorite: string, destination: 'scierie' | 'depot'): { type: 'regler_consigne'; consigne: Consigne } =>
  ({ type: 'regler_consigne', consigne: { code: 'C4', active: true, parametres: { priorite, destination } } });

// Le bois sur les pistes, ou null s'il n'y en a pas (D-0332 P2).
export function phraseDuBoisSurPiste({ surPiste: { volumeM3, unites, pistesFermees } }: Pick<Depot, 'surPiste'>): string | null {
  if (volumeM3 === 0) return null;
  const ou = unites.length > 3 ? `${unites.length} parcelles` : unites.map(nomDeLaParcelle).join(', ');
  return pistesFermees
    ? `${m3(volumeM3)} de votre bois sont bloqués sur des pistes (${ou}). Aucun camion ne peut les prendre avant la fin de la période humide.`
    : `${m3(volumeM3)} de votre bois attendent sur des pistes (${ou}). En période humide, ils y seraient bloqués.`;
}

export const POURQUOI_RENFORCER = 'Quand la route empierrée est trop loin d’une parcelle, ou que la place au bord de la route est pleine, le bois coupé attend sur une piste. Changer la piste en route règle la distance : les camions y passent toute l’année. Quand c’est la place qui est pleine, il vous faut un dépôt.';
export const DESSERTE_BONNE = 'Aucune de vos parcelles n’a besoin d’une route plus proche.';
export const ligneDeLaDesserte = ({ unite, metres, prixCentimes, entretienParAnCentimes }: Depot['dessertes'][number]): string[] =>
  [nomDeLaParcelle(unite), `${entier(metres)} m`, montantExact(prixCentimes), montantExact(entretienParAnCentimes)];

export const DEPOT_VIDE = 'Vos dépôts sont vides.';
export const AUCUN_DEPOT = 'Vous n’avez pas de dépôt.';
export const COMMENT_SE_VEND_LE_DEPOT = 'Vendu au prix du jour. La reprise du bois est à votre charge, le camion à celle de l’acheteur. Une scierie qui a déjà trop de bois n’en prend pas. Hors du bassin, tout part tout de suite, et le prix affiché est déjà diminué du transport.';
export const OU_POSER_LE_DEPOT = 'Déplacez la souris : le dépôt se pose au bord d’une route, en zone agricole ou d’activité. Cliquez pour choisir.';

// L'emplacement possible le plus proche d'un point de la carte.
export function emplacementLePlusProche(emplacements: Lieu[], { x, y }: Lieu): number | null {
  let proche: number | null = null;
  let distance = Infinity;
  emplacements.forEach((lieu, rang) => {
    const d = (lieu.x - x) ** 2 + (lieu.y - y) ** 2;
    if (d < distance) [proche, distance] = [rang, d];
  });
  return proche;
}

// ---------------------------------------------------------------- réserver des camions (D-0326 P6)

export const POURQUOI_RESERVER = 'Les camions du transporteur prennent le bois le plus ancien d’abord, tous clients confondus. Réservés, ils passent chez vous ce jour-là avant tous les autres, au même prix.';
export const ANNULER_A_TEMPS = 'Annuler est gratuit jusqu’à la veille. Un camion qui repart vide se paie au prix du voyage : cela arrive quand le bois n’est plus là, quand la piste est fermée, ou quand il n’y a pas de place à l’arrivée.';
export const AUCUN_BOIS_A_TRANSPORTER = 'Aucun bois coupé à vous n’attend de camion.';

const camions = (nombre: number) => (nombre === 1 ? '1 camion' : `${entier(nombre)} camions`);

export const nomDuTransport = ({ unite, volumeM3, voyages, surPiste }: Voyages['parcelles'][number]): string => `${nomDeLaParcelle(unite)} : ${m3(volumeM3)}${surPiste ? ', sur piste' : ''}, ${camions(voyages)}`;
export const nomDuJour = ({ jour, places }: Voyages['jours'][number]): string => `${dateEnClair(jour)} (${camions(places)} au plus)`;

export const prixDeLaReservation = (tarifCentimes: number | null, voyages: number | null): string => {
  if (tarifCentimes === null) return 'Ce bois n’a nulle part où aller : il vous faut une scierie, ou un dépôt hors forêt qui reçoit votre bois.';
  return voyages === null ? `${montantExact(tarifCentimes)} par camion.` : `${montantExact(tarifCentimes * voyages)}, à payer le jour du voyage.`;
};

// null tant que le transporteur n'a rien à reprocher au joueur (D-0222).
export const phraseDesAnnulations = ({ annulations, memoireSemaines }: Pick<Voyages, 'annulations' | 'memoireSemaines'>): string | null =>
  (annulations === 0 ? null : `Le transporteur se souvient ${memoireSemaines} semaines de vos réservations sans suite (${annulations}) : il vous réserve moins de camions.`);

export const ligneDeLaReservation = ({ unite, jour, voyages, coutCentimes }: Voyages['reservations'][number]): string[] => [dateEnClair(jour), nomDeLaParcelle(unite), camions(voyages), montantExact(coutCentimes)];
