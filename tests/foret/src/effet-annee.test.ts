/**
 * Effet année : multiplicateur de croissance par région, tiré autour de 1 avec
 * la graine de la partie. R03-13, D-0152 C1, U-0126, D-0136.
 * La modulation par essence (`sensibilite_climat`) n'a pas de formule décidée : non testée.
 */
import { describe, expect, it } from 'vitest';
import { Climat } from './branchement';

const ECART_DE_TEST = 0.08; // ordre de grandeur de R03-13, valeur de test

describe('effet année [D-0152 C1]', () => {
  it('même partie, même région, même année : même effet', () => {
    expect(Climat.effetAnnee(7, 'R1', 12, ECART_DE_TEST)).toBe(Climat.effetAnnee(7, 'R1', 12, ECART_DE_TEST));
  });

  it('change d\'une année à l\'autre et d\'une région à l\'autre', () => {
    const base = Climat.effetAnnee(7, 'R1', 12, ECART_DE_TEST);
    expect(Climat.effetAnnee(7, 'R1', 13, ECART_DE_TEST)).not.toBe(base);
    expect(Climat.effetAnnee(7, 'R2', 12, ECART_DE_TEST)).not.toBe(base);
  });

  it('une autre partie a d\'autres années', () => {
    const suite = (graine: number) => [1, 2, 3, 4, 5].map((annee) => Climat.effetAnnee(graine, 'R1', annee, ECART_DE_TEST));
    expect(suite(8)).not.toEqual(suite(7));
  });

  it('sur 2 000 années, la moyenne est proche de 1 et l\'écart-type proche de ecart_effet_annee', () => {
    const tirages = Array.from({ length: 2000 }, (_, annee) => Climat.effetAnnee(7, 'R1', annee + 1, ECART_DE_TEST));
    const moyenne = tirages.reduce((a, b) => a + b, 0) / tirages.length;
    const ecartType = Math.sqrt(tirages.reduce((somme, x) => somme + (x - moyenne) ** 2, 0) / tirages.length);
    expect(moyenne).toBeGreaterThan(0.99);
    expect(moyenne).toBeLessThan(1.01);
    expect(ecartType).toBeGreaterThan(ECART_DE_TEST * 0.85);
    expect(ecartType).toBeLessThan(ECART_DE_TEST * 1.15);
  });

  it('un écart nul donne toujours 1', () => {
    expect(Climat.effetAnnee(7, 'R1', 3, 0)).toBe(1);
  });
});
