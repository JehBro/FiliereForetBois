// Le plan de production d'une scierie du joueur, semaine par semaine (U-0141, D-0160 S2 et S7). Tests du
// développeur, sur un petit bassin.

import { beforeAll, describe, expect, it } from 'vitest';
import { depuisM3 } from '../../../noyau/src/foret/grandeurs';
import { avancer, type CommandeDatee, type EtatPartie } from '../../../noyau/src/ordonnanceur/ordonnanceur';
import type { EtatDesContratsDAppro } from '../../../noyau/src/partie-assemblee/contrats-d-appro';
import type { EtatDeLEconomie } from '../../../noyau/src/partie-assemblee/ordres';
import { assemblerLaPartie } from '../../../noyau/src/partie-assemblee/partie-assemblee';
import { cleDeLaSorte, lireOrdreDeProduction, sorteDuLot, type LigneDuPlan, type OrdreDeProduction } from '../../../noyau/src/partie-assemblee/plan-de-production';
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
const demander = (etat: EtatPartie, module: string, ...commandes: object[]) =>
  avancer(partie.modules(), etat, commandes.map((c, id) => ({ ...c, module, id: id + 1, acteur: 'joueur', jourDeJeu: etat.jourCourant }) as unknown as CommandeDatee), etat.jourCourant + 1, P).etat;
const maScierie = (etat: EtatPartie) => partie.mesScieries(etat)[0];
const stocks = (etat: EtatPartie) => etat.modules.stocks as EtatDesStocks;
const somme = <T>(liste: T[], valeur: (x: T) => number) => liste.reduce((s, x) => s + valeur(x), 0);

// Un lundi pas encore joué. Ni achat, ni contrat : seul compte le bois posé par l'essai, en deux diamètres.
let lundi: EtatPartie;
let sortes: LigneDuPlan[];
let semaineM3: number;
beforeAll(() => {
  const etat = attendre(partie.nouvellePartie(3), DEPART);
  const economie = etat.modules.economie as EtatDeLEconomie;
  const joueur = partie.monde().rangsDesComptes.get('joueur')!;
  const riche = changer<EtatDeLEconomie>(etat, 'economie', { fluxExterieurs: economie.fluxExterieurs + 10_000_000_000 - economie.soldes[joueur], soldes: economie.soldes.map((s, r) => (r === joueur ? 10_000_000_000 : s)) });
  const { prixDemandeCentimes: prix } = partie.scieriesDuBassin(riche)[SCIERIE].aVendre!;
  const achetee = demander(riche, 'scierie_du_joueur', { type: 'offrir_pour_une_scierie', scierie: SCIERIE, prix, pret: null, credit: false, scieurDeDepart: false });
  const seule = demander(achetee, 'consignes', { type: 'regler_consigne', scierie: SCIERIE, consigne: { code: 'C2', active: true, parametres: { lignes: [] } } });
  lundi = changer<EtatDesContratsDAppro>(seule, 'contrats_d_appro', { contrats: [] });
  while (jourDeLaSemaine(lundi.jourCourant, P) !== 0) lundi = attendre(lundi, 1);
  semaineM3 = maScierie(lundi).reglages.capaciteM3ParJour * 5;

  const { lots, prochainLot, stockInitial } = stocks(lundi);
  const { essences } = partie.monde();
  const modele = lots.find((l) => l.unite >= 0 && essences[l.essence].scie !== undefined)!;
  const poser = (rang: number, diametreCm: number, jourAbattage: number): LotDeBois => ({ id: prochainLot + rang, unite: modele.unite, essence: modele.essence, qualite: modele.qualite, qualiteALAbattage: modele.qualiteALAbattage, degats: modele.degats, attaque: false, sec: false, proprietaire: 'joueur', volume: depuisM3(semaineM3 * 0.8), jourAbattage, diametreCm, emplacement: { type: 'stock_entree', scierie: SCIERIE } });
  const poses = [poser(0, 40, lundi.jourCourant - 2), poser(1, 20, lundi.jourCourant - 1)];
  sortes = poses.map((l) => ({ ...sorteDuLot(l, partie.monde()), volumeM3: 0 }));
  lundi = changer<EtatDesStocks>(lundi, 'stocks', { lots: [...lots.filter((l) => l.proprietaire !== 'joueur'), ...poses], prochainLot: prochainLot + 2, stockInitial: stockInitial + somme(poses, (l) => l.volume) });
}, 60_000);

const fixer = (lignes: LigneDuPlan[] | null, du = lundi.jourCourant): OrdreDeProduction => ({ type: 'planifier_la_production', scierie: SCIERIE, lundi: du, lignes });
const ligne = (rang: number, volumeM3: number) => ({ ...sortes[rang], volumeM3 });
// Ce qui a quitté le parc, par sorte.
const scies = (etat: EtatPartie) => sortes.map((s) => semaineM3 * 0.8 - somme(maScierie(etat).plan.bois.filter((b) => cleDeLaSorte(b) === cleDeLaSorte(s)), (b) => b.auParcM3));

describe('fixer sa semaine', () => {
  it('sans rien régler, la ligne scie le plus vieux bois d’abord', () => {
    expect(maScierie(lundi).plan.niveau).toBe('automatique');
    const [vieux, jeune] = scies(attendre(lundi, 2));
    expect(vieux).toBeGreaterThan(0);
    expect(jeune).toBe(0);
  });

  it('elle scie ce que le joueur a fixé, à l’écart de la semaine près, et rien d’autre', () => {
    const fixee = demander(lundi, 'plans', { type: 'choisir_le_niveau_du_plan', scierie: SCIERIE, niveau: 'manuel' }, fixer([ligne(1, semaineM3 / 2)]));
    const fin = attendre(fixee, 5);
    const [vieux, jeune] = scies(fin);
    expect(vieux).toBe(0);
    const variabilite = P.valeurs.variabilite_debit_semaine as number;
    expect(Math.abs(jeune / (semaineM3 / 2) - 1)).toBeLessThan(variabilite * 4);
    const { niveau, realise } = maScierie(fin).plan;
    expect(niveau).toBe('manuel');
    expect(realise[0].du).toBe(lundi.jourCourant);
    expect(realise[0].lignes[0].volumeM3).toBe(semaineM3 / 2);
    expect(realise[0].lignes[0].scieM3).toBeCloseTo(jeune, 6);
    const bilan = partie.bilanMatiere(fin);
    expect(bilan.stockInitial + bilan.abattu + bilan.entre).toBe(bilan.enStock + bilan.consomme + bilan.sorti + bilan.perdu);
  });

  it('une semaine vide arrête la ligne ; la suivante, pas fixée, reprend en automatique', () => {
    const fixee = demander(lundi, 'plans', fixer([]));
    expect(scies(attendre(fixee, 6))).toEqual([0, 0]);
    expect(scies(attendre(fixee, 9))[0]).toBeGreaterThan(0);
  });

  it('un bois arrivé en retard se rattrape, dans la limite d’un jour de sciage par jour', () => {
    const { lots } = stocks(lundi);
    const enRoute = changer<EtatDesStocks>(lundi, 'stocks', { lots: lots.filter((l) => l.diametreCm !== 20 || l.proprietaire !== 'joueur') });
    const mercredi = attendre(demander(enRoute, 'plans', fixer([ligne(1, semaineM3 * 0.6)])), 1);
    const arrive = changer<EtatDesStocks>(mercredi, 'stocks', { lots: [...stocks(mercredi).lots, lots.find((l) => l.diametreCm === 20 && l.proprietaire === 'joueur')!] });
    const parJour = semaineM3 / 5;
    const jeudi = scies(attendre(arrive, 1))[1];
    expect(jeudi).toBeGreaterThan(parJour * 0.8);
    expect(jeudi).toBeLessThan(parJour * 1.2);
    expect(scies(attendre(arrive, 3))[1]).toBeGreaterThan(semaineM3 * 0.5);
  });

  it('repasser en automatique oublie les semaines fixées', () => {
    const fixee = demander(lundi, 'plans', fixer([ligne(1, 10)], lundi.jourCourant + 7));
    expect(maScierie(fixee).plan.semaines[0].lignes).toHaveLength(1);
    const { semaines } = maScierie(demander(fixee, 'plans', { type: 'choisir_le_niveau_du_plan', scierie: SCIERIE, niveau: 'automatique' })).plan;
    expect(semaines.every((s) => s.lignes === null)).toBe(true);
  });
});

describe('ce que le jeu propose et refuse', () => {
  it('assisté : la proposition remplit la ligne avec le plus vieux bois, puis la semaine d’après prend la suite', () => {
    const [premiere, deuxieme, ...suite] = maScierie(lundi).plan.semaines;
    expect(premiere.proposition.map(cleDeLaSorte)).toEqual(sortes.map(cleDeLaSorte));
    expect(somme(premiere.proposition, (l) => l.volumeM3)).toBeCloseTo(semaineM3, 3);
    expect(somme([premiere, deuxieme, ...suite].flatMap((s) => s.proposition), (l) => l.volumeM3)).toBeCloseTo(semaineM3 * 1.6, 2);
  });

  it('une semaine commencée, trop remplie, trop loin ou pleine de bois inconnu', () => {
    const refus = (ordre: OrdreDeProduction) => partie.refusDePlan(lundi, ordre);
    const jour = lundi.jourCourant;
    expect(refus(fixer([ligne(0, semaineM3)]))).toBeNull();
    expect(refus(fixer([ligne(0, semaineM3), ligne(1, 2)]))).toBe('plan_trop_grand');
    expect(refus(fixer([], jour - 7))).toBe('semaine_commencee');
    expect(refus(fixer([], jour + 1))).toBe('commande_refusee');
    expect(refus(fixer([], jour + 70))).toBe('commande_refusee');
    expect(refus(fixer([{ ...ligne(0, 1), essence: 'toString' }]))).toBe('commande_refusee');
    expect(refus(fixer([ligne(0, 1), ligne(0, 1)]))).toBe('commande_refusee');
    expect(refus({ ...fixer([]), scierie: 1 })).toBe('scierie_inconnue');
  });

  it('une demande illisible se rejette à la réception', () => {
    expect(lireOrdreDeProduction(fixer([ligne(0, 5)]))).toEqual(fixer([ligne(0, 5)]));
    expect(lireOrdreDeProduction({ ...fixer([]), lignes: [{ ...ligne(0, -5) }] })).toBeNull();
    expect(lireOrdreDeProduction({ type: 'choisir_le_niveau_du_plan', scierie: SCIERIE, niveau: 'parfait' })).toBeNull();
  });
});
