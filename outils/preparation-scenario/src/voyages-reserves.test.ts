// Réserver des camions du transporteur (D-0326 P6, D-0242 P6 bis, D-0222). Tests du développeur :
// du bois au bord de la route change de main, et le joueur le fait porter à son dépôt.

import { beforeAll, describe, expect, it } from 'vitest';
import { avancer, type CommandeDatee, type EtatPartie } from '../../../noyau/src/ordonnanceur/ordonnanceur';
import type { EtatDeLEconomie } from '../../../noyau/src/partie-assemblee/ordres';
import { assemblerLaPartie } from '../../../noyau/src/partie-assemblee/partie-assemblee';
import type { EtatDesStocks } from '../../../noyau/src/partie-assemblee/stocks-et-transport';
import { lireCommandeDeVoyage, type EtatDesVoyages } from '../../../noyau/src/partie-assemblee/voyages-reserves';
import { PARAMETRES_DU_JEU } from '../../../tests/commun/parametres-du-jeu';
import { bassinDEssai, parametresComplets } from './bassin-d-essai';

const P = parametresComplets(PARAMETRES_DU_JEU);
const bassin = bassinDEssai(PARAMETRES_DU_JEU, 'nouvelle_aquitaine', 25_000);
const partie = assemblerLaPartie(() => bassin, P);
const RICHE = 10_000_000_000;
const EFFET_ANNULATION = 0.25;

const demander = (etat: EtatPartie, module: string, commande: object) =>
  avancer(partie.modules(), etat, [{ ...commande, module, id: 1, acteur: 'joueur', jourDeJeu: etat.jourCourant } as unknown as CommandeDatee], etat.jourCourant + 1, P).etat;
const attendre = (etat: EtatPartie, jours: number) => avancer(partie.modules(), etat, [], etat.jourCourant + jours, P).etat;
const stocks = (etat: EtatPartie) => etat.modules.stocks as EtatDesStocks;
const voyages = (etat: EtatPartie) => partie.vueDuDepot(etat).voyages;
const auDepot = (etat: EtatPartie) => stocks(etat).lots.filter((l) => l.emplacement.type === 'depot');
const noms = (etat: EtatPartie) => partie.journalDuJoueur(etat).evenements.map((e) => e.nom);
const transport = (etat: EtatPartie) => (etat.modules.economie as EtatDeLEconomie).mouvements.parMois.filter((m) => m.poste === 'transport').reduce((s, m) => s - m.montant, 0);
const avecStocks = (etat: EtatPartie, lots: EtatDesStocks['lots']): EtatPartie => ({ ...etat, modules: { ...etat.modules, stocks: { ...stocks(etat), lots } } });

describe('réserver des camions', () => {
  let depart: EtatPartie;
  let unite: number;
  let jour: number;
  let besoin: number;
  const reserver = (etat: EtatPartie, valeurs: object = {}) => demander(etat, 'voyages_reserves', { type: 'reserver_des_voyages', unite, jour, voyages: besoin, ...valeurs });

  beforeAll(() => {
    const ete = avancer(partie.modules(), partie.nouvellePartie(3), [], 170, P).etat;
    const economie = ete.modules.economie as EtatDeLEconomie;
    const rang = partie.monde().rangsDesComptes.get('joueur')!;
    const riche = { ...ete, modules: { ...ete.modules, economie: { ...economie, soldes: economie.soldes.map((x, r) => (r === rang ? RICHE : x)) } } };
    const avecDepot = demander(riche, 'depot_du_joueur', { type: 'construire_un_depot', sorte: 'sec', lieu: { site: 0 }, surfaceM2: 500, terrainM2: 500, pret: null });
    const regle = demander(avecDepot, 'consignes', { type: 'regler_consigne', consigne: { code: 'C4', active: true, parametres: { priorite: 'plus_anciens', destination: 'depot' } } });
    // Le lot le plus récent du bassin : sans réservation, il passerait en dernier.
    const lots = stocks(regle).lots;
    const dernier = lots.filter((l) => l.emplacement.type === 'bord_de_route' && l.surPiste !== true).sort((a, b) => b.jourAbattage - a.jourAbattage || b.id - a.id)[0];
    unite = dernier.unite;
    depart = avecStocks(regle, lots.map((l) => (l === dernier ? { ...l, proprietaire: 'joueur' } : l)));
    // Un jour où le transporteur roule.
    jour = voyages(depart).jours.find((j) => j.numero > depart.jourCourant + 2)!.numero;
    besoin = voyages(depart).parcelles[0].voyages;
  }, 100_000);

  it('la vue propose le bois qui attend, son prix et les jours ouverts sur quatre semaines', () => {
    const { parcelles, jours } = voyages(depart);
    expect(parcelles).toMatchObject([{ unite, surPiste: false }]);
    expect(parcelles[0].tarifCentimes).toBeGreaterThan(9_000);
    expect(Math.max(...jours.map((j) => j.numero))).toBeLessThanOrEqual(depart.jourCourant + 28);
    expect(jours.length).toBeLessThan(28);
  });

  it('le bois les attend jusqu\'à ce jour-là, et part au prix habituel ; rien n\'est payé d\'avance', () => {
    const jusquA = (etat: EtatPartie, fin: number) => attendre(etat, fin - etat.jourCourant);
    // Sans bois plus ancien ailleurs : les camions de passage ne manquent pas.
    const seul = avecStocks(depart, stocks(depart).lots.filter((l) => l.proprietaire === 'joueur'));
    const reserve = reserver(seul);
    expect(noms(reserve)).toContain('camions_reserves');
    // Sans réservation, un camion de passage l'aurait déjà pris.
    expect([auDepot(jusquA(seul, jour)).length, auDepot(jusquA(reserve, jour)).length, transport(jusquA(reserve, jour))]).toEqual([1, 0, 0]);
    const fin = jusquA(reserve, jour + 1);
    expect(auDepot(fin)).toHaveLength(1);
    expect(transport(fin)).toBe(besoin * voyages(depart).parcelles[0].tarifCentimes!);
    expect(voyages(fin)).toMatchObject({ annulations: 0, reservations: [], parcelles: [] });
  });

  it('ils passent avant le bois plus ancien quand les camions manquent', () => {
    // Un camion par jour, et beaucoup de bois plus ancien qui attend.
    const { camionsParJour } = partie.monde();
    const lot = stocks(depart).lots.find((l) => l.proprietaire === 'joueur')!;
    const petit = { ...lot, volume: Math.round(lot.volume / (2 * besoin)) };
    const anciens = Array.from({ length: 30 }, (_, k) => ({ ...petit, id: 1_000_000 + k, unite: unite === 0 ? 1 : 0, jourAbattage: petit.jourAbattage - 1 }));
    const encombre = avecStocks(depart, [...stocks(depart).lots.filter((l) => l !== lot), petit, ...anciens]);
    const leSienEstParti = (etat: EtatPartie) => auDepot(attendre(etat, jour + 1 - etat.jourCourant)).some((l) => l.unite === unite);
    partie.monde().camionsParJour = 1;
    try {
      expect([leSienEstParti(encombre), leSienEstParti(reserver(encombre, { voyages: 1 }))]).toEqual([false, true]);
    } finally {
      partie.monde().camionsParJour = camionsParJour;
    }
  });

  it('repartis vides, ils se paient et le transporteur s\'en souvient', () => {
    const reserve = reserver(depart);
    const sansBois = avecStocks(reserve, stocks(reserve).lots.map((l) => (l.proprietaire === 'joueur' ? { ...l, proprietaire: partie.monde().scieries[0].id } : l)));
    const avant = transport(sansBois);
    const fin = attendre(sansBois, jour + 1 - sansBois.jourCourant);
    expect(transport(fin) - avant).toBe(besoin * voyages(depart).parcelles[0].tarifCentimes!);
    expect(noms(fin)).toContain('camion_reparti_vide');
    expect(voyages(fin)).toMatchObject({ annulations: 1, reservations: [] });
  });

  it('s\'annulent sans frais jusqu\'à la veille ; chaque annulation réduit ce qu\'on peut réserver', () => {
    const reserve = reserver(depart);
    const veille = attendre(reserve, jour - 1 - reserve.jourCourant);
    const { id } = voyages(veille).reservations[0];
    const annule = demander(veille, 'voyages_reserves', { type: 'annuler_une_reservation', reservation: id });
    expect(voyages(annule)).toMatchObject({ annulations: 1, reservations: [] });
    expect(noms(annule)).toContain('reservation_annulee');
    const places = (etat: EtatPartie, numero: number) => voyages(etat).jours.find((j) => j.numero === numero)!.places;
    const plusTard = jour + 7;
    expect(places(annule, plusTard)).toBe(Math.floor(places(veille, plusTard) / (1 + EFFET_ANNULATION)));
    const leJourMeme = attendre(veille, 1);
    expect(partie.refusDeVoyage(leJourMeme, { type: 'annuler_une_reservation', reservation: id })).toBe('reservation_inconnue');
    // Oubliée après douze semaines.
    const souvenir = { ...annule, modules: { ...annule.modules, voyages_reserves: { ...(annule.modules.voyages_reserves as EtatDesVoyages), annulations: [annule.jourCourant - 84] } } };
    expect(voyages(souvenir).annulations).toBe(0);
  });

  it('se refusent hors délai, sans bois, sans destination ou au-delà des camions du jour', () => {
    const refus = (etat: EtatPartie, valeurs: object = {}) => partie.refusDeVoyage(etat, { type: 'reserver_des_voyages', unite, jour, voyages: besoin, ...valeurs });
    const { jourCourant } = depart;
    expect(refus(depart)).toBeNull();
    expect([refus(depart, { jour: jourCourant }), refus(depart, { jour: jourCourant + 29 })]).toEqual(['date_de_voyage_impossible', 'date_de_voyage_impossible']);
    expect(refus(depart, { unite: unite === 0 ? 1 : 0 })).toBe('aucun_bois_a_transporter');
    expect(refus(depart, { voyages: 100_000 })).toBe('camions_pas_assez');
    expect(refus(demander(depart, 'consignes', { type: 'regler_consigne', consigne: { code: 'C4', active: true, parametres: { priorite: 'plus_anciens', destination: 'scierie' } } }))).toBe('voyage_sans_destination');
    expect(lireCommandeDeVoyage({ type: 'reserver_des_voyages', unite: 1, jour: 2, voyages: 0 })).toBeNull();
    expect(lireCommandeDeVoyage({ type: 'reserver_des_voyages', unite: 1, jour: 2, voyages: 3, autre: 1 })).toEqual({ type: 'reserver_des_voyages', unite: 1, jour: 2, voyages: 3 });
  });
});
