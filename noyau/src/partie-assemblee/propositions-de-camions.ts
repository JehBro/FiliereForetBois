// Les camions que le jeu propose de réserver (U-0147, D-0160 S4 et S7), jour après jour : le bois du joueur qui
// attend au bord des routes, dans l'ordre de sa consigne C4, tant qu'il reste des camions et de la place à l'arrivée.
//
// Ses propres camions se servent d'abord. La ligne scie à son plein débit d'ici là : sinon, un parc plein
// aujourd'hui ne recevrait jamais rien.

import type { Parametres } from '../parametres';
import { enlevementParGrumierPossible, voyagesParJour } from '../supply/transport';
import { jourDeLaSemaine } from '../temps/calendrier';
import { enPeriodeHumide } from './arrets-de-chantier';
import type { LireModule } from './commandes-de-foret';
import { creerEnlevements } from './enlevements';
import { scierieDestinataire, scieriesDuJoueur } from './exploitants';
import { camionsDuJoueur, journeesPourSesBois, offreDeCapacite } from './flotte-du-joueur';
import { distanceDeLaForetM, enKm, type Monde, type Scierie } from './monde';
import { creerParcAGrumes } from './parc-a-grumes';
import { prendre } from './plan-de-production';
import { JOURS_PAR_SEMAINE, lundiDe } from './programme';
import { JOURS_OUVRES } from './sciage';
import { lotsDuParc, type EtatDesStocks, type LotDeBois } from './stocks-et-transport';
import { creerValeurDesScieries } from './valeur-des-scieries';
import { creerReglesDeVoyage, reservationsAVenir, reservationsDuJour, voyagesDuLot, type VoyagePlanifie } from './voyages-reserves';

export function creerPropositionsDeCamions(monde: () => Monde, p: Parametres) {
  const enlevements = creerEnlevements(monde, p);
  const regles = creerReglesDeVoyage(monde, p);
  const parcs = creerParcAGrumes(monde, p);
  const valeurs = creerValeurDesScieries(p);

  // Par lundi, pour les semaines demandées, de la première à la dernière.
  return function proposer(lundis: number[], aujourdhui: number, lire: LireModule): Map<number, VoyagePlanifie[]> {
    const proposes = new Map(lundis.map((lundi) => [lundi, [] as VoyagePlanifie[]]));
    if (lundis.length === 0 || regles.boisCoupe(lire).length === 0) return proposes;
    const { joueur } = monde();
    const etat = lire<EtatDesStocks>('stocks');
    const parId = new Map(etat.lots.map((l) => [l.id, l]));
    const ordre = enlevements.ordreDesEnlevements(etat, { lire });
    const siennes = scieriesDuJoueur(lire, monde());
    const depots = enlevements.lesDepots(etat, { lire, jourDeJeu: aujourdhui });
    const arrives = new Map(siennes.map((s) => [s, lotsDuParc(etat, s)]));
    const promis = enlevements.lotsPromis(reservationsAVenir(lire, aujourdhui - 1), ordre, parId);
    const humide = enPeriodeHumide(lire, monde(), aujourdhui);
    const { serviceSiManque } = offreDeCapacite(lire, joueur, p);
    const attendent = ordre.map((id) => parId.get(id)!).filter((l) => l.proprietaire === joueur && l.emplacement.type === 'bord_de_route' && !promis.has(l.id) && enlevementParGrumierPossible(l.surPiste === true ? 'piste' : 'route_empierree', humide));
    const partis = new Set<LotDeBois>();

    function scierLaJournee(jour: number): void {
      if (jourDeLaSemaine(jour, p) >= JOURS_OUVRES) return;
      for (const [scierie, lots] of arrives) {
        const scies = new Map(prendre(lots, valeurs.capaciteJour(scierie, aujourdhui, lire)).map(({ lot, volume }) => [lot, volume]));
        arrives.set(scierie, lots.map((l) => ({ ...l, volume: l.volume - (scies.get(l) ?? 0) })).filter((l) => l.volume > 0));
      }
    }

    function recevoirLeReserve(jour: number): void {
      for (const { id } of enlevements.lotsReserves(reservationsDuJour(lire, jour), ordre, parId)) {
        const scierie = scierieDestinataire(siennes, parId.get(id)!, monde());
        if (promis.delete(id) && scierie !== null) arriver(parId.get(id)!, scierie);
      }
    }

    // Ce qui arrive dans la journée reste au stock d'entrée jusqu'au soir.
    const ceMatin = new Map<Scierie, ReturnType<typeof parcs.trier>>();
    function arriver(lot: LotDeBois, scierie: Scierie): void {
      arrives.set(scierie, [...arrives.get(scierie)!, lot]);
      ceMatin.set(scierie, parcs.decharger(lot.volume, ceMatin.get(scierie)!));
    }

    // Où va ce lot aujourd'hui, et ce qu'il y prend de place ; null s'il n'y tient pas.
    function destination(lot: LotDeBois): { distanceM: number; decharger: () => void } | null {
      const depot = depots.lePlusProche(lot);
      if (depot !== null) return { distanceM: depot.distanceM, decharger: () => { depot.vers.place -= lot.volume; } };
      const scierie = scierieDestinataire(siennes, lot, monde());
      return scierie === null || parcs.refus(lot, ceMatin.get(scierie)!) !== null ? null : { distanceM: distanceDeLaForetM(monde(), scierie, lot.unite), decharger: () => arriver(lot, scierie) };
    }

    for (let jour = aujourdhui; jour < lundis.at(-1)! + JOURS_PAR_SEMAINE; jour++) {
      for (const [scierie, lots] of arrives) ceMatin.set(scierie, parcs.trier(scierie, lots));
      recevoirLeReserve(jour);
      let siens = journeesPourSesBois(lire, jour, joueur, p);
      const deLaSemaine = jour > aujourdhui ? proposes.get(lundiDe(jour, p)) : undefined;
      let places = deLaSemaine === undefined ? 0 : regles.placesLe(jour, aujourdhui, lire);
      for (const lot of attendent) {
        if (siens <= 0 && places <= 0) break;
        if (partis.has(lot)) continue;
        const vers = destination(lot);
        if (vers === null) continue;
        const voyages = voyagesDuLot(lot, monde());
        const tours = voyagesParJour(enKm(vers.distanceM), monde().journeeDeCamion);
        if (voyages / tours <= siens) siens -= voyages / tours;
        // Sans relais du service, un lot que ses camions peuvent prendre les attend (consigne C5).
        else if (voyages > places || (!serviceSiManque && voyages <= camionsDuJoueur(lire).length * tours)) continue;
        else {
          places -= voyages;
          const connu = deLaSemaine!.find((v) => v.unite === lot.unite && v.jour === jour);
          if (connu === undefined) deLaSemaine!.push({ unite: lot.unite, jour, voyages });
          else connu.voyages += voyages;
        }
        partis.add(lot);
        vers.decharger();
      }
      scierLaJournee(jour);
    }
    return proposes;
  };
}
