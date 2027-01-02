// Les prévisions de ventes, de bois pour ses scieries et de transports (U-0129 à U-0131, D-0155, D-0156,
// D-0171 F1). Tests du développeur, sur un petit bassin.

import { beforeAll, describe, expect, it } from 'vitest';
import { versM3 } from '../../../noyau/src/foret/grandeurs';
import { avancer, type CommandeDatee, type EtatPartie } from '../../../noyau/src/ordonnanceur/ordonnanceur';
import type { EtatDeLExploitation } from '../../../noyau/src/partie-assemblee/chantiers';
import type { Contrat, EtatDesContratsDAppro } from '../../../noyau/src/partie-assemblee/contrats-d-appro';
import type { EtatDuMarche } from '../../../noyau/src/partie-assemblee/marche-du-bois';
import type { EtatDeLEconomie } from '../../../noyau/src/partie-assemblee/ordres';
import { assemblerLaPartie } from '../../../noyau/src/partie-assemblee/partie-assemblee';
import type { EtatDuPlan } from '../../../noyau/src/partie-assemblee/plan-de-gestion';
import type { EtatDesForets } from '../../../noyau/src/partie-assemblee/proprietes';
import { creerSecteurs } from '../../../noyau/src/partie-assemblee/secteurs';
import type { EtatDesStocks } from '../../../noyau/src/partie-assemblee/stocks-et-transport';
import { moisPlusTard, premierJourDuMois } from '../../../noyau/src/temps/calendrier';
import { PARAMETRES_DU_JEU } from '../../../tests/commun/parametres-du-jeu';
import { bassinDEssai, parametresComplets } from './bassin-d-essai';

const DEPART = 200;
const SCIERIE = 0;
const P = parametresComplets(PARAMETRES_DU_JEU);
const bassin = bassinDEssai(PARAMETRES_DU_JEU, 'nouvelle_aquitaine', 25_000);
const partie = assemblerLaPartie(() => bassin, P);

const changer = <M extends object>(etat: EtatPartie, module: string, nouveau: Partial<M>): EtatPartie => ({ ...etat, modules: { ...etat.modules, [module]: { ...(etat.modules[module] as M), ...nouveau } } });
const demander = (etat: EtatPartie, module: string, commande: object) =>
  avancer(partie.modules(), etat, [{ ...commande, module, id: 1, acteur: 'joueur', jourDeJeu: etat.jourCourant } as unknown as CommandeDatee], etat.jourCourant + 1, P).etat;
const marche = (etat: EtatPartie) => etat.modules.marche as EtatDuMarche;
const somme = <T>(liste: T[], valeur: (x: T) => number) => liste.reduce((s, x) => s + valeur(x), 0);

// Le rythme des ventes dépend des valeurs privées : on avance jusqu'à trouver ce qu'on cherche.
const ATTENTE_MAX = 200;
function avancerJusqua(etat: EtatPartie, convient: (e: EtatPartie) => boolean): EtatPartie {
  for (let e = etat; e.jourCourant < etat.jourCourant + ATTENTE_MAX; e = avancer(partie.modules(), e, [], e.jourCourant + 1, P).etat) if (convient(e)) return e;
  throw new Error('rien ne convient dans les jours qui suivent');
}

let depart: EtatPartie;
let scieur: EtatPartie;
beforeAll(() => {
  const etat = avancer(partie.modules(), partie.nouvellePartie(3), [], DEPART, P).etat;
  const economie = etat.modules.economie as EtatDeLEconomie;
  const joueur = partie.monde().rangsDesComptes.get('joueur')!;
  depart = changer<EtatDeLEconomie>(etat, 'economie', { fluxExterieurs: economie.fluxExterieurs + 10_000_000_000 - economie.soldes[joueur], soldes: economie.soldes.map((s, r) => (r === joueur ? 10_000_000_000 : s)) });
  const { prixDemandeCentimes: prix } = partie.scieriesDuBassin(depart)[SCIERIE].aVendre!;
  scieur = demander(depart, 'scierie_du_joueur', { type: 'offrir_pour_une_scierie', scierie: SCIERIE, prix, pret: null, credit: false, scieurDeDepart: false });
}, 60_000);

describe('les ventes des douze prochains mois (U-0129)', () => {
  it('le même jour, la prévision ne change pas d’une lecture à l’autre, ni d’une machine à l’autre', () => {
    const lue = partie.vueDesPrevisions(depart);
    expect(partie.vueDesPrevisions(depart)).toEqual(lue);
    expect(assemblerLaPartie(() => bassin, P).vueDesPrevisions(depart)).toEqual(lue);
    expect(lue.ventes.mois).toHaveLength(12);
    expect(lue.ventes.mois[0]).toBe(premierJourDuMois(DEPART));
  });

  it('le catalogue est repris tel qu’il est publié ; le reste s’estime', () => {
    // Sans mois mesuré, tout lot présenté compte (D-0393, précision).
    const { bois } = partie.vueDesPrevisions(changer<EtatDuMarche>(depart, 'marche', { seances: undefined, attente: undefined })).ventes;
    const publie = somme(marche(depart).lots.filter((l) => l.enVenteDepuis !== null), (l) => versM3(l.volumeAnnonce));
    const auCatalogue = bois.filter((b) => b.auCatalogue);
    // Arrondi au mètre cube près par ligne.
    expect(Math.abs(somme(auCatalogue, (b) => b.aScierM3 + b.industrieM3) - publie)).toBeLessThan(auCatalogue.length + 1);
    const estimes = bois.filter((b) => !b.auCatalogue);
    expect(new Set(estimes.map((b) => b.mois)).size).toBeGreaterThan(10);
    expect(Math.max(...bois.map((b) => b.mois))).toBe(11);
  });

  it('une fois les séances mesurées, seule compte la part des lots qui trouve preneur (D-0393 P2)', () => {
    const mois = (venduM3: number) => ({ seances: { passes: [{ presenteM3: 100, venduM3 }], enCours: { presenteM3: 0, venduM3: 0 } }, attente: { passes: [{ enAttenteAuDebutM3: 100, partiDansLeMoisM3: 0, retireDansLeMoisM3: 100 }], lots: [], volume: 0 } });
    const enSeance = marche(depart).lots.filter((l) => l.enVenteDepuis !== null && l.enSeance && l.seancesPassees === 0);
    const attendu = (etat: EtatPartie) => somme(partie.vueDesPrevisions(etat).ventes.bois.filter((b) => b.auCatalogue), (b) => b.aScierM3 + b.industrieM3);
    const presente = somme(enSeance, (l) => versM3(l.volumeAnnonce));
    expect(presente).toBeGreaterThan(0);
    // L'invendu est retiré, et le bois déjà en attente ne part pas : seule reste la séance.
    for (const part of [40, 80]) expect(attendu(changer<EtatDuMarche>(depart, 'marche', mois(part))) / presente).toBeCloseTo(part / 100, 1);
  });

  it('le diamètre partage le bois à scier, sans rien ajouter', () => {
    for (const b of partie.vueDesPrevisions(depart).ventes.bois.filter((x) => x.aScierM3 > 500)) {
      expect(Math.abs(somme(Object.values(b.parClasseM3), (v) => v) / b.aScierM3 - 1)).toBeLessThan(0.02);
    }
  });

  it('l’écart d’une estimation dépend de la partie, pas celui du catalogue', () => {
    const [ici, ailleurs] = [depart, { ...depart, graine: depart.graine + 1 }].map((e) => partie.vueDesPrevisions(e).ventes.bois);
    const garder = (bois: typeof ici, auCatalogue: boolean) => bois.filter((b) => b.auCatalogue === auCatalogue);
    expect(garder(ailleurs, true)).toEqual(garder(ici, true));
    expect(garder(ailleurs, false)).not.toEqual(garder(ici, false));
  });

  it('mes coupes sont exactes, hors de l’estimation : en vente, en attente, au plan', () => {
    const occupees = new Set([...marche(depart).lots, ...marche(depart).retires].map((l) => l.unite));
    const { unites } = partie.monde();
    const aMoi = (rangs: number[]) => changer<EtatDesForets>(depart, 'forets', { acquises: Object.fromEntries(rangs.map((u) => [u, 'joueur'])), achetees: Object.fromEntries(rangs.map((u) => [u, { jour: DEPART, prix: 1_000_000, erreur: 1 }])) });
    const finale = (rang: number) => partie.vueDeLaParcelle(aMoi([rang]), rang).coupes.find((c) => c.sorte === 'finale');
    // Un échantillon suffit : chaque fiche de parcelle demande du calcul.
    const libres = unites.flatMap((u, rang) => (rang % 20 === 0 && u.exploitable && !occupees.has(rang) && finale(rang) !== undefined ? [rang] : []));
    const [permise, auPlan] = libres.filter((rang) => finale(rang)!.autorisationMois === 0);
    const aAutoriser = libres.find((rang) => finale(rang)!.autorisationMois > 0)!;
    const plan: EtatDuPlan = { enVigueur: { agreeLe: DEPART, finLe: DEPART + 5_000, coupes: [{ unite: auPlan, sorte: 'finale', annee: 2 }, { unite: permise, sorte: 'finale', annee: 9 }] }, enInstruction: null };
    const vendre = (unite: number) => ({ type: 'vendre_une_coupe', unite, coupe: 'finale', enSeance: unite === aAutoriser, prixMinimum: 9_000_000_000 });
    // Les trois ensemble dépassent la surface où un plan devient obligatoire : la première se vend avant d'acheter les autres.
    const { acquises, achetees } = aMoi([permise, aAutoriser, auPlan]).modules.forets as EtatDesForets;
    const premiere = demander(aMoi([permise]), 'forets', vendre(permise));
    const enVente = changer<EtatDesForets>(demander(changer<EtatDesForets>(premiere, 'forets', { acquises, achetees }), 'forets', vendre(aAutoriser)), 'forets', { plan });
    const { mesCoupes } = partie.vueDesPrevisions(enVente).ventes;
    expect(Object.fromEntries(mesCoupes.map(({ unite, etat }) => [unite, etat]))).toEqual({ [permise]: 'en_vente', [aAutoriser]: 'attend_l_autorisation', [auPlan]: 'au_plan' });
    const par = new Map(mesCoupes.map((c) => [c.unite, c]));
    expect(par.get(permise)).toMatchObject({ le: null });
    expect(par.get(permise)!.volumeM3).toBeCloseTo(versM3(somme(marche(enVente).lots.filter((l) => l.unite === permise), (l) => l.volumeAnnonce)), 9);
    expect(par.get(aAutoriser)!.le).toBeGreaterThan(enVente.jourCourant + 100);
    // Pas d'expertise : pas de volume (U-0052).
    expect(par.get(auPlan)).toMatchObject({ le: 365, volumeM3: null });
  });
});

describe('le bois d’une scierie du joueur (U-0131)', () => {
  const contrat = (change: Partial<Contrat> = {}): Contrat => ({ id: 1, vendeur: 'une_foret', scierie: SCIERIE, essence: 'chene_rouvre', volumeAnnuelM3: 1_200, dureeAns: 1, signeLe: DEPART, annees: 0, livreM3: 200, prix: {} as Contrat['prix'], ...change });
  const avec = (contrats: Contrat[]) => partie.vueDesPrevisions(changer<EtatDesContratsDAppro>(scieur, 'contrats_d_appro', { contrats })).scieries[0];

  it('sans scierie, rien ; avec une, son besoin, son parc et son budget', () => {
    expect(partie.vueDesPrevisions(depart).scieries).toEqual([]);
    const { scieries, budgetCentimes } = partie.vueDesPrevisions(scieur);
    expect(scieries).toHaveLength(1);
    const auParc = somme((scieur.modules.stocks as EtatDesStocks).lots.filter((l) => l.emplacement.type === 'stock_entree' && l.proprietaire === 'joueur'), (l) => versM3(l.volume));
    expect(scieries[0].auParcM3).toBeCloseTo(auParc, 6);
    expect(scieries[0].besoinM3ParMois).toBeGreaterThan(0);
    expect(budgetCentimes).toBeGreaterThan(0);
  });

  it('ce qui reste d’un contrat se répartit jusqu’à son terme ; une vente du joueur n’y compte pas', () => {
    const { parMois } = avec([contrat()]);
    expect(somme(parMois, (m) => m.contratsM3)).toBeLessThanOrEqual(1_000 + 1e-6);
    expect(somme(parMois, (m) => m.contratsM3)).toBeGreaterThan(900);
    expect(somme(avec([contrat({ dureeAns: 2, signeLe: DEPART - 300 })]).parMois, (m) => m.contratsM3)).toBeGreaterThan(1_500);
    expect(somme(avec([contrat({ vendeur: 'joueur' })]).parMois, (m) => m.contratsM3)).toBe(0);
  });

  it('le bois coupé par les forêts publiques se voit avec son mois de coupe', () => {
    const duPublic = (e: EtatPartie) => partie.vueDesPrevisions(e).scieries[0].abattu.filter((b) => !b.aMoi);
    const etat = avancerJusqua(scieur, (e) => duPublic(e).length > 0);
    const { essences } = partie.vueDesPrevisions(etat).scieries[0];
    const aVendre = duPublic(etat);
    for (const b of aVendre) {
      expect(essences).toContain(b.essence);
      expect(premierJourDuMois(b.coupeEn)).toBe(b.coupeEn);
      expect(b.coupeEn).toBeLessThanOrEqual(etat.jourCourant);
    }
  });
});

describe('les transports des six prochains mois (U-0130)', () => {
  // Un chantier ouvert passe au joueur : il en est l'acheteur.
  const avecUnChantier = () => {
    const aScierOuvert = (e: EtatPartie) => (e.modules.exploitation as EtatDeLExploitation).bois.find((b) => !b.enVente && b.composants.some((c) => c.usage === 'sciage'));
    const avant = avancerJusqua(scieur, (e) => aScierOuvert(e) !== undefined);
    const exploitation = avant.modules.exploitation as EtatDeLExploitation;
    const ouvert = aScierOuvert(avant)!;
    const volume = (retenus: typeof ouvert.composants) => somme(retenus, (c) => c.volume);
    const { volumeRestant } = exploitation.chantiers.chantiers.find((c) => c.id === ouvert.id)!;
    const aScier = (versM3(volumeRestant) * volume(ouvert.composants.filter((c) => c.usage === 'sciage'))) / volume(ouvert.composants);
    return { ouvert, aScier, etat: changer<EtatDeLExploitation>(avant, 'exploitation', { bois: exploitation.bois.map((b) => (b === ouvert ? { ...b, acheteur: 'joueur', pour: SCIERIE } : b)) }) };
  };

  it('le mien est exact, part de la zone de sa forêt, et arrive à ma scierie', () => {
    const { ouvert, aScier, etat } = avecUnChantier();
    const { transports, scieries } = partie.vueDesPrevisions(etat);
    const miens = transports.prevus.filter((t) => t.aMoi && t.de === creerSecteurs(partie.monde())(ouvert.unite));
    const dejaAuBord = somme((etat.modules.stocks as EtatDesStocks).lots.filter((l) => l.proprietaire === 'joueur' && l.emplacement.type === 'bord_de_route'), (l) => versM3(l.volume));
    expect(Math.abs(somme(miens, (t) => t.volumeM3) - dejaAuBord - aScier)).toBeLessThan(1);
    expect(Math.abs(somme(scieries[0].parMois, (m) => m.chantiersM3) - aScier)).toBeLessThan(1);
    expect(miens.every((t) => t.vers !== null && t.voyages > 0)).toBe(true);
    expect(transports.mois).toEqual(Array.from({ length: 6 }, (_, k) => moisPlusTard(premierJourDuMois(etat.jourCourant), k)));
  });

  it('le reste va vers une zone, jamais vers un nom ; les ventes à venir n’ont pas encore d’acheteur', () => {
    const vue = partie.vueDesPrevisions(scieur);
    const arrivees = new Set(vue.transports.prevus.map((t) => t.vers));
    expect(arrivees.has(null)).toBe(true);
    const texte = JSON.stringify(vue);
    for (const nom of [...partie.monde().scieries.map((s) => s.id), ...partie.monde().negociants, ...partie.monde().proprietaires.map((x) => x.id)]) expect(texte).not.toContain(`"${nom}"`);
  });
});
