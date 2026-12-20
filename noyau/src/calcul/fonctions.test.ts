// Tests du développeur pour les fonctions mathématiques déterministes.
import { describe, expect, it } from 'vitest';
import { exponentielle, logarithme, puissance } from './fonctions';

describe('précision : écart relatif sous 1e-14 avec les fonctions du moteur', () => {
  const ecartRelatif = (obtenu: number, attendu: number) => Math.abs(obtenu - attendu) / Math.abs(attendu);

  it('exponentielle de -50 à 50', () => {
    for (let x = -50; x <= 50; x += 0.37) expect(ecartRelatif(exponentielle(x), Math.exp(x))).toBeLessThan(1e-14);
  });

  it('logarithme de 1e-6 à 1e6', () => {
    for (let x = 1e-6; x <= 1e6; x *= 1.7) {
      const attendu = Math.log(x);
      if (Math.abs(attendu) > 1e-3) expect(ecartRelatif(logarithme(x), attendu)).toBeLessThan(1e-14);
    }
  });

  it('puissance sur les valeurs des courbes de croissance', () => {
    for (const base of [0.001, 0.2, 0.5, 0.9, 0.999]) {
      for (const exposant of [1.1, 1.2, 1.5, 1.7, 2.9, 3.9]) {
        expect(ecartRelatif(puissance(base, exposant), Math.pow(base, exposant))).toBeLessThan(1e-13);
      }
    }
  });
});

describe('cas limites', () => {
  it('exponentielle de 0 vaut exactement 1, logarithme de 1 vaut exactement 0', () => {
    expect(exponentielle(0)).toBe(1);
    expect(logarithme(1)).toBe(0);
  });

  it('0 à une puissance positive vaut 0', () => {
    expect(puissance(0, 1.7)).toBe(0);
  });

  it('refuse les arguments hors domaine', () => {
    expect(() => logarithme(0)).toThrow(RangeError);
    expect(() => puissance(-1, 2)).toThrow(RangeError);
    expect(() => puissance(0, 0)).toThrow(RangeError);
    expect(() => exponentielle(Number.NaN)).toThrow(RangeError);
  });
});

describe('valeurs de référence [D-0136]', () => {
  // Ces doubles exacts doivent sortir à l'identique dans tous les moteurs.
  it('exponentielle(-1,26), logarithme(7), puissance(0,5 ; 1,7)', () => {
    expect([exponentielle(-1.26), logarithme(7), puissance(0.5, 1.7)]).toEqual(VALEURS_DE_REFERENCE);
  });
});

// Calculées sous Node 22. Elles diffèrent parfois au dernier chiffre de Math.exp ou Math.log de V8 :
// c'est attendu, seule compte leur identité d'un moteur à l'autre.
const VALEURS_DE_REFERENCE = [0.2836540264997703, 1.945910149055313, 0.3077861033362291];
