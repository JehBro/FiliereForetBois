// « Feu des Corbières » dans la partie complète (U-0163, D-0217). Tests du développeur, sur un bassin
// d'essai de la région.

import { beforeAll, describe, expect, it } from 'vitest';
import type { EtatDeLaForet } from '../../../noyau/src/foret/module-croissance';
import { avancer, type CommandeDatee, type EtatPartie } from '../../../noyau/src/ordonnanceur/ordonnanceur';
import { fichierDuScenario, type DepartDesCorbieres } from '../../../noyau/src/partie-assemblee/depart-du-scenario';
import { assemblerLaPartie } from '../../../noyau/src/partie-assemblee/partie-assemblee';
import { chargesDUneForet } from '../../../noyau/src/partie-assemblee/monde';
import { proprietaireDuJoueur } from '../../../noyau/src/partie-assemblee/unites-du-monde';
import type { EtatDesForets } from '../../../noyau/src/partie-assemblee/proprietes';
import type { VueDesCorbieres } from '../../../noyau/src/partie-assemblee/suivi-des-corbieres';
import { PARAMETRES_DU_JEU } from '../../../tests/commun/parametres-du-jeu';
import { bassinDEssai, parametresComplets } from './bassin-d-essai';

const UN_AN = 365;
const PREMIER_SEPTEMBRE = 243;
const CINQ_AOUT = 216;
const COMPLETS = parametresComplets(PARAMETRES_DU_JEU);
// Le bassin d'essai est trop petit pour le feu de 16 000 ha du fichier.
const AVEC_LES_SURFACES = { ...COMPLETS, valeurs: { ...COMPLETS.valeurs, surface_parcourue_feu_sc3: 3_000 } };
const partie = assemblerLaPartie(() => bassinDEssai(PARAMETRES_DU_JEU, 'occitanie', 12_000), AVEC_LES_SURFACES, () => [], fichierDuScenario('corbieres', AVEC_LES_SURFACES)!);
const p = partie.parametres;
const { ouvertureLe, feuLe, finLe, foretsDuJoueur, traversees } = partie.monde().scenario as DepartDesCorbieres;
const siennes = foretsDuJoueur.map(({ unite }) => unite);
const jusquA = (etat: EtatPartie, jour: number, commandes: object[] = []) =>
  avancer(partie.modules(), etat, commandes.map((c, i) => ({ ...c, id: i + 1, acteur: 'joueur', jourDeJeu: etat.jourCourant }) as unknown as CommandeDatee), jour, p).etat;
const vue = (etat: EtatPartie) => partie.vueDuScenario(etat) as VueDesCorbieres | null;
const brulees = (etat: EtatPartie, jour: number) => (etat.modules.croissance as EtatDeLaForet).unites.flatMap(({ chablis = [] }, rang) => (chablis.some((c) => c.cause === 'feu' && c.depuis === jour) ? [rang] : []));

it('ne se propose que si le fichier donne la surface du joueur et celle du feu', () => {
  const { surface_joueur_sc3: _, ...sans } = AVEC_LES_SURFACES.valeurs as Record<string, unknown>;
  expect(fichierDuScenario('corbieres', { ...COMPLETS, valeurs: sans })).toBeNull();
});

describe('« Feu des Corbières »', () => {
  let ouverture: EtatPartie;
  let veille: EtatPartie;
  let lendemain: EtatPartie;
  beforeAll(() => {
    ouverture = jusquA(partie.nouvellePartie(1, PREMIER_SEPTEMBRE), ouvertureLe);
    veille = jusquA(ouverture, feuLe);
    lendemain = jusquA(veille, feuLe + 1);
  }, 200_000);

  it('dure du 1er septembre 2024 au 31 août 2029, avec le feu le 5 août 2025 (D-0217 C1)', () => {
    expect(ouvertureLe).toBe(UN_AN + PREMIER_SEPTEMBRE);
    expect(feuLe).toBe(2 * UN_AN + CINQ_AOUT);
    expect(finLe).toBe(ouvertureLe + 5 * UN_AN - 1);
    expect(p.valeurs.annee_affichee_depart).toBe(2024);
  });

  it('donne au joueur une dizaine de forêts, toutes sur le passage du feu, sans assurance (D-0217 C2)', () => {
    expect(partie.situationDuJoueur(ouverture).miennes).toHaveLength(10);
    expect(siennes.every((unite) => traversees.some((t) => t.unite === unite))).toBe(true);
    expect(vue(ouverture)).toMatchObject({ id: 'corbieres', feu: null, bilan: null });
  });

  it('équipe leurs massifs contre le feu et lui fait payer la cotisation (D-0383 P4)', () => {
    const monde = partie.monde();
    const surfaceHa = siennes.reduce((s, unite) => s + monde.unites[unite].surfaceM2, 0) / 10_000;
    const sesForets = { ...proprietaireDuJoueur(monde.joueur), unites: siennes, surfaceHa };
    const cotisation = chargesDUneForet(sesForets, monde, p) - chargesDUneForet(sesForets, { ...monde, massifsEquipesDfci: new Set() }, p);
    expect(siennes.every((unite) => monde.massifsEquipesDfci.has(monde.unites[unite].massif))).toBe(true);
    expect(cotisation).toBeCloseTo((surfaceHa * (p.valeurs.cotisation_dfci as number) * 100) / 12, -1);
  });

  it('détruit en entier 7 forêts sur 10 quand rien n\'est débroussaillé, sans l\'annoncer (D-0217 C3)', () => {
    expect(vue(veille)!.feu).toBeNull();
    const detruites = brulees(lendemain, feuLe);
    expect(siennes.filter((unite) => detruites.includes(unite))).toHaveLength(7);
    const feu = vue(lendemain)!.feu!;
    expect(feu.detruitesHa / feu.traverseesHa).toBeCloseTo(0.7, 1);
    expect(feu.traverseesHa).toBeGreaterThanOrEqual(3_000);
    expect(feu).toMatchObject({ debroussailleesHa: 0, indemnitesCentimes: 0 });
    expect(feu.perteNetteCentimes).toBeGreaterThan(0);
  });

  it('en sauve la moitié chez un joueur qui a tout débroussaillé, avec la trésorerie de départ (D-0217 C2 et C3)', () => {
    const prepare = jusquA(ouverture, ouvertureLe + 2, siennes.map((unite) => ({ module: 'forets', type: 'debroussailler_une_foret', unite })));
    const apres = jusquA(jusquA(prepare, feuLe), feuLe + 1);
    expect(siennes.filter((unite) => brulees(apres, feuLe).includes(unite)).length).toBeLessThanOrEqual(4);
    expect(vue(apres)!.feu!.debroussailleesHa).toBeCloseTo(vue(apres)!.surfaceDuJoueurHa, 3);
  }, 200_000);

  it('finit sur un bilan : sans dégagement, la reconstitution n\'est faite qu\'en partie (D-0217 C5 et C7)', () => {
    const fin = jusquA(lendemain, finLe + 1);
    const { bilan, feu } = vue(fin)!;
    expect(bilan!.gardeesHa).toBeCloseTo(feu!.detruitesDuJoueurHa, 6);
    expect(bilan!.reconstitueesHa).toBeGreaterThan(0);
    expect(bilan!.reconstitueesHa).toBeLessThan(bilan!.gardeesHa);
  }, 300_000);

  it('reconstitue tout quand le joueur fait dégager ses jeunes arbres', () => {
    const aDegager = (lendemain.modules.forets as EtatDesForets).degagements.map(({ unite }) => ({ module: 'forets', type: 'decider_du_degagement', unite, accepte: true }));
    expect(aDegager.length).toBeGreaterThan(0);
    const { bilan } = vue(jusquA(jusquA(lendemain, feuLe + 2, aDegager), finLe + 1))!;
    expect(bilan!.reconstitueesHa).toBeCloseTo(bilan!.gardeesHa, 6);
  }, 300_000);
});
