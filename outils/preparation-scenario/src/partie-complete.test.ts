// Une année complète sur un petit bassin : forêt, coupes, ventes, chantiers, camions,
// scieries et argent ensemble.
//
// Tests du développeur : les modules s'enchaînent sans rien perdre. Ils ne disent pas que
// les chiffres du jeu sont justes. Le lot officiel est tests/partie-assemblee.
import { beforeAll, describe, expect, it } from 'vitest';
import type { EtatPartie } from '../../../noyau/src/ordonnanceur/ordonnanceur';
import { avancer, avancerUneTranche, empreinte } from '../../../noyau/src/ordonnanceur/ordonnanceur';
import { versM3 } from '../../../noyau/src/foret/grandeurs';
import { assemblerLaPartie } from '../../../noyau/src/partie-assemblee/partie-assemblee';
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
