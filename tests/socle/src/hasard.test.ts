/**
 * Hasard à graine, seule source d'aléa du noyau — D-0136, ARCHITECTURE §3 règle 3.
 * Banc B1.
 */
import { describe, expect, it } from 'vitest';
import { Hasard } from './branchement';
import type { EtatHasard } from './contrat';

function suiteDeTirages(etatDeDepart: EtatHasard, nombre: number): number[] {
  const valeurs: number[] = [];
  let etat = etatDeDepart;
  for (let i = 0; i < nombre; i++) {
    const tirage = Hasard.tirerEntier(etat, 0, 1_000_000);
    valeurs.push(tirage.valeur);
    etat = tirage.etat;
  }
  return valeurs;
}

describe('hasard : même graine, même suite [D-0136]', () => {
  it('deux générateurs de même graine donnent la même suite de 1 000 tirages', () => {
    const premiere = suiteDeTirages(Hasard.creerHasard(42), 1000);
    const seconde = suiteDeTirages(Hasard.creerHasard(42), 1000);
    expect(seconde).toEqual(premiere);
  });

  it('deux graines différentes donnent deux suites différentes', () => {
    expect(suiteDeTirages(Hasard.creerHasard(1), 20)).not.toEqual(suiteDeTirages(Hasard.creerHasard(2), 20));
  });

  it('un tirage ne modifie pas l\'état reçu (on peut rejouer depuis une photo)', () => {
    const etat = Hasard.creerHasard(7);
    const premier = Hasard.tirerEntier(etat, 0, 100).valeur;
    const encore = Hasard.tirerEntier(etat, 0, 100).valeur;
    expect(encore).toBe(premier);
  });

  // D-0138 : l'état du générateur fait partie des photos de la partie.
  it('l\'état survit à une sauvegarde en JSON et la suite continue à l\'identique', () => {
    let etat = Hasard.creerHasard(99);
    for (let i = 0; i < 50; i++) etat = Hasard.tirerEntier(etat, 0, 10).etat;
    const recharge = JSON.parse(JSON.stringify(etat)) as EtatHasard;
    expect(suiteDeTirages(recharge, 100)).toEqual(suiteDeTirages(etat, 100));
  });
});

describe('hasard : tirages bornés et équilibrés', () => {
  it('reste entre min et max inclus, et atteint les deux bornes', () => {
    let etat = Hasard.creerHasard(3);
    const vus = new Set<number>();
    for (let i = 0; i < 2000; i++) {
      const tirage = Hasard.tirerEntier(etat, 1, 6);
      expect(tirage.valeur).toBeGreaterThanOrEqual(1);
      expect(tirage.valeur).toBeLessThanOrEqual(6);
      expect(Number.isInteger(tirage.valeur)).toBe(true);
      vus.add(tirage.valeur);
      etat = tirage.etat;
    }
    expect([...vus].sort()).toEqual([1, 2, 3, 4, 5, 6]);
  });

  // Contrôle grossier d'équilibre, sans risque d'échec aléatoire : la graine est fixe.
  it('sur 10 000 tirages entre 0 et 9, chaque chiffre sort entre 800 et 1 200 fois', () => {
    let etat = Hasard.creerHasard(2026);
    const compte = new Array<number>(10).fill(0);
    for (let i = 0; i < 10_000; i++) {
      const tirage = Hasard.tirerEntier(etat, 0, 9);
      compte[tirage.valeur]++;
      etat = tirage.etat;
    }
    for (const n of compte) {
      expect(n).toBeGreaterThanOrEqual(800);
      expect(n).toBeLessThanOrEqual(1200);
    }
  });
});

describe('hasard : graine dérivée d\'un objet et d\'une date [PROPOSITION ARCHITECTURE §3]', () => {
  it('même partie, même objet, même date : même graine', () => {
    expect(Hasard.deriverGraine(5, 'parcelle-12', 400)).toBe(Hasard.deriverGraine(5, 'parcelle-12', 400));
  });

  it('change avec l\'objet, avec la date et avec la partie', () => {
    const base = Hasard.deriverGraine(5, 'parcelle-12', 400);
    expect(Hasard.deriverGraine(5, 'parcelle-13', 400)).not.toBe(base);
    expect(Hasard.deriverGraine(5, 'parcelle-12', 401)).not.toBe(base);
    expect(Hasard.deriverGraine(6, 'parcelle-12', 400)).not.toBe(base);
  });

  it('ne dépend pas de l\'ordre des lectures', () => {
    const dansUnSens = ['a', 'b', 'c'].map((objet) => Hasard.deriverGraine(5, objet, 10));
    const dansLAutre = ['c', 'b', 'a'].map((objet) => Hasard.deriverGraine(5, objet, 10)).reverse();
    expect(dansLAutre).toEqual(dansUnSens);
  });
});
