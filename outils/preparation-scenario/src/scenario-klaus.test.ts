// « Après Klaus » dans la partie complète (U-0088, U-0161, D-0174, D-0214). Tests du développeur : le
// territoire réel des Landes n'existe pas encore, on joue sur un bassin d'essai de la région.

import { beforeAll, describe, expect, it } from 'vitest';
import type { EtatDeLaForet } from '../../../noyau/src/foret/module-croissance';
import { avancer, type CommandeDatee, type EtatPartie } from '../../../noyau/src/ordonnanceur/ordonnanceur';
import type { EtatDuSuivi } from '../../../noyau/src/partie-assemblee/suivi-du-scenario';
import type { EtatDuMarche } from '../../../noyau/src/partie-assemblee/marche-du-bois';
import { fichierDuScenario } from '../../../noyau/src/partie-assemblee/depart-du-scenario';
import { assemblerLaPartie } from '../../../noyau/src/partie-assemblee/partie-assemblee';
import { sc1 } from '../../../noyau/src/scenarios/scenarios';
import { PARAMETRES_DU_JEU } from '../../../tests/commun/parametres-du-jeu';
import { bassinDEssai, parametresComplets } from './bassin-d-essai';

const UN_AN = 365;
const PREMIER_OCTOBRE = 273;
const LE_24_JANVIER_2009 = 2 * UN_AN + 23;
const SURFACE_HA = 50; // à l'échelle du bassin d'essai
const COMPLETS = parametresComplets(PARAMETRES_DU_JEU);
const partie = assemblerLaPartie(() => bassinDEssai(PARAMETRES_DU_JEU, 'nouvelle_aquitaine', 12_000), COMPLETS, () => [], sc1(SURFACE_HA));
const p = partie.parametres;
// Aux prix de 2008, presque aucune scierie ne tient (R-84) : pour voir le bois se vendre, tout sauf le bois
// sur pied garde ici son prix d'aujourd'hui.
const DE_2008 = { ...p.valeurs };
for (const nom of ['prix_reference_sciages', 'prix_reference_connexes', 'prix_bois_industrie_t', 'prix_reference_chutes_scierie']) (p.valeurs as Record<string, unknown>)[nom] = COMPLETS.valeurs[nom];
const commencer = (graine: number) => partie.nouvellePartie(graine, PREMIER_OCTOBRE);
// Le jour demandé n'est pas encore joué : l'état est celui de son matin.
const jusquA = (etat: EtatPartie, jour: number, commandes: object[] = []) =>
  avancer(partie.modules(), etat, commandes.map((c, i) => ({ ...c, id: i + 1, acteur: 'joueur', jourDeJeu: etat.jourCourant }) as unknown as CommandeDatee), jour, p).etat;
const suivi = (etat: EtatPartie) => etat.modules.scenario as EtatDuSuivi;
const abattu = (etat: EtatPartie, rang: number) => ((etat.modules.croissance as EtatDeLaForet).unites[rang].chablis ?? []).some((c) => c.cause === 'tempete');

function rienNeSePerd(etat: EtatPartie) {
  const b = partie.bilanMatiere(etat);
  expect(b.stockInitial + b.abattu + b.entre).toBe(b.enStock + b.consomme + b.sorti + b.perdu);
  const a = partie.bilanArgent(etat);
  const somme = (r: Record<string, number>) => Object.values(r).reduce((s, x) => s + x, 0);
  expect(somme(a.tresoreries) - somme(a.tresoreriesInitiales)).toBe(a.fluxExterieurs);
}

it('ne se propose pas tant que le fichier ne donne pas la surface du joueur', () => {
  expect(fichierDuScenario('klaus', { ...COMPLETS, valeurs: { ...COMPLETS.valeurs, surface_joueur_sc1: 150 } })?.joueur.surfaceHa).toBe(150);
  const { surface_joueur_sc1: _, ...sansSurface } = COMPLETS.valeurs as Record<string, unknown>;
  expect(fichierDuScenario('klaus', { ...COMPLETS, valeurs: sansSurface })).toBeNull();
});

it('ramène tous les prix du bois à 2008, dans leur rapport d\'aujourd\'hui au pin maritime (D-0214 K1)', () => {
  const surPied = (valeurs: typeof DE_2008) => valeurs.prix_reference_sur_pied as Record<string, number>;
  const rapport = 25 / surPied(COMPLETS.valeurs).pin_maritime;
  expect(DE_2008.prix_bois_industrie_t as number).toBeCloseTo((COMPLETS.valeurs.prix_bois_industrie_t as number) * rapport, 1);
  for (const [essence, prix] of Object.entries(surPied(DE_2008))) expect(prix).toBeCloseTo(surPied(COMPLETS.valeurs)[essence] * rapport, 1);
});

describe('« Après Klaus »', () => {
  const { ouvertureLe, tempete, finLe, foretsDuJoueur } = partie.monde().scenario!;
  const siennes = foretsDuJoueur.map(({ unite }) => unite);
  let ouverture: EtatPartie;
  let veille: EtatPartie;
  let lendemain: EtatPartie;
  beforeAll(() => {
    ouverture = jusquA(commencer(1), ouvertureLe);
    veille = jusquA(ouverture, tempete.le);
    lendemain = jusquA(veille, tempete.le + 1);
  }, 100_000);

  it('s\'ouvre le 1er octobre 2008, après une année des bots seuls, avec le pin à 25 €/m³', () => {
    expect(ouvertureLe).toBe(UN_AN + PREMIER_OCTOBRE);
    expect(tempete.le).toBe(LE_24_JANVIER_2009);
    expect(finLe).toBe(tempete.le + 5 * UN_AN);
    expect(p.valeurs.annee_affichee_depart).toBe(2008);
    expect((p.valeurs.prix_reference_sur_pied as Record<string, number>).pin_maritime).toBeCloseTo(25, 6);
  });

  it('donne au joueur dix forêts de pin de 5 à 50 ans, sans dette, et un an de frais', () => {
    const { unites } = ouverture.modules.croissance as EtatDeLaForet;
    expect(new Set(siennes).size).toBe(10);
    for (const rang of siennes) {
      const { peuplement } = unites[rang];
      const age = peuplement.traitement === 'irregulier' ? 0 : peuplement.ageJours / UN_AN;
      expect(age).toBeGreaterThanOrEqual(4.9);
      expect(age).toBeLessThanOrEqual(50.1);
    }
    expect(partie.situationDuJoueur(ouverture).miennes).toEqual(expect.arrayContaining(siennes));
    const caisse = partie.bilanArgent(ouverture).tresoreries.joueur;
    expect(caisse).toBeGreaterThan(0);
    // L'année des bots a coûté la même somme.
    expect(partie.bilanArgent(ouverture).tresoreriesInitiales.joueur).toBeCloseTo(2 * caisse, -3);
  });

  it('ne dit rien de la tempête avant qu\'elle passe', () => {
    expect(partie.vueDuScenario(ouverture)).not.toBeNull();
    expect(partie.vueDuScenario(veille)).toMatchObject({ id: 'klaus', tempete: null, bilan: null });
    expect(siennes.some((rang) => abattu(veille, rang))).toBe(false);
  });

  it('touche toutes les forêts du joueur, une partie lourdement', () => {
    expect(siennes.every((rang) => abattu(lendemain, rang))).toBe(true);
    const vue = partie.vueDuScenario(lendemain)!;
    expect(vue.tempete!.abattusDuJoueurM3).toBeGreaterThan(0);
    expect(vue.tempete!.abattusDuBassinM3).toBeGreaterThan(vue.tempete!.abattusDuJoueurM3);
  });

  it('frappe le même jour, aux mêmes endroits, quelle que soit la graine', () => {
    const autre = jusquA(commencer(2), tempete.le + 1);
    expect(siennes.every((rang) => abattu(autre, rang))).toBe(true);
  }, 100_000);

  it('compte le bois sauvé, puis dresse le bilan au cinquième anniversaire', () => {
    const ventes = siennes.map((unite) => ({ module: 'forets', type: 'vendre_une_coupe', unite, coupe: 'chablis', enSeance: true, prixMinimum: 1 }));
    let etat = jusquA(lendemain, tempete.le + 2, ventes);
    etat = jusquA(etat, tempete.le + UN_AN);
    const vendus = (etat.modules.marche as EtatDuMarche).ventes.filter((v) => v.vendeur === 'joueur');
    expect(vendus.length).toBeGreaterThan(0);
    expect(suivi(etat).valorisesM3).toBeGreaterThan(0);
    etat = jusquA(etat, finLe);
    expect(partie.vueDuScenario(etat)!.bilan).toBeNull();
    etat = jusquA(etat, finLe + 1);
    const { bilan } = partie.vueDuScenario(etat)!;
    expect(bilan!.partValorisee).toBeGreaterThanOrEqual(0);
    expect(bilan!.partValorisee).toBeLessThanOrEqual(1);
    expect(bilan!.baisseDuPrixDuPin).toBeGreaterThanOrEqual(0);
    expect(partie.journalDuJoueur(etat).evenements.map((e) => e.nom)).toContain('scenario_termine');
    rienNeSePerd(etat);
    // La partie continue ensuite en jeu libre.
    expect(jusquA(etat, finLe + 30).jourCourant).toBe(finLe + 30);
  }, 100_000);
});
