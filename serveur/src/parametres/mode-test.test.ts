import { describe, expect, it } from 'vitest';
import { creerMondeDEssai, surcharger, valeur } from './mode-test';

const fichier = [{ nom: 'x', valeur: 1, unite: 'u', source: 'sans source', version: '1' }];

describe('mode test : cas limites', () => {
  it('la dernière surcharge posée l\'emporte', () => {
    let monde = creerMondeDEssai('administrateur');
    monde = surcharger(monde, 'x', 2, 'a', 'administrateur');
    monde = surcharger(monde, 'x', 3, 'a', 'administrateur');
    expect(valeur(fichier, monde, 'x')).toBe(3);
  });

  it('un paramètre absent du fichier est signalé', () => {
    expect(() => valeur(fichier, { essai: false, surcharges: [] }, 'inconnu')).toThrow(/absent/);
  });
});
