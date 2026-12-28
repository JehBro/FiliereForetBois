// Où attend le bois qui sort d'un chantier (D-0332 points 1 et 2) : dans un dépôt du joueur en forêt,
// sur la place de dépôt voisine au bord d'une route empierrée, ou, faute de place à portée, sur une piste.

import { depuisM3, versM3, type Volume } from '../foret/grandeurs';
import { lieuDeChargement, ouAttendLeLot } from '../supply/transport';
import { capaciteOuverteM3, parcelleDuDepot, volumeAuDepot, type DepotDuJoueur, type Renforcement } from './depot-du-joueur';
import type { Monde } from './monde';
import type { LotDeBois } from './stocks-et-transport';

export interface AmenagementsDuJoueur {
  depots: DepotDuJoueur[];
  renforcements: Renforcement[];
}

const estAPortee = (monde: Monde, metres: number): boolean => lieuDeChargement(metres, monde.distanceDebardageMaxM) === 'place_route_empierree';

// La piste renforcée amène la route assez près pour que le débardeur l'atteigne.
export const aUnePlaceAPortee = (unite: number, monde: Monde, renforcements: Renforcement[]): boolean =>
  estAPortee(monde, monde.unites[unite].distanceARouteM) || renforcements.some((r) => r.unite === unite);

// Longueur de piste à changer en route pour cela ; 0 quand la route est déjà assez près.
export const metresARenforcer = (unite: number, monde: Monde, renforcements: Renforcement[]): number =>
  (aUnePlaceAPortee(unite, monde, renforcements) ? 0 : Math.ceil(monde.unites[unite].distanceARouteM - monde.distanceDebardageMaxM));

// Pose des lots l'un après l'autre, tant qu'il reste de la place. Un lot refusé attend sur une piste,
// et il y reste : personne ne le déplace avant son camion.
export function creerDepose(lots: LotDeBois[], monde: Monde, { depots, renforcements }: AmenagementsDuJoueur, jour: number): (lot: LotDeBois) => LotDeBois {
  const libreAuxPlaces = [...monde.capacitesDesPlaces];
  for (const { emplacement, surPiste, unite, volume } of lots) if (emplacement.type === 'bord_de_route' && surPiste !== true) libreAuxPlaces[monde.unites[unite].place] -= volume;
  const enForet = depots.flatMap((depot) => {
    const parcelle = parcelleDuDepot(depot);
    return parcelle === null ? [] : [{ id: depot.id, parcelle, libre: depuisM3(capaciteOuverteM3(depot, jour, monde.stockParM2DeDepot)) - volumeAuDepot(lots, depot.id) }];
  });
  const tient = (volume: Volume, libre: Volume) => ouAttendLeLot(versM3(volume), versM3(libre)) === 'place_route_empierree';

  function aPorteeDuDebardeur(depuis: number, vers: number): boolean {
    const [a, b] = [monde.unites[depuis].centre, monde.unites[vers].centre];
    const [dx, dy, max] = [a.x - b.x, a.y - b.y, monde.distanceDebardageMaxM];
    return dx * dx + dy * dy <= max * max;
  }

  return (lot) => {
    const { proprietaire, unite, volume } = lot;
    const place = proprietaire === monde.joueur ? enForet.find((d) => aPorteeDuDebardeur(unite, d.parcelle) && tient(volume, d.libre)) : undefined;
    if (place !== undefined) {
      place.libre -= volume;
      return { ...lot, emplacement: { type: 'depot', depot: place.id }, auDepotDepuis: jour };
    }
    const { surPiste: _, ...nu } = lot;
    const publique = monde.unites[unite].place;
    const auBordDeLaRoute: LotDeBois = { ...nu, emplacement: { type: 'bord_de_route', parcelle: unite } };
    if (!aUnePlaceAPortee(unite, monde, renforcements) || !tient(volume, libreAuxPlaces[publique])) return { ...auBordDeLaRoute, surPiste: true };
    libreAuxPlaces[publique] -= volume;
    return auBordDeLaRoute;
  };
}
