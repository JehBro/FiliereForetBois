// « Scolytes dans l'Est » dans la partie complète (U-0162, D-0216, D-0375). Tests du développeur, sur un
// bassin d'essai de la région.

import { beforeAll, describe, expect, it } from 'vitest';
import type { EtatDeLaForet } from '../../../noyau/src/foret/module-croissance';
import { volumeSurPied } from '../../../noyau/src/foret/croissance';
import { avancer, type EtatPartie } from '../../../noyau/src/ordonnanceur/ordonnanceur';
import { fichierDuScenario, type DepartDesScolytes } from '../../../noyau/src/partie-assemblee/depart-du-scenario';
import { assemblerLaPartie } from '../../../noyau/src/partie-assemblee/partie-assemblee';
import type { EtatDesScieries } from '../../../noyau/src/partie-assemblee/sciage';
import type { VueDesScolytes } from '../../../noyau/src/partie-assemblee/suivi-des-scolytes';
import { PARAMETRES_DU_JEU } from '../../../tests/commun/parametres-du-jeu';
import { bassinDEssai, parametresComplets } from './bassin-d-essai';

const UN_AN = 365;
const PREMIER_AVRIL = 90;
const PREMIER_JUILLET = 181;
const COMPLETS = parametresComplets(PARAMETRES_DU_JEU);
const partie = assemblerLaPartie(() => bassinDEssai(PARAMETRES_DU_JEU, 'grand_est', 12_000), COMPLETS, () => [], fichierDuScenario('scolytes', COMPLETS)!);
const p = partie.parametres;
const { ouvertureLe, vagues, aidesLe, finLe, scierie, fichier } = partie.monde().scenario as DepartDesScolytes;
const jusquA = (etat: EtatPartie, jour: number) => avancer(partie.modules(), etat, [], jour, p).etat;
const vue = (etat: EtatPartie) => partie.vueDuScenario(etat) as VueDesScolytes | null;

// L'épicéa du bassin : vivant, et tué par les scolytes ce jour-là.
function epicea(etat: EtatPartie, jour: number) {
  const { unites } = etat.modules.croissance as EtatDeLaForet;
  return unites.reduce((somme, { peuplement, essences, chablis = [] }, rang) => {
    const part = (essences.find((e) => e.essence === 'epicea')?.dixMilliemes ?? 0) * partie.monde().unites[rang].surfaceM2;
    const morts = chablis.filter((c) => c.cause === 'scolytes' && c.depuis === jour).reduce((s, c) => s + volumeSurPied(c) * partie.monde().unites[rang].surfaceM2, 0);
    return { vivant: somme.vivant + volumeSurPied(peuplement) * part / 10_000, morts: somme.morts + morts };
  }, { vivant: 0, morts: 0 });
}

function rienNeSePerd(etat: EtatPartie) {
  const b = partie.bilanMatiere(etat);
  expect(b.stockInitial + b.abattu + b.entre).toBe(b.enStock + b.consomme + b.sorti + b.perdu);
  const a = partie.bilanArgent(etat);
  const somme = (r: Record<string, number>) => Object.values(r).reduce((s, x) => s + x, 0);
  expect(somme(a.tresoreries) - somme(a.tresoreriesInitiales)).toBe(a.fluxExterieurs);
}

it('ne se propose que si le fichier donne le prix de l\'épicéa de chaque année (D-0375)', () => {
  const { serie_prix_epicea_sc2: _, ...sansSerie } = COMPLETS.valeurs as Record<string, unknown>;
  expect(fichierDuScenario('scolytes', { ...COMPLETS, valeurs: sansSerie })).toBeNull();
});

describe('« Scolytes dans l\'Est »', () => {
  let veille: EtatPartie;
  let ouverture: EtatPartie;
  beforeAll(() => {
    veille = jusquA(partie.nouvellePartie(1, PREMIER_AVRIL), ouvertureLe - 1);
    ouverture = jusquA(veille, ouvertureLe);
  }, 100_000);

  it('dure du 1er avril 2018 au 31 mars 2021, avec trois saisons de foyers (D-0216 P1, P3, P4)', () => {
    expect(ouvertureLe).toBe(UN_AN + PREMIER_AVRIL);
    expect(finLe).toBe(ouvertureLe + 3 * UN_AN - 1);
    expect(vagues[0]).toMatchObject({ le: UN_AN + PREMIER_JUILLET, annee: 1 });
    // D-0381 P2 : juillet à septembre en 2018, puis avril à septembre.
    expect([1, 2, 3].map((n) => vagues.filter(({ annee }) => annee === n).length)).toEqual([3, 6, 6]);
    for (const [n, tuee] of fichier.partTueeParAn.entries()) {
      expect(1 - vagues.filter(({ annee }) => annee === n + 1).reduce((reste, { part }) => reste * (1 - part), 1)).toBeCloseTo(tuee, 9);
    }
    expect(aidesLe).toBe(ouvertureLe + UN_AN);
    expect(p.valeurs.annee_affichee_depart).toBe(2018);
  });

  it('remet au joueur une scierie résineuse, avec deux mois de bois, des contrats et trois mois de commandes', () => {
    expect(vue(veille)).toBeNull();
    expect(partie.monde().scieries[scierie.rang]).toMatchObject({ ligne: 'moyenne', resineuse: true });
    const { consommationAnnuelleM3 } = fichier.scierie;
    expect(scierie.stockM3).toBeCloseTo(consommationAnnuelleM3 / 6, 6);
    expect(scierie.volumeSousContratParAnM3).toBeCloseTo(consommationAnnuelleM3 / 2, 6);
    const { contrats } = ouverture.modules.contrats_d_appro as { contrats: { scierie: number; essence: string }[] };
    const siens = contrats.filter((c) => c.scierie === scierie.rang);
    expect(siens.length).toBeGreaterThan(0);
    expect(siens.every(({ essence }) => partie.monde().essences[essence].groupe === 'resineux')).toBe(true);
    const { acceptees } = (ouverture.modules.scierie as EtatDesScieries).carnets[scierie.rang];
    expect(acceptees.length).toBeGreaterThan(0);
    // Il arrive sans forêt, avec deux mois d'achats en caisse.
    expect(partie.situationDuJoueur(ouverture).miennes).toEqual([]);
    expect(partie.bilanArgent(ouverture).tresoreriesInitiales.joueur).toBe(scierie.tresorerie);
    rienNeSePerd(ouverture);
  });

  it('n\'annonce rien avant les premiers foyers, puis en donne l\'ampleur (D-0216 P6)', () => {
    const avant = jusquA(ouverture, vagues[0].le);
    expect(vue(avant)).toMatchObject({ id: 'scolytes', epidemie: null, bilan: null });
    const apres = jusquA(avant, vagues[0].le + 1);
    expect(vue(apres)!.epidemie).toMatchObject({ depuisLe: vagues[0].le, aidesLe });
    const { vivant } = epicea(avant, vagues[0].le);
    expect(epicea(apres, vagues[0].le).morts / vivant).toBeCloseTo(0.02 / 3, 2);
  }, 100_000);

  it('tue sa part de l\'épicéa mois après mois, puis dresse le bilan', () => {
    let etat = ouverture;
    const parts = vagues.map(({ le }) => {
      etat = jusquA(etat, le);
      const { vivant } = epicea(etat, le);
      etat = jusquA(etat, le + 1);
      return epicea(etat, le).morts / vivant;
    });
    // À un point près : une futaie irrégulière garde ses plus petites tiges.
    vagues.forEach(({ part }, n) => expect(Math.abs(parts[n] - part)).toBeLessThan(0.01));
    etat = jusquA(etat, finLe);
    expect(vue(etat)!.bilan).toBeNull();
    etat = jusquA(etat, finLe + 1);
    const { bilan, scierie: marche } = vue(etat)!;
    expect(bilan!.mortsParAnM3).toHaveLength(3);
    expect(bilan!.baisseDuPrixDeLEpicea).toBeGreaterThanOrEqual(0);
    expect(marche.tauxDeMarche).toBeGreaterThan(0);
    expect(marche.tauxDeMarche).toBeLessThanOrEqual(1);
    expect(partie.journalDuJoueur(etat).evenements.map((e) => e.nom)).toContain('scenario_termine');
    rienNeSePerd(etat);
    // La partie continue ensuite en jeu libre.
    expect(jusquA(etat, finLe + 30).jourCourant).toBe(finLe + 30);
  }, 100_000);
});
