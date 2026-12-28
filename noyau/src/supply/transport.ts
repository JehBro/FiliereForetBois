// Transport du bois rond.
//
// D-0014 : flotte limitée, profil dans la semaine. D-0102 : coût d'un voyage =
// part fixe + part au km. D-0192 : distance par le plus court chemin du réseau ;
// débardage jusqu'à la place de dépôt la plus proche. D-0155, R05-09 : charge
// d'un camion selon son poids total autorisé. D-0037 C4 : priorité des enlèvements.

import { appliquerTaux, tauxEnDixMilliemes, type Centimes } from '../argent/argent';
import { lireNombre, type Parametres } from '../parametres';

export interface ParametresCamion {
  ptraKg: number;
  masseTracteurKg: number;
  masseRemorqueKg: number;
}

export interface ParametresCoutVoyage {
  partFixeCentimes: number;
  partParKmCentimes: number;
  // D-0242 P2 bis : au-delà du palier, le km coûte partParKmAuDelaCentimes. Sans palier, un seul tarif.
  palierKm?: number;
  partParKmAuDelaCentimes?: number;
}

export interface ParametresFlotte {
  camionsParJour: number;
  // Coefficient de chaque jour de la semaine, indice = jour de semaine du socle.
  profilHebdomadaire: number[];
}

// Ce que le transport lit dans la géographie. La distance à vol d'oiseau existe
// pour d'autres usages : le transport ne s'en sert pas (D-0192).
export interface VueGeographie {
  distanceReseauKm(origine: number, destination: number): number;
  distanceVolDOiseauKm(origine: number, destination: number): number;
}

export interface PlaceDeDepot {
  id: number;
  distanceDebardageM: number;
}

// D-0245 : « commandes du carnet » remplace les commandes primées.
export type PrioriteEnlevement = 'plus_anciens' | 'plus_proches' | 'commandes_du_carnet';

export interface LotAEnlever {
  id: number;
  jourAbattage: number;
  distanceKm: number;
  // D-0245 : le lot sert une commande ferme du carnet de la scierie (R06-18).
  sertUneCommandeFerme?: boolean;
}

// R05-09 : m³ par camion = (PTRA − tracteur − remorque) / masse volumique verte.
export function chargeParCamionM3(camion: ParametresCamion, masseVolumiqueVerteKgParM3: number): number {
  if (!(masseVolumiqueVerteKgParM3 > 0)) throw new RangeError(`masse volumique refusée : ${masseVolumiqueVerteKgParM3}`);
  const chargeUtileKg = camion.ptraKg - camion.masseTracteurKg - camion.masseRemorqueKg;
  if (!(chargeUtileKg > 0)) throw new RangeError(`charge utile nulle ou négative : ${chargeUtileKg} kg`);
  return chargeUtileKg / masseVolumiqueVerteKgParM3;
}

export function coutDuVoyage(
  origine: number,
  destination: number,
  geographie: VueGeographie,
  parametres: ParametresCoutVoyage,
): number {
  const distanceKm = geographie.distanceReseauKm(origine, destination);
  if (!(distanceKm >= 0)) throw new RangeError(`distance par le réseau refusée : ${distanceKm}`);
  const { palierKm, partParKmAuDelaCentimes } = parametres;
  if (palierKm === undefined || partParKmAuDelaCentimes === undefined || distanceKm <= palierKm) {
    return parametres.partFixeCentimes + Math.round(parametres.partParKmCentimes * distanceKm);
  }
  const partDuKm = parametres.partParKmCentimes * palierKm + partParKmAuDelaCentimes * (distanceKm - palierKm);
  return parametres.partFixeCentimes + Math.round(partDuKm);
}

// D-0259 : avec son propre camion, le joueur ne paie que la part variable du tarif
// (carburant, conducteur, route, péages). L'achat, l'amortissement et l'entretien du
// camion sont comptés à part.
export function coutDuVoyageCamionPropre(
  origine: number,
  destination: number,
  geographie: VueGeographie,
  parametres: ParametresCoutVoyage,
  partVariable: number,
): Centimes {
  return appliquerTaux(coutDuVoyage(origine, destination, geographie, parametres), tauxEnDixMilliemes(partVariable));
}

// D-0341 P2, D-0346 : du parc d'une de ses scieries à celui d'une autre, pour du bois qui y est déjà.
export interface ScierieDUnTransfert {
  proprietaire: number;
  saisie: boolean;
}

export function transfertAdmis(de: ScierieDUnTransfert, vers: ScierieDUnTransfert, joueur: number, volumeAuParcDeDepartM3: number, volumeDemandeM3: number): boolean {
  const sienneEtLibre = ({ proprietaire, saisie }: ScierieDUnTransfert) => proprietaire === joueur && !saisie;
  return sienneEtLibre(de) && sienneEtLibre(vers) && volumeDemandeM3 <= volumeAuParcDeDepartM3;
}

// Un transfert est un voyage comme un autre.
export const coutDuTransfert = coutDuVoyage;

export const volumeArriveDuTransfert = (volumePartiM3: number, degradationM3: number): number => volumePartiM3 - degradationM3;

const JOURS_PAR_SEMAINE = 7; // constante : calendrier

// D-0326 P6 : le dernier jour permis est compris.
export const peutReserverUnVoyage = (joursAvantLeVoyage: number, maxSemaines: number): boolean => joursAvantLeVoyage <= maxSemaines * JOURS_PAR_SEMAINE;

// D-0330 P1 : une piste ou un chemin ne porte pas un camion quand le sol est humide.
export type AccesDuCamion = 'route_empierree' | 'piste' | 'aucune' | 'depot';

export const enlevementParGrumierPossible = (acces: AccesDuCamion, enPeriodeHumide: boolean): boolean =>
  !enPeriodeHumide || acces === 'route_empierree' || acces === 'depot';

export interface ParametresJourneeDeCamion {
  dureeConduiteH: number; // duree_conduite_jour_h
  vitesseMoyenneKmh: number; // vitesse_moyenne_camion_kmh
  chargementDechargementH: number; // duree_chargement_dechargement_h
}

// D-0289 P1 : tours entiers dans une journée de conduite, au moins un.
export function voyagesParJour(distanceAllerKm: number, p: ParametresJourneeDeCamion): number {
  if (!(distanceAllerKm >= 0)) throw new RangeError(`distance refusée : ${distanceAllerKm}`);
  const dureeDuTourH = (distanceAllerKm + distanceAllerKm) / p.vitesseMoyenneKmh + p.chargementDechargementH;
  return Math.max(1, Math.floor(p.dureeConduiteH / dureeDuTourH));
}

export function journeeDeCamionDepuis(parametres: Parametres): ParametresJourneeDeCamion {
  return {
    dureeConduiteH: lireNombre(parametres, 'duree_conduite_jour_h'),
    vitesseMoyenneKmh: lireNombre(parametres, 'vitesse_moyenne_camion_kmh'),
    chargementDechargementH: lireNombre(parametres, 'duree_chargement_dechargement_h'),
  };
}

// Le nombre de camions est entier et ne dépasse jamais la flotte.
export function camionsDuJour(jourDeSemaine: number, flotte: ParametresFlotte): number {
  const coefficient = flotte.profilHebdomadaire[jourDeSemaine];
  if (coefficient === undefined || !(coefficient >= 0)) {
    throw new RangeError(`profil hebdomadaire sans coefficient valable pour le jour ${jourDeSemaine}`);
  }
  return Math.min(flotte.camionsParJour, Math.round(flotte.camionsParJour * coefficient));
}

// À distance égale, la place au plus petit identifiant (A-0003).
export function placeDeDebardage(places: PlaceDeDepot[]): number {
  if (places.length === 0) throw new RangeError('aucune place de dépôt desservant cette unité de gestion');
  const triees = [...places].sort((a, b) => a.distanceDebardageM - b.distanceDebardageM || a.id - b.id);
  return triees[0].id;
}

// D-0037 C4, D-0245. À égalité, le plus petit identifiant passe d'abord (A-0003).
// « Commandes du carnet » prend d'abord les lots qui servent une commande ferme,
// puis les plus anciens parmi chaque groupe.
export function choisirLesEnlevements(lots: LotAEnlever[], priorite: PrioriteEnlevement, nombre: number): number[] {
  const departage = (a: LotAEnlever, b: LotAEnlever) => (priorite === 'commandes_du_carnet' ? a.jourAbattage - b.jourAbattage : 0);
  const triees = [...lots].sort((a, b) => cleDeTri(a, priorite) - cleDeTri(b, priorite) || departage(a, b) || a.id - b.id);
  return triees.slice(0, Math.max(0, nombre)).map((l) => l.id);
}

function cleDeTri(lot: LotAEnlever, priorite: PrioriteEnlevement): number {
  if (priorite === 'commandes_du_carnet') return lot.sertUneCommandeFerme ? 0 : 1;
  return priorite === 'plus_anciens' ? lot.jourAbattage : lot.distanceKm;
}

// Où un bois coupé attend son camion (D-0332).
export type LieuDeChargement = 'place_route_empierree' | 'piste';

// D-0332 P1 : la limite est comprise.
export const lieuDeChargement = (distanceALaRouteEmpierreeM: number, distanceDebardageMaxM: number): LieuDeChargement =>
  distanceALaRouteEmpierreeM <= distanceDebardageMaxM ? 'place_route_empierree' : 'piste';

// D-0332 P2 : une place pleine renvoie le lot sur une piste.
export const ouAttendLeLot = (volumeDuLotM3: number, placeLibreSurLesPlacesAPorteeM3: number): LieuDeChargement =>
  volumeDuLotM3 <= placeLibreSurLesPlacesAPorteeM3 ? 'place_route_empierree' : 'piste';
