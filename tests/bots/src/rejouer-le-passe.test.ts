/**
 * Banc B3 « rejouer le passé » (D-0177, D-0211, D-0212 pour le mégafeu).
 *
 * Les fichiers des trois scénarios restent à produire : on ne fait pas
 * tourner Klaus ici. On teste ce qui est décidé autour : la liste des faits
 * marquants et leurs bornes, les mesures sur une série, le jugement sur
 * plusieurs parties, et le blocage de la version.
 */
import { describe, expect, it } from 'vitest';
import { RejouerLePasse } from './branchement';
import type { FaitMarquant, ParametresBancB3, PointAnnuel, ValeurMesuree, Verdict } from './contrat';

const PARAMETRES: ParametresBancB3 = { graines: 20, partDesParties: 0.8 };

function fait(id: string): FaitMarquant {
  const trouve = RejouerLePasse.faits().find((f) => f.id === id);
  if (!trouve) throw new Error(`fait ${id} absent de la liste`);
  return trouve;
}

/** n valeurs v, puis le reste à w, pour 20 parties. */
function parties(n: number, v: ValeurMesuree, w: ValeurMesuree): ValeurMesuree[] {
  return [...Array(n).fill(v), ...Array(PARAMETRES.graines - n).fill(w)];
}

function serie(prixParAnnee: Record<number, number>): PointAnnuel[] {
  return Object.entries(prixParAnnee).map(([annee, prixM3]) => ({ annee: Number(annee), prixM3 }));
}

/** Vérifie un refus, sans compter l'erreur d'un module pas encore construit. */
function verifierRefus(action: () => unknown): void {
  let erreur: unknown;
  try {
    action();
  } catch (e) {
    erreur = e;
  }
  expect(erreur, 'un refus était attendu').toBeInstanceOf(Error);
  expect((erreur as Error).message).not.toMatch(/pas encore construit/);
}

describe('Faits marquants de chaque scénario (D-0211 T2 à T4)', () => {
  it('seize faits : six après Klaus, quatre pour les scolytes, trois pour le feu des Corbières, trois pour le mégafeu', () => {
    const faits = RejouerLePasse.faits();
    const ids = (s: string) => faits.filter((f) => f.scenario === s).map((f) => f.id).sort();
    expect(ids('klaus')).toEqual(['T2a', 'T2b', 'T2c', 'T2d', 'T2e', 'T2f']);
    expect(ids('scolytes')).toEqual(['T3a', 'T3b', 'T3c', 'T3d']);
    expect(ids('corbieres')).toEqual(['T4a', 'T4b', 'T4c']);
    expect(ids('megafeu')).toEqual(['F7a', 'F7b', 'F7c']);
  });

  it('Klaus : chute du prix d’au moins 30 %, creux en 2 ans au plus, retour en 3 à 10 ans', () => {
    expect(fait('T2a')).toMatchObject({ nature: 'proportion', borne: { min: 0.3 } });
    expect(fait('T2a').borne?.max).toBeUndefined();
    expect(fait('T2b')).toMatchObject({ nature: 'duree_ans', borne: { max: 2 } });
    expect(fait('T2c')).toMatchObject({ nature: 'duree_ans', borne: { min: 3, max: 10 } });
  });

  it('Klaus : part de chablis perdue entre 0,2 et 0,8, récolte sur 2 à 6 ans, stockage arrosé présent', () => {
    expect(fait('T2d')).toMatchObject({ nature: 'proportion', borne: { min: 0.2, max: 0.8 } });
    expect(fait('T2e')).toMatchObject({ nature: 'duree_ans', borne: { min: 2, max: 6 } });
    expect(fait('T2f').nature).toBe('presence');
  });

  it('Scolytes : décote de 10 à 60 %, volumes morts en hausse 2 à 5 ans, forme du prix et départs hors du bassin', () => {
    expect(fait('T3a')).toMatchObject({ nature: 'proportion', borne: { min: 0.1, max: 0.6 } });
    expect(fait('T3b')).toMatchObject({ nature: 'duree_ans', borne: { min: 2, max: 5 } });
    expect(fait('T3c').nature).toBe('presence');
    expect(fait('T3d').nature).toBe('presence');
  });

  it('Corbières : trois contrôles de cohérence seulement, faute de série réelle', () => {
    for (const id of ['T4a', 'T4b', 'T4c']) expect(fait(id).nature).toBe('presence');
  });

  it('Mégafeu (D-0212) : décote du bois brûlé de 10 à 80 %, baisse du prix du pin sain, stocks arrosés ou sorties hors du bassin', () => {
    expect(fait('F7a')).toMatchObject({ nature: 'proportion', borne: { min: 0.1, max: 0.8 } });
    expect(fait('F7b').nature).toBe('presence');
    expect(fait('F7c').nature).toBe('presence');
  });

  it('jamais de volume absolu : seulement des proportions, des durées et des présences (T8)', () => {
    for (const f of RejouerLePasse.faits()) {
      expect(['proportion', 'duree_ans', 'presence']).toContain(f.nature);
    }
  });

  it('chaque fait porte son repère réel, pour le bilan (T7)', () => {
    for (const f of RejouerLePasse.faits()) expect(f.repereReel.trim()).not.toBe('');
  });
});

describe('Mesures sur la série d’une partie', () => {
  // Prix d'avant 100, chute à 50 puis 45, remontée, retour à 100 en année 6, puis 130.
  const KLAUS = serie({ [-2]: 98, [-1]: 100, 0: 50, 1: 45, 2: 60, 3: 75, 4: 85, 5: 95, 6: 100, 7: 115, 8: 130 });

  it('chute relative : 1 − 45 / 100 = 0,55', () => {
    expect(RejouerLePasse.chuteRelative(KLAUS)).toBeCloseTo(0.55, 9);
  });

  it('creux atteint en année 1', () => {
    expect(RejouerLePasse.delaiDuCreux(KLAUS)).toBe(1);
  });

  it('retour au prix d’avant en année 6, puisqu’il le dépasse ensuite', () => {
    expect(RejouerLePasse.delaiDuRetour(KLAUS)).toBe(6);
  });

  it('pas de retour si le prix ne revient jamais au niveau d’avant', () => {
    const sansRetour = serie({ [-1]: 100, 0: 50, 1: 45, 2: 60, 3: 80, 4: 90, 5: 95 });
    expect(RejouerLePasse.delaiDuRetour(sansRetour)).toBeNull();
  });

  it('pas de retour compté si le prix revient sans jamais dépasser le niveau d’avant', () => {
    const sansDepassement = serie({ [-1]: 100, 0: 50, 1: 45, 2: 70, 3: 100, 4: 100, 5: 95 });
    expect(RejouerLePasse.delaiDuRetour(sansDepassement)).toBeNull();
  });

  it('décote du bois scolyté : prix moyen 75 contre 100, soit 25 %', () => {
    expect(RejouerLePasse.decote([100, 100, 100], [70, 80, 75])).toBeCloseTo(0.25, 9);
  });

  it('volumes morts : 1, 4, 5 puis 9, soit 3 années de hausse, puis une baisse qui arrête le compte', () => {
    expect(RejouerLePasse.anneesDeCroissance([1, 4, 5, 9, 6, 7])).toBe(3);
  });
});

describe('Jugement sur plusieurs parties (D-0211 T5)', () => {
  it('passe quand toutes les parties sont dans la borne', () => {
    const v = RejouerLePasse.juger(fait('T2a'), parties(20, 0.55, 0.55), PARAMETRES);
    expect(v.passe).toBe(true);
    expect(v.mediane).toBeCloseTo(0.55, 9);
    expect(v.partDansLaBorne).toBe(1);
  });

  it('les bornes sont incluses : une chute d’exactement 30 % passe', () => {
    expect(RejouerLePasse.juger(fait('T2a'), parties(20, 0.3, 0.3), PARAMETRES).passe).toBe(true);
  });

  it('passe avec exactement 80 % des parties dans la borne et la médiane dedans', () => {
    // 16 parties à 0,5, 4 parties à 0,1 : médiane 0,5.
    const v = RejouerLePasse.juger(fait('T2a'), parties(16, 0.5, 0.1), PARAMETRES);
    expect(v.partDansLaBorne).toBeCloseTo(0.8, 9);
    expect(v.passe).toBe(true);
  });

  it('échoue sous 80 % des parties, même avec la médiane dans la borne', () => {
    // 15 parties à 0,5, 5 parties à 0,1 : médiane 0,5, mais 75 % seulement.
    const v = RejouerLePasse.juger(fait('T2a'), parties(15, 0.5, 0.1), PARAMETRES);
    expect(v.mediane).toBeCloseTo(0.5, 9);
    expect(v.passe).toBe(false);
  });

  it('échoue quand la médiane sort de la borne, même si une partie y est', () => {
    const v = RejouerLePasse.juger(fait('T2d'), parties(2, 0.5, 0.9), PARAMETRES);
    expect(v.mediane).toBeCloseTo(0.9, 9);
    expect(v.passe).toBe(false);
  });

  it('une borne haute se respecte aussi : un creux en 3 ans échoue', () => {
    expect(RejouerLePasse.juger(fait('T2b'), parties(20, 3, 3), PARAMETRES).passe).toBe(false);
  });

  it('une partie où le fait n’a pas eu lieu compte hors borne', () => {
    // 5 parties sans retour du prix : 75 % dans la borne.
    const v = RejouerLePasse.juger(fait('T2c'), parties(15, 6, null), PARAMETRES);
    expect(v.partDansLaBorne).toBeCloseTo(0.75, 9);
    expect(v.passe).toBe(false);
  });

  it('un fait de présence passe s’il est observé dans au moins 80 % des parties', () => {
    expect(RejouerLePasse.juger(fait('T2f'), parties(16, true, false), PARAMETRES).passe).toBe(true);
    expect(RejouerLePasse.juger(fait('T2f'), parties(15, true, false), PARAMETRES).passe).toBe(false);
  });

  it('le verdict recopie le repère réel du fait', () => {
    const v = RejouerLePasse.juger(fait('T3a'), parties(20, 0.25, 0.25), PARAMETRES);
    expect(v.fait).toBe('T3a');
    expect(v.repereReel).toBe(fait('T3a').repereReel);
  });

  it('les seuils sont des paramètres : avec 10 graines et 70 %, 7 parties sur 10 suffisent', () => {
    const valeurs: ValeurMesuree[] = [...Array(7).fill(true), ...Array(3).fill(false)];
    expect(RejouerLePasse.juger(fait('T3d'), valeurs, { graines: 10, partDesParties: 0.7 }).passe).toBe(true);
  });

  it('refuse un nombre de parties différent du nombre de graines', () => {
    verifierRefus(() => RejouerLePasse.juger(fait('T2a'), Array(19).fill(0.5), PARAMETRES));
  });
});

describe('Blocage de la version (D-0211 T7)', () => {
  const ok = (id: string): Verdict => ({ fait: id, passe: true, partDansLaBorne: 1, repereReel: 'r' });
  const ko = (id: string): Verdict => ({ fait: id, passe: false, partDansLaBorne: 0.5, repereReel: 'r' });

  it('tous les faits passent : la version n’est pas bloquée', () => {
    const d = RejouerLePasse.decisionDeVersion([ok('T2a'), ok('T2b')], []);
    expect(d).toEqual({ bloquee: false, faitsBloquants: [] });
  });

  it('un seul fait en échec bloque la version', () => {
    const d = RejouerLePasse.decisionDeVersion([ok('T2a'), ko('T2b')], []);
    expect(d.bloquee).toBe(true);
    expect(d.faitsBloquants).toEqual(['T2b']);
  });

  it('un fait en échec inscrit au journal des écarts avec sa raison ne bloque plus', () => {
    const d = RejouerLePasse.decisionDeVersion([ok('T2a'), ko('T4c')], [
      { fait: 'T4c', raison: 'pas de source sur la reconstitution des Corbières' },
    ]);
    expect(d).toEqual({ bloquee: false, faitsBloquants: [] });
  });

  it('un écart inscrit sans raison ne couvre pas l’échec', () => {
    const d = RejouerLePasse.decisionDeVersion([ko('T2b')], [{ fait: 'T2b', raison: '  ' }]);
    expect(d.bloquee).toBe(true);
  });

  it('un écart inscrit pour un autre fait ne couvre pas l’échec', () => {
    const d = RejouerLePasse.decisionDeVersion([ko('T2b'), ko('T3a')], [{ fait: 'T2b', raison: 'connu' }]);
    expect(d.faitsBloquants).toEqual(['T3a']);
  });
});
