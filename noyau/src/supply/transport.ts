// Transport du bois rond.
//
// D-0014 : flotte limitée, profil dans la semaine. D-0102 : coût d'un voyage =
// part fixe + part au km. D-0192 : distance par le plus court chemin du réseau ;
// débardage jusqu'à la place de dépôt la plus proche. D-0155, R05-09 : charge
// d'un camion selon son poids total autorisé. D-0037 C4 : priorité des enlèvements.

export interface ParametresCamion {
  ptraKg: number;
  masseTracteurKg: number;
  masseRemorqueKg: number;
}

export interface ParametresCoutVoyage {
  partFixeCentimes: number;
  partParKmCentimes: number;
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

export type PrioriteEnlevement = 'plus_anciens' | 'plus_proches' | 'commandes_primees';

export interface LotAEnlever {
  id: number;
  jourAbattage: number;
  distanceKm: number;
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
  return parametres.partFixeCentimes + Math.round(parametres.partParKmCentimes * distanceKm);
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

// D-0037 C4. À égalité, le plus petit identifiant passe d'abord (A-0003).
export function choisirLesEnlevements(lots: LotAEnlever[], priorite: PrioriteEnlevement, nombre: number): number[] {
  if (priorite === 'commandes_primees') {
    // Les commandes primées viennent du marché (couche C3).
    throw new Error('priorité « commandes primées » : pas encore construit (dépend des commandes, C3)');
  }
  const triees = [...lots].sort((a, b) => cleDeTri(a, priorite) - cleDeTri(b, priorite) || a.id - b.id);
  return triees.slice(0, Math.max(0, nombre)).map((l) => l.id);
}

function cleDeTri(lot: LotAEnlever, priorite: 'plus_anciens' | 'plus_proches'): number {
  return priorite === 'plus_anciens' ? lot.jourAbattage : lot.distanceKm;
}
