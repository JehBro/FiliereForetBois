// Tests du développeur pour le hasard, en plus des tests du registre (tests/socle).
import { describe, expect, it } from 'vitest';
import { creerHasard, deriverGraine, tirerEntier } from './hasard';

describe('hasard : valeurs de référence', () => {
  // D-0136 : ces valeurs doivent sortir à l'identique sur le serveur, le poste
  // de développement et chaque navigateur. Elles ont été recoupées avec une
  // implémentation indépendante de xoshiro128** en Python. Si elles changent,
  // toutes les parties existantes changent : c'est une nouvelle version des règles (D-0140).
  it('graine 42 : cinq premiers mots', () => {
    let etat = creerHasard(42);
    const valeurs: number[] = [];
    for (let i = 0; i < 5; i++) {
      const tirage = tirerEntier(etat, 0, 4294967295);
      valeurs.push(tirage.valeur);
      etat = tirage.etat;
    }
    expect(valeurs).toEqual([2837322924, 544945897, 479756282, 3500138142, 339756180]);
  });

  it('graine dérivée de référence', () => {
    expect(deriverGraine(5, 'parcelle-12', 400)).toBe(4224791560);
  });
});

describe('hasard : refus', () => {
  it('refuse une graine négative, fractionnaire ou trop grande', () => {
    expect(() => creerHasard(-1)).toThrow(RangeError);
    expect(() => creerHasard(1.5)).toThrow(RangeError);
    expect(() => creerHasard(4294967296)).toThrow(RangeError);
  });

  it('refuse des bornes inversées ou non entières', () => {
    const etat = creerHasard(1);
    expect(() => tirerEntier(etat, 5, 4)).toThrow(RangeError);
    expect(() => tirerEntier(etat, 0, 2.5)).toThrow(RangeError);
  });

  it('refuse un intervalle de plus de 2^32 valeurs', () => {
    expect(() => tirerEntier(creerHasard(1), 0, 4294967296)).toThrow(RangeError);
  });

  it('accepte un intervalle réduit à une seule valeur', () => {
    expect(tirerEntier(creerHasard(1), 7, 7).valeur).toBe(7);
  });

  it('refuse une date de jeu négative pour une graine dérivée', () => {
    expect(() => deriverGraine(5, 'parcelle-12', -1)).toThrow(RangeError);
  });
});
