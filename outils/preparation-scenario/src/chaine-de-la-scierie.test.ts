// La chaîne d'approvisionnement d'une scierie du joueur (U-0142, D-0160 S3, D-0159). Tests du développeur,
// sur un petit bassin.

import { beforeAll, describe, expect, it } from 'vitest';
import { depuisM3, versM3 } from '../../../noyau/src/foret/grandeurs';
import { avancer, type CommandeDatee, type EtatPartie } from '../../../noyau/src/ordonnanceur/ordonnanceur';
import type { CommandeDeSciages } from '../../../noyau/src/partie-assemblee/carnet-de-commandes';
import { CARNET_VIDE } from '../../../noyau/src/partie-assemblee/carnet-de-commandes';
import type { EtatDesContratsDAppro } from '../../../noyau/src/partie-assemblee/contrats-d-appro';
import type { EtatDeLEconomie } from '../../../noyau/src/partie-assemblee/ordres';
import { assemblerLaPartie } from '../../../noyau/src/partie-assemblee/partie-assemblee';
import type { EtatDesScieries } from '../../../noyau/src/partie-assemblee/sciage';
import type { EtatDesStocks, LotDeBois } from '../../../noyau/src/partie-assemblee/stocks-et-transport';
import { jourDeLaSemaine } from '../../../noyau/src/temps/calendrier';
import { PARAMETRES_DU_JEU } from '../../../tests/commun/parametres-du-jeu';
import { bassinDEssai, parametresComplets } from './bassin-d-essai';

const DEPART = 60;
const SCIERIE = 0;
const P = parametresComplets(PARAMETRES_DU_JEU);
const bassin = bassinDEssai(PARAMETRES_DU_JEU, 'nouvelle_aquitaine', 25_000);
const partie = assemblerLaPartie(() => bassin, P);

const changer = <M extends object>(etat: EtatPartie, module: string, nouveau: Partial<M>): EtatPartie => ({ ...etat, modules: { ...etat.modules, [module]: { ...(etat.modules[module] as M), ...nouveau } } });
const attendre = (etat: EtatPartie, jours: number) => avancer(partie.modules(), etat, [], etat.jourCourant + jours, P).etat;
const demander = (etat: EtatPartie, module: string, commande: object) =>
  avancer(partie.modules(), etat, [{ ...commande, module, id: 1, acteur: 'joueur', jourDeJeu: etat.jourCourant } as unknown as CommandeDatee], etat.jourCourant + 1, P).etat;
const maScierie = (etat: EtatPartie) => partie.mesScieries(etat)[0];
const chaine = (etat: EtatPartie) => maScierie(etat).chaine;
const etage = (etat: EtatPartie, nom: string) => chaine(etat).etages.find((e) => e.nom === nom)!;
const stocks = (etat: EtatPartie) => etat.modules.stocks as EtatDesStocks;

let neuve: EtatPartie;
let parMois: number;
let parJour: number;
beforeAll(() => {
  const etat = attendre(partie.nouvellePartie(3), DEPART);
  const economie = etat.modules.economie as EtatDeLEconomie;
  const joueur = partie.monde().rangsDesComptes.get('joueur')!;
  const riche = changer<EtatDeLEconomie>(etat, 'economie', { fluxExterieurs: economie.fluxExterieurs + 10_000_000_000 - economie.soldes[joueur], soldes: economie.soldes.map((s, r) => (r === joueur ? 10_000_000_000 : s)) });
  const { prixDemandeCentimes: prix } = partie.scieriesDuBassin(riche)[SCIERIE].aVendre!;
  const achetee = demander(riche, 'scierie_du_joueur', { type: 'offrir_pour_une_scierie', scierie: SCIERIE, prix, pret: null, credit: false, scieurDeDepart: false });
  // Ni achat ni contrat : seul compte le bois posé par l'essai.
  const seule = demander(achetee, 'consignes', { type: 'regler_consigne', scierie: SCIERIE, consigne: { code: 'C2', active: true, parametres: { lignes: [] } } });
  neuve = changer<EtatDesContratsDAppro>(seule, 'contrats_d_appro', { contrats: [] });
  while (jourDeLaSemaine(neuve.jourCourant, P) !== 0) neuve = attendre(neuve, 1);
  parJour = maScierie(neuve).reglages.capaciteM3ParJour;
  parMois = parJour * 20;
}, 60_000);

// Des grumes d'une essence que la scierie scie, en lots d'un camion.
function avecDuBois(etat: EtatPartie, lieu: 'parc' | 'bord_de_route', m3: number, diametreCm = 40): EtatPartie {
  const { lots, prochainLot, stockInitial } = stocks(etat);
  const { essences } = partie.monde();
  const modele = lots.find((l) => l.unite >= 0 && essences[l.essence].scie !== undefined)!;
  const LOT_M3 = 25;
  const nouveaux = Array.from({ length: Math.ceil(m3 / LOT_M3) }, (_, n): LotDeBois => ({
    id: prochainLot + n, unite: modele.unite, essence: modele.essence, qualite: modele.qualite, qualiteALAbattage: modele.qualiteALAbattage, degats: modele.degats, attaque: false, sec: false, proprietaire: 'joueur', volume: depuisM3(Math.min(LOT_M3, m3 - n * LOT_M3)), jourAbattage: etat.jourCourant, diametreCm, emplacement: lieu === 'parc' ? { type: 'stock_entree', scierie: SCIERIE } : { type: 'bord_de_route', parcelle: modele.unite },
  }));
  const autres = lots.filter((l) => l.proprietaire !== 'joueur');
  return changer<EtatDesStocks>(etat, 'stocks', { lots: [...autres, ...nouveaux], prochainLot: prochainLot + nouveaux.length, stockInitial: stockInitial + depuisM3(m3) });
}

describe('les étages (D-0160 S3)', () => {
  it('chacun a son volume, et le temps que la ligne met à le scier à pleine cadence', () => {
    const etat = avecDuBois(neuve, 'parc', parJour * 2);
    expect(chaine(etat).etages.map((e) => e.nom)).toEqual(['sur_pied', 'bord_de_route', 'depot', 'parc', 'sciages_verts', 'sciages_secs']);
    expect(etage(etat, 'parc').joursDeSciage).toBeCloseTo(2, 3);
    expect(etage(etat, 'parc').volumeM3).toBeCloseTo(maScierie(etat).flux.auParcM3, 9);
    expect(etage(etat, 'bord_de_route').volumeM3).toBe(0);
  });

  it('les sciages se séparent en verts et en secs ; une commande dit ce qui lui manque', () => {
    const { essences } = partie.monde();
    const [essence, qualite] = Object.entries(essences).flatMap(([e, { scie }]) => (['Q1', 'Q2', 'Q3'] as const).filter((q) => scie?.seVendSec[q]).map((q) => [e, q] as const))[0];
    const tas = { essence, qualite, certifie: false };
    const commande: CommandeDeSciages = { id: 1, famille: essences[essence].scie!.familles[qualite], essence, certifie: false, volumeM3: 30, prixM3: 20_000, proposeeLe: neuve.jourCourant, echeance: neuve.jourCourant + 1, pretM3: 12 };
    const carnet = { ...CARNET_VIDE, stock: [{ ...tas, volumeM3: 5 }], enSechage: [{ ...tas, volumeM3: 7, sortLe: neuve.jourCourant + 20 }], acceptees: [commande] };
    const etat = changer<EtatDesScieries>(neuve, 'scierie', { carnets: { [SCIERIE]: carnet } });
    expect(etage(etat, 'sciages_verts').volumeM3).toBe(7);
    expect(etage(etat, 'sciages_secs').volumeM3).toBe(17);
    expect(chaine(etat).commandes).toMatchObject({ nombre: 1, aScierM3: 18, menacees: 1 });
    expect(chaine(etat).commandes.joursDeSciage).toBeGreaterThan(0);
  });
});

describe('le parc à grumes (U-0028)', () => {
  const box = (etat: EtatPartie, classe: string) => chaine(etat).boxes.find((b) => b.classe === classe)!;
  const auBord = (etat: EtatPartie, diametreCm: number) => stocks(etat).lots.filter((l) => l.proprietaire === 'joueur' && l.emplacement.type === 'bord_de_route' && l.diametreCm === diametreCm).length;
  // Un box de 40 cm plein, et de quoi le garder plein quelques jours.
  const avecUnBoxPlein = () => avecDuBois(neuve, 'parc', box(neuve, '40').capaciteM3 + chaine(neuve).stockEntree.capaciteM3 * 0.8);
  const ajouterAuBord = (etat: EtatPartie, diametresCm: number[]) => {
    const [modele] = stocks(avecDuBois(neuve, 'bord_de_route', 25)).lots.slice(-1);
    const { lots, prochainLot, stockInitial } = stocks(etat);
    return changer<EtatDesStocks>(etat, 'stocks', { lots: [...lots, ...diametresCm.map((diametreCm, n) => ({ ...modele, id: prochainLot + n, diametreCm }))], prochainLot: prochainLot + diametresCm.length, stockInitial: stockInitial + modele.volume * diametresCm.length });
  };

  it('un stock d’entrée et un box par diamètre, qui se partagent la capacité du parc', () => {
    const { stockEntree, boxes } = chaine(neuve);
    expect(new Set(boxes.map((b) => b.classe)).size).toBe(boxes.length);
    expect(stockEntree.capaciteM3).toBeGreaterThan(0);
    expect(Math.abs(stockEntree.capaciteM3 + boxes.reduce((s, b) => s + b.capaciteM3, 0) - maScierie(neuve).parc.capaciteM3)).toBeLessThan(boxes.length + 5);
  });

  it('chaque grume va dans son box ; le trop-plein reste à l’entrée', () => {
    const peu = avecDuBois(neuve, 'parc', 25);
    expect(box(peu, '40').volumeM3).toBeCloseTo(25, 6);
    expect(chaine(peu).stockEntree.volumeM3).toBe(0);
    const trop = avecUnBoxPlein();
    expect(box(trop, '40').volumeM3).toBeCloseTo(box(trop, '40').capaciteM3, 6);
    expect(chaine(trop).stockEntree.volumeM3).toBeCloseTo(chaine(trop).stockEntree.capaciteM3 * 0.8, 2);
  });

  it('un camion ne décharge pas si le box de son bois est plein ; un autre diamètre entre', () => {
    let etat = ajouterAuBord(avecUnBoxPlein(), [40, 50]);
    expect(box(etat, '40').bloqueM3).toBeCloseTo(25, 6);
    expect(box(etat, '50').bloqueM3).toBe(0);
    for (let jour = 0; jour < 3 && auBord(etat, 50) > 0; jour++) etat = attendre(etat, 1);
    expect(auBord(etat, 50)).toBe(0);
    expect(auBord(etat, 40)).toBe(1);
  });

  it('un bois de diamètre inconnu se répartit entre les boxes', () => {
    const etat = avecDuBois(neuve, 'parc', 100);
    const inconnu = changer<EtatDesStocks>(etat, 'stocks', { lots: stocks(etat).lots.map(({ diametreCm, ...l }) => (l.proprietaire === 'joueur' || diametreCm === undefined ? l : { ...l, diametreCm })) });
    expect(chaine(inconnu).diametreInconnuM3).toBeCloseTo(100, 6);
    expect(chaine(inconnu).boxes.filter((b) => b.volumeM3 > 0).length).toBeGreaterThan(1);
  });
});

describe('ce qui la menace', () => {
  it('sans bois, elle manque dès cette semaine ; avec un mois au parc et à la route, plus tard', () => {
    expect(chaine(neuve).ruptureLe).toMatchObject({ dansSemaines: 0 });
    const auParcM3 = Math.min(parMois / 2, maScierie(neuve).parc.capaciteM3);
    const garnie = avecDuBois(neuve, 'parc', auParcM3);
    const { ruptureLe, semaines } = chaine(garnie);
    expect(semaines).toHaveLength(13);
    // Le lundi est déjà joué : il reste quatre jours de sciage cette semaine.
    expect(semaines[0].besoinM3).toBeCloseTo(parJour * 4, 6);
    expect(semaines.reduce((s, x) => s + x.possibleM3, 0)).toBeCloseTo(auParcM3, 2);
    expect(ruptureLe!.dansSemaines).toBe(Math.floor((auParcM3 / parJour - 4) / 5 + 1e-6) + 1);
    expect(ruptureLe!.du).toBe(neuve.jourCourant - jourDeLaSemaine(neuve.jourCourant, P) + ruptureLe!.dansSemaines * 7);
  });

  it('le parc est saturé quand aucun lot qui attend ne peut entrer', () => {
    const { capaciteM3 } = maScierie(neuve).parc;
    const plein = avecDuBois(neuve, 'parc', capaciteM3);
    expect(chaine(plein).parcSature).toBe(false);
    const [auBord] = stocks(avecDuBois(neuve, 'bord_de_route', 25)).lots.slice(-1);
    const etat = changer<EtatDesStocks>(plein, 'stocks', { lots: [...stocks(plein).lots, { ...auBord, id: stocks(plein).prochainLot }] });
    expect(chaine(etat).parcSature).toBe(true);
    expect(chaine(etat).camions.voyagesAFaire).toBeGreaterThan(0);
  });
});

describe('le transport, prévu et livré (D-0159)', () => {
  it('chaque semaine garde ce que le parc attendait le lundi et ce qui est arrivé', () => {
    const debut = attendre(avecDuBois(attendre(neuve, 5), 'bord_de_route', 75), 9);
    const { livraisons } = chaine(debut);
    const semaines = livraisons.map((l) => l.du);
    expect(semaines.every((du) => jourDeLaSemaine(du, P) === 0)).toBe(true);
    expect(new Set(semaines).size).toBe(semaines.length);
    const arrive = livraisons.reduce((s, l) => s + l.recuM3, 0);
    const attend = versM3(stocks(debut).lots.filter((l) => l.proprietaire === 'joueur' && l.emplacement.type === 'bord_de_route').reduce((s, l) => s + l.volume, 0));
    expect(arrive + attend).toBeCloseTo(75, 1);
    expect(Math.max(...livraisons.map((l) => l.prevuM3))).toBeGreaterThan(0);
  });

  it('des camions qui livrent mal avancent la rupture', () => {
    const etat = avecDuBois(neuve, 'bord_de_route', parMois);
    const lundi = neuve.jourCourant - jourDeLaSemaine(neuve.jourCourant, P);
    const avecLeurPasse = (recu: number) => changer<EtatDesStocks>(etat, 'stocks', { livraisons: { [SCIERIE]: [{ lundi: lundi - 7, prevu: 1_000_000, recu }, { lundi, prevu: 0, recu: 0 }] } });
    expect(chaine(avecLeurPasse(200_000)).ruptureLe!.dansSemaines).toBeLessThan(chaine(avecLeurPasse(1_000_000)).ruptureLe!.dansSemaines);
  });
});
