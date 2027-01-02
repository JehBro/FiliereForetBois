// Module « voyages_reserves » : le joueur réserve des camions du transporteur (D-0326 P6).
//
// Il réserve pour une de ses parcelles où du bois coupé attend, jusqu'à quelques semaines d'avance.
// D'ici là, ce bois les attend. Ce jour-là, ils passent avant ceux des autres clients. Annuler ne coûte rien
// jusqu'à la veille ; un camion réservé qui repart vide se paie au prix du voyage (D-0242 P6 bis).
// Chaque annulation réduit pour un temps ce que le transporteur accepte de réserver (D-0222).

import type { Centimes } from '../argent/argent';
import { selonLaMemoireDeRelation } from '../bots/limites';
import { versM3 } from '../foret/grandeurs';
import type { CommandeDatee, ContexteDePas, ModuleDuNoyau, Ordre } from '../ordonnanceur/ordonnanceur';
import { lireNombre, type Parametres } from '../parametres';
import { camionsDuJour, peutReserverUnVoyage } from '../supply/transport';
import { jourDeLaSemaine } from '../temps/calendrier';
import type { LireModule } from './commandes-de-foret';
import { consignesDuJoueur, type EtatDesConsignes } from './consignes-du-joueur';
import { depotsDuJoueur, enlevementsDeLaConsigne } from './depot-du-joueur';
import { scierieDestinataire, scieriesDuJoueur } from './exploitants';
import { coutDuTrajet, distanceDeLaForetM, profilHebdomadaire, type Monde } from './monde';
import { annoncer, payer } from './ordres';
import type { EtatDesStocks, LotDeBois } from './stocks-et-transport';

export interface Reservation {
  id: number;
  unite: number;
  jour: number;
  voyages: number;
  // Prix d'un voyage, connu dès la réservation.
  tarif: Centimes;
}

// Ce qu'une semaine de camions contient (U-0147).
export type VoyagePlanifie = Pick<Reservation, 'unite' | 'jour' | 'voyages'>;

export interface EtatDesVoyages {
  // Numéro de la dernière réservation : un numéro ne sert qu'une fois.
  derniere: number;
  reservations: Reservation[];
  // Jours des annulations dont le transporteur se souvient.
  annulations: number[];
}

export type CommandeDeVoyage = { type: 'reserver_des_voyages'; unite: number; jour: number; voyages: number } | { type: 'annuler_une_reservation'; reservation: number };
export type RefusDeVoyage = 'aucun_bois_a_transporter' | 'voyage_sans_destination' | 'date_de_voyage_impossible' | 'camions_pas_assez' | 'reservation_inconnue';

export const MODULE_DES_VOYAGES = 'voyages_reserves';
const JOURS_PAR_SEMAINE = 7; // constante : calendrier

export function lireCommandeDeVoyage(recu: unknown): CommandeDeVoyage | null {
  const { type, unite, jour, voyages, reservation } = (recu ?? {}) as Record<string, unknown>;
  const entiers = (...valeurs: unknown[]) => valeurs.every((v) => Number.isSafeInteger(v) && (v as number) >= 0);
  if (type === 'annuler_une_reservation') return entiers(reservation) ? { type, reservation: reservation as number } : null;
  if (type !== 'reserver_des_voyages' || !entiers(unite, jour, voyages) || voyages === 0) return null;
  return { type, unite: unite as number, jour: jour as number, voyages: voyages as number };
}

export const reservationsDuJour = (lire: LireModule, jour: number): Reservation[] => lire<EtatDesVoyages>(MODULE_DES_VOYAGES).reservations.filter((r) => r.jour === jour);

export const reservationsAVenir = (lire: LireModule, jour: number): Reservation[] => lire<EtatDesVoyages>(MODULE_DES_VOYAGES).reservations.filter((r) => r.jour > jour);

// Combien de camions pleins il faut pour un lot, qui voyage entier.
export const voyagesDuLot = ({ volume, essence }: LotDeBois, monde: Monde): number => Math.ceil(versM3(volume) / monde.essences[essence].chargeCamionM3);

export function creerReglesDeVoyage(monde: () => Monde, p: Parametres) {
  const maxSemaines = lireNombre(p, 'reservation_voyage_max_semaines');
  const memoireSemaines = lireNombre(p, 'memoire_relation_transport_semaines');
  const effetAnnulation = lireNombre(p, 'effet_annulation');
  const profil = profilHebdomadaire(p);

  const boisCoupe = (lire: LireModule): LotDeBois[] => lire<EtatDesStocks>('stocks').lots.filter((l) => l.proprietaire === monde().joueur && l.emplacement.type === 'bord_de_route');

  // Où les camions porteraient ce bois aujourd'hui (consigne C4) ; null s'ils n'ont nulle part où aller.
  function distanceM(unite: number, lire: LireModule): number | null {
    const sites = depotsDuJoueur(lire).flatMap(({ lieu }) => ('site' in lieu ? [lieu.site] : []));
    const { destination } = enlevementsDeLaConsigne(consignesDuJoueur(lire<EtatDesConsignes>('consignes'), monde().joueur, p));
    if (destination === 'depot' && sites.length > 0) return Math.min(...sites.map((site) => monde().distancesDuSite(site).unitesM[monde().unites[unite].acces]));
    const lot = boisCoupe(lire).find((l) => l.unite === unite);
    const scierie = lot === undefined ? null : scierieDestinataire(scieriesDuJoueur(lire, monde()), lot, monde());
    return scierie === null ? null : distanceDeLaForetM(monde(), scierie, unite);
  }

  const annulationsRetenues = (lire: LireModule, jour: number): number =>
    lire<EtatDesVoyages>(MODULE_DES_VOYAGES).annulations.filter((a) => a > jour - memoireSemaines * JOURS_PAR_SEMAINE).length;

  // Un camion par voyage réservé. D-0222 : jamais de refus d'office, il reste toujours un camion.
  function placesLe(jour: number, aujourdhui: number, lire: LireModule): number {
    const camions = camionsDuJour(jourDeLaSemaine(jour, p), { camionsParJour: monde().camionsParJour, profilHebdomadaire: profil });
    const offerts = Math.floor(selonLaMemoireDeRelation(camions, annulationsRetenues(lire, aujourdhui), effetAnnulation));
    return Math.max(Math.min(1, camions), offerts) - reservationsDuJour(lire, jour).reduce((s, r) => s + r.voyages, 0);
  }

  const datePossible = (jour: number, aujourdhui: number) => jour > aujourdhui && peutReserverUnVoyage(jour - aujourdhui, maxSemaines);

  return {
    memoireSemaines,
    boisCoupe,
    annulationsRetenues,
    placesLe,
    tarifDepuis(unite: number, lire: LireModule): Centimes | null {
      const trajet = distanceM(unite, lire);
      return trajet === null ? null : coutDuTrajet(monde(), trajet);
    },
    joursPossibles: (aujourdhui: number): number[] => Array.from({ length: maxSemaines * JOURS_PAR_SEMAINE }, (_, rang) => aujourdhui + 1 + rang),

    refus(commande: CommandeDeVoyage, aujourdhui: number, lire: LireModule): RefusDeVoyage | null {
      if (commande.type === 'annuler_une_reservation') {
        const connue = lire<EtatDesVoyages>(MODULE_DES_VOYAGES).reservations.some((r) => r.id === commande.reservation && r.jour > aujourdhui);
        return connue ? null : 'reservation_inconnue';
      }
      const { unite, jour, voyages } = commande;
      if (!boisCoupe(lire).some((l) => l.unite === unite)) return 'aucun_bois_a_transporter';
      if (distanceM(unite, lire) === null) return 'voyage_sans_destination';
      if (!datePossible(jour, aujourdhui)) return 'date_de_voyage_impossible';
      return voyages > placesLe(jour, aujourdhui, lire) ? 'camions_pas_assez' : null;
    },

    // Une semaine entière se réserve d'un coup, à la place de ce qui y était déjà réservé.
    refusDeLaSemaine(lundi: number, voyages: VoyagePlanifie[], aujourdhui: number, lire: LireModule): RefusDeVoyage | 'commande_refusee' | null {
      if (new Set(voyages.map((v) => `${v.unite}|${v.jour}`)).size < voyages.length) return 'commande_refusee';
      for (const { unite, jour } of voyages) {
        if (!boisCoupe(lire).some((l) => l.unite === unite)) return 'aucun_bois_a_transporter';
        if (distanceM(unite, lire) === null) return 'voyage_sans_destination';
        if (jour < lundi || jour >= lundi + JOURS_PAR_SEMAINE || !datePossible(jour, aujourdhui)) return 'date_de_voyage_impossible';
      }
      const compter = (liste: VoyagePlanifie[], jour: number) => liste.filter((v) => v.jour === jour).reduce((s, v) => s + v.voyages, 0);
      const tropPlein = [...new Set(voyages.map((v) => v.jour))].some((jour) => compter(voyages, jour) > placesLe(jour, aujourdhui, lire) + compter(reservationsDuJour(lire, jour), jour));
      return tropPlein ? 'camions_pas_assez' : null;
    },
  };
}

export function creerVoyagesReserves(monde: () => Monde, p: Parametres): ModuleDuNoyau {
  let construites: ReturnType<typeof creerReglesDeVoyage> | undefined;
  const regles = () => (construites ??= creerReglesDeVoyage(monde, p));

  // Les camions du jour sont partis : ceux qui n'ont rien chargé se paient.
  function solder(etat: EtatDesVoyages, vides: Record<number, number>, contexte: ContexteDePas): EtatDesVoyages {
    const duJour = etat.reservations.filter((r) => r.jour === contexte.jourDeJeu);
    const perdues = duJour.filter((r) => (vides[r.id] ?? 0) > 0);
    for (const { id, unite, tarif } of perdues) {
      const montant = vides[id] * tarif;
      payer(contexte, { de: monde().joueur, vers: monde().transporteur, montant, motif: { poste: 'transport', unite } });
      annoncer(contexte, { unite, nom: 'camion_reparti_vide', montant });
    }
    return { ...etat, reservations: etat.reservations.filter((r) => !duJour.includes(r)), annulations: [...etat.annulations, ...perdues.map(() => contexte.jourDeJeu)] };
  }

  function reserver(etat: EtatDesVoyages, { unite, jour, voyages }: VoyagePlanifie, contexte: ContexteDePas): EtatDesVoyages {
    const reservation = { id: etat.derniere + 1, unite, jour, voyages, tarif: regles().tarifDepuis(unite, contexte.lire)! };
    annoncer(contexte, { unite, nom: 'camions_reserves', montant: voyages * reservation.tarif });
    return { ...etat, derniere: reservation.id, reservations: [...etat.reservations, reservation] };
  }

  function annuler(etat: EtatDesVoyages, annulee: Reservation, contexte: ContexteDePas): EtatDesVoyages {
    annoncer(contexte, { unite: annulee.unite, nom: 'reservation_annulee' });
    return { ...etat, reservations: etat.reservations.filter((r) => r !== annulee), annulations: [...etat.annulations, contexte.jourDeJeu] };
  }

  // Une réservation que le plan reprend telle quelle reste ; les autres de la semaine s'annulent.
  function suivreLePlan(etat: EtatDesVoyages, lundi: number, voyages: VoyagePlanifie[], contexte: ContexteDePas): EtatDesVoyages {
    const pareils = (a: VoyagePlanifie, b: VoyagePlanifie) => a.unite === b.unite && a.jour === b.jour && a.voyages === b.voyages;
    const deLaSemaine = etat.reservations.filter((r) => r.jour >= lundi && r.jour < lundi + JOURS_PAR_SEMAINE && r.jour > contexte.jourDeJeu);
    const gardees = voyages.flatMap((v) => deLaSemaine.find((r) => pareils(r, v)) ?? []);
    const annulees = deLaSemaine.filter((r) => !gardees.includes(r)).reduce((e, r) => annuler(e, r, contexte), etat);
    return voyages.filter((v) => !gardees.some((r) => pareils(r, v))).reduce((e, v) => reserver(e, v, contexte), annulees);
  }

  return {
    nom: MODULE_DES_VOYAGES,
    rythme: 'jour',
    etape: 'bots',
    etatInitial: (): EtatDesVoyages => ({ derniere: 0, reservations: [], annulations: [] }),
    agir(recu, { jourDeJeu }) {
      const etat = recu as EtatDesVoyages;
      const oubliees = etat.annulations.some((a) => a <= jourDeJeu - regles().memoireSemaines * JOURS_PAR_SEMAINE);
      return oubliees ? { ...etat, annulations: etat.annulations.filter((a) => a > jourDeJeu - regles().memoireSemaines * JOURS_PAR_SEMAINE) } : etat;
    },
    // Le contenu a été lu à la réception (lireCommandeDeVoyage).
    appliquerCommande(recu, commande: CommandeDatee, contexte) {
      const etat = recu as EtatDesVoyages;
      const demande = commande as unknown as CommandeDeVoyage & { jourDeJeu: number };
      const { jourDeJeu, lire } = contexte;
      if (regles().refus(demande, jourDeJeu, lire) !== null) {
        annoncer(contexte, { unite: null, nom: 'commande_sans_effet' });
        return recu;
      }
      if (demande.type === 'annuler_une_reservation') return annuler(etat, etat.reservations.find((r) => r.id === demande.reservation)!, contexte);
      return reserver(etat, demande, contexte);
    },
    // Du module « plans », qui a vérifié la semaine, ou du module « stocks », qui fait partir les camions.
    executerOrdre: (recu, ordre: Ordre, contexte) =>
      (ordre.type === 'suivre_le_plan'
        ? suivreLePlan(recu as EtatDesVoyages, ordre.lundi as number, ordre.voyages as VoyagePlanifie[], contexte)
        : solder(recu as EtatDesVoyages, ordre.vides as Record<number, number>, contexte)),
  };
}
