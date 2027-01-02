// Le joueur achète des camions, transporte ses bois et vend des voyages (U-0027, U-0047, D-0222,
// D-0259, D-0261, D-0272, D-0298). Tests du développeur, sur un petit bassin.

import { beforeAll, describe, expect, it } from 'vitest';
import { avancer, type CommandeDatee, type EtatPartie } from '../../../noyau/src/ordonnanceur/ordonnanceur';
import { lireCommandeDeCamion, type AchatDeCamion, type Course, type EtatDeLaFlotte } from '../../../noyau/src/partie-assemblee/flotte-du-joueur';
import { assemblerLaPartie } from '../../../noyau/src/partie-assemblee/partie-assemblee';
import type { EtatDesStocks } from '../../../noyau/src/partie-assemblee/stocks-et-transport';
import { jourDeLaSemaine } from '../../../noyau/src/temps/calendrier';
import { PARAMETRES_DU_JEU } from '../../../tests/commun/parametres-du-jeu';
import { bassinDEssai, parametresComplets } from './bassin-d-essai';

const ARRIVEE = 366;
const RICHE = 10_000_000_000;
// Le petit bassin a peu de scieries : ici, aucune n'exige du certifié, et il y a du bois à transporter.
const complets = parametresComplets(PARAMETRES_DU_JEU);
const P = { ...complets, valeurs: { ...complets.valeurs, part_scieries_bots_certifie: 0 } };
const bassin = bassinDEssai(PARAMETRES_DU_JEU, 'nouvelle_aquitaine', 25_000);
const partie = assemblerLaPartie(() => bassin, P);

const attendre = (etat: EtatPartie, jours: number) => avancer(partie.modules(), etat, [], etat.jourCourant + jours, P).etat;
const demander = (etat: EtatPartie, module: string, commande: object) =>
  avancer(partie.modules(), etat, [{ ...commande, module, id: 1, acteur: 'joueur', jourDeJeu: etat.jourCourant } as unknown as CommandeDatee], etat.jourCourant + 1, P).etat;
const caisse = (etat: EtatPartie) => partie.situationDuJoueur(etat).tresorerieCentimes;
const noms = (etat: EtatPartie) => partie.journalDuJoueur(etat).evenements.map((e) => e.nom);
const flotte = (etat: EtatPartie) => etat.modules.flotte_du_joueur as EtatDeLaFlotte;
const enCaisse = (etat: EtatPartie, montant: number): EtatPartie => {
  const economie = etat.modules.economie as { soldes: number[]; fluxExterieurs: number };
  const rang = partie.monde().rangsDesComptes.get('joueur')!;
  return { ...etat, modules: { ...etat.modules, economie: { ...economie, fluxExterieurs: economie.fluxExterieurs + montant - economie.soldes[rang], soldes: economie.soldes.map((x, r) => (r === rang ? montant : x)) } } };
};
const acheter = (etat: EtatPartie, pret: AchatDeCamion['pret'] = null) => demander(etat, 'flotte_du_joueur', { type: 'acheter_un_camion', pret });
const offrir = (etat: EtatPartie, partOffertePourCent: number, serviceSiManque: 'oui' | 'non' = 'oui') =>
  demander(etat, 'consignes', { type: 'regler_consigne', consigne: { code: 'C5', active: true, parametres: { partOffertePourCent, serviceSiManque } } });
const pourMoi = (c: Course) => c.client === 'joueur';
function rienNeSePerd(etat: EtatPartie) {
  const b = partie.bilanMatiere(etat);
  expect(b.stockInitial + b.abattu + b.entre).toBe(b.enStock + b.consomme + b.sorti + b.perdu);
  const a = partie.bilanArgent(etat);
  const somme = (r: Record<string, number>) => Object.values(r).reduce((s, x) => s + x, 0);
  expect(somme(a.tresoreries) - somme(a.tresoreriesInitiales)).toBe(a.fluxExterieurs);
}

let arrivee: EtatPartie;
beforeAll(() => {
  arrivee = avancer(partie.modules(), partie.nouvellePartie(2), [], ARRIVEE, P).etat;
}, 120_000);

describe('acheter un camion (U-0027, D-0261)', () => {
  it('220 000 €, dont 132 000 € prêtés sur le camion : le crédit de départ suffit', () => {
    const { neuf } = partie.vueDeLaFlotte(arrivee);
    expect(neuf.prixCentimes).toBe(22_000_000);
    expect(neuf.pretMaximumCentimes).toBe(13_200_000);
    expect(partie.refusDeCamion(arrivee, { type: 'acheter_un_camion', pret: null })).toBe('tresorerie_insuffisante');
    const equipe = acheter(arrivee, { montant: neuf.pretMaximumCentimes, dureeAnnees: 5 });
    expect(caisse(equipe)).toBe(caisse(arrivee) - 22_000_000 + 13_200_000);
    expect(partie.valeurNette(equipe)).toBeGreaterThan(partie.valeurNette(arrivee) - 100_000);
    expect(noms(equipe)).toContain('camion_achete');
    rienNeSePerd(equipe);
  });

  it('son entretien se paie chaque mois, sa valeur comptable baisse', () => {
    const depart = acheter(enCaisse(arrivee, RICHE));
    const [neuf] = partie.vueDeLaFlotte(depart).camions;
    const plusTard = attendre(depart, 31);
    expect(caisse(plusTard)).toBe(caisse(depart) - neuf.entretienMensuelCentimes);
    expect(neuf.entretienMensuelCentimes).toBe(Math.round((22_000_000 * 0.1) / 12));
    expect(partie.vueDeLaFlotte(plusTard).camions[0].valeurComptableCentimes).toBeLessThan(neuf.valeurComptableCentimes);
  });

  it('revendu, il part à la moitié de sa valeur comptable (D-0326 P5)', () => {
    const depart = acheter(acheter(enCaisse(arrivee, RICHE)));
    const [premier] = partie.vueDeLaFlotte(depart).camions;
    const vendu = demander(depart, 'flotte_du_joueur', { type: 'revendre_un_camion', camion: premier.id });
    expect(Math.abs(caisse(vendu) - caisse(depart) - premier.reventeCentimes)).toBeLessThan(10_000);
    expect(Math.abs(premier.reventeCentimes - premier.valeurComptableCentimes / 2)).toBeLessThanOrEqual(1);
    expect(partie.vueDeLaFlotte(vendu).camions.map((c) => c.id)).toEqual([2]);
    expect(partie.vueDeLaFlotte(acheter(vendu)).camions.map((c) => c.id)).toEqual([2, 3]);
    expect(partie.refusDeCamion(vendu, { type: 'revendre_un_camion', camion: premier.id })).toBe('camion_inconnu');
    rienNeSePerd(vendu);
  });

  it('une demande illisible est refusée', () => {
    expect(lireCommandeDeCamion({ type: 'acheter_un_camion', pret: { montant: -1, dureeAnnees: 5 } })).toBeNull();
    expect(lireCommandeDeCamion({ type: 'autre' })).toBeNull();
    expect(lireCommandeDeCamion({ type: 'acheter_un_camion' })).toEqual({ type: 'acheter_un_camion', pret: null });
  });
});

describe('vendre des voyages (U-0047, consigne C5)', () => {
  let routier: EtatPartie;
  beforeAll(() => {
    routier = acheter(enCaisse(arrivee, RICHE));
  });

  it('sans la consigne, rien n\'est offert', () => {
    expect(flotte(attendre(routier, 21)).courses).toEqual([]);
  });

  it('toute la capacité offerte : des voyages au tarif du service, dont les deux tiers partent en frais', () => {
    // La période humide ferme des pistes (D-0330) : la vente commence plus tard, au début d'un mois,
    // car l'écran ne fait le bilan que du mois en cours et du précédent.
    const enMars = attendre(routier, 365 + 31 + 28 - routier.jourCourant);
    const etat = attendre(offrir(enMars, 100), 45);
    const { courses } = flotte(etat);
    expect(courses.length).toBeGreaterThan(10);
    expect(courses.some(pourMoi)).toBe(false);
    for (const { recette, cout } of courses) expect(Math.abs(cout - recette * 0.67)).toBeLessThanOrEqual(1);
    expect(noms(etat)).toContain('premier_voyage_vendu');
    rienNeSePerd(etat);

    const { bilans, clients } = partie.vueDeLaFlotte(etat);
    const recette = courses.reduce((s, c) => s + c.recette, 0);
    expect(bilans.reduce((s, b) => s + b.recetteCentimes, 0)).toBe(recette);
    expect(clients.reduce((s, c) => s + c.recetteCentimes, 0)).toBe(recette);
    const mouvements = partie.finances(etat).mois.flatMap((m) => m.mouvements);
    expect(mouvements.filter((m) => m.poste === 'vente_de_voyages').reduce((s, m) => s + m.montantCentimes, 0)).toBe(recette);
  });

  it('un camion ne fait jamais plus d\'une journée de route par jour, et se repose le week-end', () => {
    const { courses } = flotte(attendre(offrir(acheter(routier), 100), 120));
    const journees = new Map<string, number>();
    for (const c of courses) {
      expect(jourDeLaSemaine(c.jour, P)).toBeLessThan(5);
      journees.set(`${c.jour}:${c.camion}`, (journees.get(`${c.jour}:${c.camion}`) ?? 0) + c.journee);
    }
    for (const journee of journees.values()) expect(journee).toBeLessThanOrEqual(1 + 1e-9);
    expect(new Set(courses.map((c) => c.camion))).toEqual(new Set([1, 2]));
  });

  it('la part offerte se compte sur la semaine : un cinquième, c\'est un jour sur cinq', () => {
    // Deux mois plus tard, assez de bois attend un camion pour que la part offerte compte.
    const occupe = attendre(routier, 60);
    const parSemaine = (part: number) => {
      const semaines = new Map<number, number>();
      for (const { jour, journee } of flotte(attendre(offrir(occupe, part), 80)).courses) {
        const lundi = jour - jourDeLaSemaine(jour, P);
        semaines.set(lundi, (semaines.get(lundi) ?? 0) + journee);
      }
      return Math.max(0, ...semaines.values());
    };
    // Un lot part entier : le dernier peut dépasser la part, d'une journée au plus.
    expect(parSemaine(20)).toBeLessThan(1 + 1);
    expect(parSemaine(100)).toBeGreaterThan(parSemaine(20));
    expect(parSemaine(0)).toBe(0);
  });

  it('une semaine où chaque camion a vendu chaque jour ouvré remplit l\'objectif (D-0298)', () => {
    const lundi = arrivee.jourCourant + 7 - jourDeLaSemaine(arrivee.jourCourant, P);
    const cinqJours = Array.from({ length: 5 }, (_, i): Course => ({ jour: lundi + i, camion: 1, client: partie.monde().scieries[0].id, voyages: 1, journee: 1, recette: 100, cout: 67 }));
    const avec = (courses: Course[]) => {
      const etat = attendre(routier, lundi + 6 - routier.jourCourant);
      return attendre({ ...etat, modules: { ...etat.modules, flotte_du_joueur: { ...flotte(etat), courses } } }, 2);
    };
    expect(noms(avec(cinqJours))).toContain('semaine_de_voyages_remplie');
    expect(noms(avec(cinqJours.slice(1)))).not.toContain('semaine_de_voyages_remplie');
  });
});

describe('transporter ses propres bois (D-0259)', () => {
  let scieur: EtatPartie;
  beforeAll(() => {
    const riche = enCaisse(arrivee, RICHE);
    const { rang, aVendre } = partie.scieriesDuBassin(riche)[0];
    scieur = demander(riche, 'scierie_du_joueur', { type: 'offrir_pour_une_scierie', scierie: rang, prix: aVendre!.prixDemandeCentimes, pret: null, credit: false, scieurDeDepart: true });
    expect(noms(scieur)).toContain('scierie_achetee');
  });
  // Le plus long séjour au bord de la route, en jours.
  const attente = (etat: EtatPartie) =>
    Math.max(0, ...(etat.modules.stocks as EtatDesStocks).lots.filter((l) => l.proprietaire === 'joueur' && l.emplacement.type === 'bord_de_route').map((l) => etat.jourCourant - l.jourAbattage));

  it('ses camions servent d\'abord sa scierie, aux seuls frais de route', () => {
    const etat = attendre(acheter(scieur), 120);
    const { courses } = flotte(etat);
    expect(courses.length).toBeGreaterThan(5);
    expect(courses.every((c) => pourMoi(c) && c.recette === 0 && c.cout > 0)).toBe(true);
    rienNeSePerd(etat);
  });

  it('tout offert et sans le service, ses bois attendent au bord de la route', () => {
    // La consigne d'abord : le camion roule dès le jour de l'achat.
    const sansService = attendre(acheter(offrir(scieur, 100, 'non')), 90);
    const avecService = attendre(acheter(offrir(scieur, 100, 'oui')), 90);
    expect(flotte(sansService).courses.some(pourMoi)).toBe(false);
    expect(attente(sansService)).toBeGreaterThan(attente(avecService));
    rienNeSePerd(sansService);
  });
});
