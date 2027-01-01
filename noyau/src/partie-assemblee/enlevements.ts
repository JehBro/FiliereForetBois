// Ce que les camions du jour trouvent : les lots dans leur ordre, les réservations, et la place des dépôts du
// joueur. Le module « stocks » s'en sert pour les faire partir, et les propositions de camions pour prévoir.

import { depuisM3 } from '../foret/grandeurs';
import type { Parametres } from '../parametres';
import { choisirLesEnlevements, type PrioriteEnlevement } from '../supply/transport';
import { carnetDe } from './carnet-de-commandes';
import type { LireModule } from './commandes-de-foret';
import { consignesDuJoueur, type EtatDesConsignes } from './consignes-du-joueur';
import { capaciteOuverteM3, creerReglesDuDepot, depotsDuJoueur, enlevementsDeLaConsigne, estAuDepot, parcelleDuDepot, volumeAuDepot, type DepotDuJoueur } from './depot-du-joueur';
import { scierieDestinataire, scieriesDuJoueur } from './exploitants';
import { distanceDeLaForetM, enKm, type Monde } from './monde';
import type { EtatDesScieries } from './sciage';
import type { EtatDesStocks, LotDeBois } from './stocks-et-transport';
import { distanceDuTransfertM } from './transferts-entre-parcs';
import type { QualiteSciable } from './valeurs';
import { voyagesDuLot, type Reservation } from './voyages-reserves';

export interface CeJour {
  lire: LireModule;
  jourDeJeu: number;
}

export function creerEnlevements(monde: () => Monde, p: Parametres) {
  // Les dépôts du joueur, avec la place qui y reste ce matin.
  function lesDepots({ lots }: Pick<EtatDesStocks, 'lots'>, { lire, jourDeJeu }: CeJour) {
    const regles = creerReglesDuDepot(p);
    const parId = new Map(depotsDuJoueur(lire).map((depot) => [depot.id, {
      depot,
      arrose: depot.sorte === 'arrose',
      place: depuisM3(capaciteOuverteM3(depot, jourDeJeu, monde().stockParM2DeDepot)) - volumeAuDepot(lots, depot.id),
      parM3: regles.parM3(depot.sorte, parcelleDuDepot(depot) !== null),
    }]));
    const recoivent = parId.size > 0 && enlevementsDeLaConsigne(consignesDuJoueur(lire<EtatDesConsignes>('consignes'), monde().joueur, p)).destination === 'depot';
    return {
      parId,
      // D-0333 P1 : les camions vont au dépôt hors forêt le plus proche qui a de la place.
      lePlusProche({ unite, volume }: LotDeBois) {
        const possibles = (recoivent ? [...parId.values()] : []).filter(({ depot, place }) => 'site' in depot.lieu && volume <= place);
        const distanceM = ({ lieu }: DepotDuJoueur) => monde().distancesDuSite((lieu as { site: number }).site).unitesM[monde().unites[unite].acces];
        return possibles.map((d) => ({ ...d, vers: d, distanceM: distanceM(d.depot) })).sort((a, b) => a.distanceM - b.distanceM || a.depot.id - b.depot.id)[0] ?? null;
      },
    };
  }

  // Les plus anciens d'abord. Entre ses propres lots, le joueur choisit l'ordre (C4).
  function ordreDesEnlevements({ lots }: Pick<EtatDesStocks, 'lots'>, { lire }: Pick<CeJour, 'lire'>): number[] {
    const { joueur } = monde();
    const siennes = scieriesDuJoueur(lire, monde());
    const attente = lots.filter((l) => l.emplacement.type !== 'stock_entree' || l.transfertVers !== undefined).map((l) => ({ id: l.id, jourAbattage: l.jourAbattage, distanceKm: 0 }));
    const rangs = choisirLesEnlevements(attente, 'plus_anciens', attente.length);
    const siens = new Map(lots.filter((l) => l.proprietaire === joueur).map((l) => [l.id, l]));
    const { active, parametres } = consignesDuJoueur(lire<EtatDesConsignes>('consignes'), joueur, p).find((c) => c.code === 'C4')!;
    if (siens.size === 0 || !active || parametres.priorite === 'plus_anciens' || siennes.length === 0) return rangs;
    const { carnets } = lire<EtatDesScieries>('scierie');
    const sertUneCommandeFerme = (l: LotDeBois) => {
      const scie = monde().essences[l.essence].scie;
      const carnet = carnetDe({ carnets }, l.transfertVers ?? scierieDestinataire(siennes, l, monde())!.rang);
      return scie !== undefined && l.qualite !== 'rebut' && carnet.acceptees.some((c) => c.essence === l.essence && c.famille === scie.familles[l.qualite as QualiteSciable]);
    };
    const distanceKm = (l: LotDeBois) => (l.transfertVers !== undefined ? enKm(distanceDuTransfertM(l, monde())) : estAuDepot(l) ? 0 : enKm(distanceDeLaForetM(monde(), scierieDestinataire(siennes, l, monde())!, l.unite)));
    const choisis = choisirLesEnlevements(attente.filter((l) => siens.has(l.id)).map((l) => ({ ...l, distanceKm: distanceKm(siens.get(l.id)!), sertUneCommandeFerme: sertUneCommandeFerme(siens.get(l.id)!) })), parametres.priorite as PrioriteEnlevement, siens.size);
    return rangs.map((id) => (siens.has(id) ? choisis.shift()! : id));
  }

  // D-0326 P6 : le bois des parcelles réservées passe avant tous les autres.
  function lotsReserves<R extends { unite: number }>(reservations: R[], ordre: number[], parId: Map<number, LotDeBois>): { id: number; reservation: R }[] {
    const attend = (l: LotDeBois, unite: number) => l.proprietaire === monde().joueur && l.emplacement.type === 'bord_de_route' && l.unite === unite;
    return reservations.flatMap((reservation) => ordre.filter((id) => attend(parId.get(id)!, reservation.unite)).map((id) => ({ id, reservation })));
  }

  // Le bois pour lequel des camions viendront un autre jour les attend, sinon ils repartiraient vides.
  function lotsPromis(aVenir: Reservation[], ordre: number[], parId: Map<number, LotDeBois>): Set<number> {
    const promis = new Set<number>();
    const reste = new Map(aVenir.map((r) => [r.id, r.voyages]));
    for (const { id, reservation } of lotsReserves(aVenir, ordre, parId)) {
      const voyages = voyagesDuLot(parId.get(id)!, monde());
      if (promis.has(id) || voyages > reste.get(reservation.id)!) continue;
      promis.add(id);
      reste.set(reservation.id, reste.get(reservation.id)! - voyages);
    }
    return promis;
  }

  return { lesDepots, lotsPromis, lotsReserves, ordreDesEnlevements };
}
