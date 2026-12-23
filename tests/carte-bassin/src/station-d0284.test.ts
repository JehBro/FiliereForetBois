/** Sols et exploitabilité (D-0284 P3, P4). Paramètres 2026-12-23.15. */
import { describe, expect, it } from 'vitest';
import { Station } from './branchement';

describe('Sols [D-0284 P3]', () => {
  it('superficiel sous 35 cm', () => {
    expect(Station.solSuperficiel(30)).toBe(true);
    expect(Station.solSuperficiel(60)).toBe(false);
  });

  it('engorgé si une trace d’hydromorphie apparaît avant 50 cm', () => {
    expect(Station.solEngorge(40)).toBe(true);
    expect(Station.solEngorge(70)).toBe(false);
    expect(Station.solEngorge(null)).toBe(false);
  });
});

describe('Exploitabilité [D-0284 P4]', () => {
  it('distance : 0 point près de la route, 1 vers 300 m, 2 vers 700 m, 3 au-delà de 1 km', () => {
    expect(Station.pointsDExploitabilite(100, 5, false)).toBe(0);
    expect(Station.pointsDExploitabilite(300, 5, false)).toBe(1);
    expect(Station.pointsDExploitabilite(700, 5, false)).toBe(2);
    expect(Station.pointsDExploitabilite(1500, 5, false)).toBe(3);
  });

  it('pente : 1 point entre 15 et 30 %, 2 au-delà ; 1 de plus si impraticable', () => {
    expect(Station.pointsDExploitabilite(100, 20, false)).toBe(1);
    expect(Station.pointsDExploitabilite(100, 40, false)).toBe(2);
    expect(Station.pointsDExploitabilite(1500, 40, true)).toBe(6);
  });

  it('chaque borne est la borne basse de sa classe, incluse : 200, 500 et 1 000 m pile ; 15 et 30 % pile', () => {
    expect(Station.pointsDExploitabilite(199, 0, false)).toBe(0);
    expect(Station.pointsDExploitabilite(200, 0, false)).toBe(1);
    expect(Station.pointsDExploitabilite(500, 0, false)).toBe(2);
    expect(Station.pointsDExploitabilite(1000, 0, false)).toBe(3);
    expect(Station.pointsDExploitabilite(0, 15, false)).toBe(1);
    expect(Station.pointsDExploitabilite(0, 30, false)).toBe(2);
  });

  it('classes : 0-1 facile, 2 moyenne, 3 difficile, 4 et plus très difficile', () => {
    expect(Station.classeDExploitabilite(1, false)).toBe('facile');
    expect(Station.classeDExploitabilite(2, false)).toBe('moyenne');
    expect(Station.classeDExploitabilite(3, false)).toBe('difficile');
    expect(Station.classeDExploitabilite(6, false)).toBe('tres_difficile');
  });

  it('un itinéraire impossible à créer rend l’unité très difficile, même à 0 point', () => {
    expect(Station.classeDExploitabilite(0, true)).toBe('tres_difficile');
  });
});

describe('Unités très difficiles [D-0301 P2]', () => {
  it('une unité « très difficile » n’est jamais mise en vente', () => {
    expect(Station.peutEtreMiseEnVente('tres_difficile')).toBe(false);
    expect(Station.peutEtreMiseEnVente('difficile')).toBe(true);
    expect(Station.peutEtreMiseEnVente('facile')).toBe(true);
  });
});
