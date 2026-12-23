import { describe, expect, it } from 'vitest';
import { cleDuJeu, lireListe, lireTable, lireTableParEssence, type Parametres } from './lecture';

const p: Parametres = {
  version: 'essai',
  valeurs: {
    appetence: { 'feuillus et sapin': 1, 'douglas, épicéa, pins': 0.5 },
    chance: { 'piste DFCI': 0.6, 'pare-feu': 0.8 },
    bornes: [2, 12],
    texte: 'pas une table',
  },
};

describe('lecture des tables du fichier', () => {
  it('écrit les clés du registre comme le jeu : sans accent, sans espace ni tiret', () => {
    expect(cleDuJeu('pin maritime')).toBe('pin_maritime');
    expect(cleDuJeu('piste DFCI')).toBe('piste_dfci');
    expect(cleDuJeu('pare-feu')).toBe('pare_feu');
    expect(cleDuJeu('très rare')).toBe('tres_rare');
  });

  it('une clé qui regroupe plusieurs essences donne sa valeur à chacune', () => {
    expect(lireTableParEssence(p, 'appetence')).toEqual({ feuillus: 1, sapin: 1, douglas: 0.5, epicea: 0.5, pins: 0.5 });
  });

  it('refuse une table absente ou mal formée', () => {
    expect(() => lireTable(p, 'texte')).toThrow(/table/);
    expect(() => lireTable(p, 'absent')).toThrow(/absent/);
    expect(lireListe(p, 'bornes')).toEqual([2, 12]);
    expect(() => lireListe(p, 'chance')).toThrow(/liste/);
  });
});
