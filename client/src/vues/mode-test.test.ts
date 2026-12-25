import { describe, expect, it } from 'vitest';
import { chercher, estRegle, valeurEnTexte, valeurSaisie, type ParametreDuJeu } from './mode-test';

const parametre = (nom: string, valeur: unknown, valeurDuFichier = valeur): ParametreDuJeu => ({ nom, unite: 'u', valeur, valeurDuFichier });

describe('mode test (V15)', () => {
  it('une valeur se lit comme elle s\'est écrite', () => {
    for (const valeur of [0.25, 3, [1, 2], { a: { b: 0.5 } }, 'texte', true]) expect(valeurSaisie(valeurEnTexte(valeur), valeur)).toEqual(valeur);
    expect(valeurSaisie('', 3)).toBeUndefined();
    expect(valeurSaisie('trois', 3)).toBeUndefined();
    expect(valeurSaisie('{a:', {})).toBeUndefined();
  });

  it('sans recherche, seuls les réglages changés ; sinon chaque mot compte', () => {
    const liste = [parametre('vitesse_max', 20, 10 as never), parametre('vitesse_moyenne', 1), parametre('prix_max', 1)];
    expect(estRegle(liste[0])).toBe(true);
    expect(chercher(liste, ' ').trouves.map((x) => x.nom)).toEqual(['vitesse_max']);
    expect(chercher(liste, 'max Vitesse').trouves.map((x) => x.nom)).toEqual(['vitesse_max']);
    expect(chercher(Array.from({ length: 50 }, (_, i) => parametre(`x_${i}`, 1)), 'x').caches).toBe(10);
  });
});
