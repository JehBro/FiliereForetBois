// Une année complète sur un petit bassin : forêt, coupes, ventes, chantiers, camions,
// scieries et argent ensemble.
//
// Tests du développeur : les modules s'enchaînent sans rien perdre. Ils ne disent pas que
// les chiffres du jeu sont justes. Le lot officiel est tests/partie-assemblee.
import { beforeAll, describe, expect, it } from 'vitest';
import type { EtatPartie } from '../../../noyau/src/ordonnanceur/ordonnanceur';
import { avancer, avancerUneTranche, empreinte } from '../../../noyau/src/ordonnanceur/ordonnanceur';
import { versM3, versM3ParHa } from '../../../noyau/src/foret/grandeurs';
import type { EtatDeLaForet } from '../../../noyau/src/foret/module-croissance';
import { assemblerLaPartie } from '../../../noyau/src/partie-assemblee/partie-assemblee';
import type { EtatDuMarche } from '../../../noyau/src/partie-assemblee/marche-du-bois';
import type { EtatDesContrats } from '../../../noyau/src/partie-assemblee/ordres';
import type { EtatDesStocks } from '../../../noyau/src/partie-assemblee/stocks-et-transport';
import { PARAMETRES_DU_JEU } from '../../../tests/commun/parametres-du-jeu';
import { bassinDEssai, parametresComplets } from './bassin-d-essai';

const UN_AN = 365;
const P = parametresComplets(PARAMETRES_DU_JEU);
const bassin = (() => {
  let construit: ReturnType<typeof bassinDEssai> | undefined;
  return () => (construit ??= bassinDEssai(PARAMETRES_DU_JEU, 'nouvelle_aquitaine', 10_000));
})();
const partie = assemblerLaPartie(bassin, P);
const jusquA = (etat: EtatPartie, jour: number) => avancer(partie.modules(), etat, [], jour, P).etat;

let depart: EtatPartie;
let annee: EtatPartie;
beforeAll(() => {
  depart = partie.nouvellePartie(42);
  annee = jusquA(depart, UN_AN);
}, 120_000);

describe('une année complète', () => {
  it('le bois : stock de départ + abattu = en stock + consommé + perdu, à l\'unité près', () => {
    const b = partie.bilanMatiere(annee);
    expect(b.stockInitial + b.abattu + b.entre).toBe(b.enStock + b.consomme + b.sorti + b.perdu);
    expect(versM3(b.abattu)).toBeGreaterThan(1000);
  });

  it('l\'argent : les trésoreries ne bougent que des flux avec l\'extérieur, au centime près', () => {
    const b = partie.bilanArgent(annee);
    const somme = (r: Record<string, number>) => Object.values(r).reduce((s, x) => s + x, 0);
    expect(somme(b.tresoreries) - somme(b.tresoreriesInitiales)).toBe(b.fluxExterieurs);
    for (const v of Object.values(b.tresoreries)) expect(Number.isSafeInteger(v)).toBe(true);
  });

  it('les bots vendent en séance et de gré à gré, aux scieries et à l\'industrie', () => {
    const ventes = partie.transactions(annee);
    for (const acheteur of ['scierie-', 'industrie-']) expect(ventes.some((v) => v.acheteur.startsWith(acheteur))).toBe(true);
    for (const v of ventes) expect(Number.isSafeInteger(v.prixCentimes) && v.prixCentimes > 0).toBe(true);
  });

  it('une vente sur pied se paie en quatre fois, tous les trois mois (D-0290 P9)', () => {
    const { ventes } = annee.modules.marche as EtatDuMarche;
    const { echeances } = annee.modules.contrats as EtatDesContrats;
    const vente = ventes[ventes.length - 1];
    const dues = echeances.filter((e) => e.de === vente.acheteur && e.vers === vente.vendeur && e.jour > vente.jour);
    const delais = [91, 183, 274, 365].map((d) => vente.jour + d);
    expect(delais.every((jour) => dues.some((e) => e.jour === jour))).toBe(true);
    expect(dues.filter((e) => delais.includes(e.jour)).reduce((s, e) => s + e.montant, 0)).toBeGreaterThanOrEqual(vente.prix);
  });

  it('un lot sans acheteur après trois séances est retiré pour un an (D-0289 P5)', () => {
    const { lots, retires } = annee.modules.marche as EtatDuMarche;
    expect(lots.every((l) => l.seancesPassees < 3)).toBe(true);
    expect(retires.length).toBeGreaterThan(0);
    const enVente = new Set(lots.map((l) => l.unite));
    expect(retires.every((r) => !enVente.has(r.unite) && r.retourLe - UN_AN <= UN_AN)).toBe(true);
  });

  it('chaque unité a sa desserte, et la forêt publique verse plus que la forêt privée', () => {
    const { unites } = partie.monde();
    expect(new Set(unites.map((u) => u.desserte)).size).toBe(3);
    const taux = (publique: boolean) => unites.filter((u) => (u.proprietaire.archetype === 'publique') === publique).map((u) => u.prelevementsSurLaVente);
    expect(Math.min(...taux(true))).toBeGreaterThan(Math.max(...taux(false)));
  });

  it('V2 : une parcelle se lit avec une erreur d\'estimation, la même toute l\'année', () => {
    const { unites } = annee.modules.croissance as EtatDeLaForet;
    const rangs = [...unites.keys()].filter((rang) => unites[rang].peuplement.volumeParClasse.some((v) => v > 0));
    const vrai = (rang: number) => versM3ParHa(unites[rang].peuplement.volumeParClasse.reduce((s, v) => s + v, 0));
    const rapports = rangs.map((rang) => partie.vueDeLaParcelle(annee, rang).volumeM3Ha / vrai(rang));
    expect(new Set(rapports.map((r) => r.toFixed(3))).size).toBeGreaterThan(50);
    expect(rapports.reduce((s, r) => s + r, 0) / rapports.length).toBeCloseTo(1, 1);
    // Demander deux fois ne donne pas un second tirage, qui trahirait le vrai volume.
    const plusTard = { ...annee, jourCourant: annee.jourCourant + 30 };
    expect(partie.vueDeLaParcelle(plusTard, rangs[0]).volumeM3).toBe(partie.vueDeLaParcelle(annee, rangs[0]).volumeM3);
  });

  it('V2 : la fiche montre les ventes de la parcelle, sans leur prix ni leur acheteur', () => {
    const { ventes } = annee.modules.marche as EtatDuMarche;
    const vente = ventes[ventes.length - 1];
    const vue = partie.vueDeLaParcelle(annee, vente.unite);
    expect(vue.ventes).toContainEqual({ jour: vente.jour });
    expect(vue.qualites.Q1 + vue.qualites.Q2 + vue.qualites.Q3 + vue.qualites.rebut).toBeCloseTo(1, 3);
    expect(() => partie.vueDeLaParcelle(annee, 1e6)).toThrow(/parcelle inconnue/);
  });

  it('même graine, même année ; autre graine, autre année (D-0136)', () => {
    expect(empreinte(jusquA(partie.nouvellePartie(42), UN_AN))).toBe(empreinte(annee));
    expect(empreinte(jusquA(partie.nouvellePartie(43), UN_AN))).not.toBe(empreinte(annee));
  });

  it('en tranches de 30 jours, ou relue depuis du JSON, l\'année est la même (D-0119, D-0138)', () => {
    let etat = depart;
    for (let termine = false; !termine; ) {
      ({ etat, termine } = avancerUneTranche(partie.modules(), JSON.parse(JSON.stringify(etat)) as EtatPartie, [], UN_AN, P, 30));
    }
    expect(empreinte(etat)).toBe(empreinte(annee));
  });
});

it('sur quatre ans, un industriel ne reçoit jamais de grumes et le bois reste compté', () => {
  // Des arbres grossissent entre la mise en vente et la vente : le lot change alors d'usage.
  const region = assemblerLaPartie(() => bassinDEssai(PARAMETRES_DU_JEU, 'auvergne_rhone_alpes', 10_000), P);
  const etat = avancer(region.modules(), region.nouvellePartie(42), [], 4 * UN_AN, P).etat;
  const { lots } = etat.modules.stocks as EtatDesStocks;
  expect(lots.every((l) => l.proprietaire.startsWith('scierie-'))).toBe(true);
  const b = region.bilanMatiere(etat);
  expect(b.stockInitial + b.abattu).toBe(b.enStock + b.consomme + b.perdu);
}, 60_000);

it('sans les valeurs privées, la partie refuse de démarrer au lieu d\'en inventer', () => {
  const { modules, nouvellePartie } = assemblerLaPartie(bassin, PARAMETRES_DU_JEU);
  expect(modules().length).toBeGreaterThan(0);
  expect(() => nouvellePartie(42)).toThrow(/catalogue_lignes/);
});
