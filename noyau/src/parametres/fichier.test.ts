// Tests du développeur pour le fichier de paramètres, en plus des tests du registre (tests/socle).
import { describe, expect, it } from 'vitest';
import { parametresEffectifs, validerFichier, type FichierParametres } from './fichier';
import { lireBooleen, lireEntier, lireNombre } from './lecture';

const fichier: FichierParametres = {
  version: 'essai-1',
  entrees: [
    { nom: 'vitesse_max', valeur: 10, unite: 'an / jour réel', source: 'provisoire', version: 'essai-1' },
    { nom: 'jour_semaine_depart', valeur: 3, unite: 'jour', source: 'S-0001', portee: 'scenario', version: 'essai-1' },
  ],
};

describe('validation des sources', () => {
  it('refuse une source qui n\'a ni la forme S-xxxx ni une mention prévue', () => {
    const faux = { ...fichier, entrees: [{ ...fichier.entrees[0], source: 'mon voisin' }] };
    expect(validerFichier(faux)).toHaveLength(1);
  });

  it('accepte « à dire d\'expert »', () => {
    const expert = { ...fichier, entrees: [{ ...fichier.entrees[0], source: 'à dire d\'expert' }] };
    expect(validerFichier(expert)).toEqual([]);
  });

  it('refuse un fichier sans version', () => {
    expect(validerFichier({ ...fichier, version: '' }).length).toBeGreaterThan(0);
  });
});

describe('paramètres effectifs', () => {
  it('refuse une surcharge inconnue même dans une partie publique', () => {
    expect(() => parametresEffectifs(fichier, 'publique', [{ nom: 'inconnu', valeur: 1 }])).toThrow(/inconnu/);
  });

  it('refuse un fichier invalide', () => {
    const faux = { ...fichier, entrees: [{ ...fichier.entrees[0], source: '' }] };
    expect(() => parametresEffectifs(faux, 'publique', [])).toThrow(/invalide/);
  });

  it('ne modifie pas le fichier reçu', () => {
    const copie = JSON.parse(JSON.stringify(fichier));
    parametresEffectifs(fichier, 'essai', [{ nom: 'vitesse_max', valeur: 50 }], [{ nom: 'jour_semaine_depart', valeur: 0 }]);
    expect(fichier).toEqual(copie);
  });
});

describe('lecture par le noyau', () => {
  const parametres = { version: 'x', valeurs: { entier: 3, decimal: 0.5, vrai: true, texte: 'a' } };

  it('refuse un type inattendu', () => {
    expect(() => lireNombre(parametres, 'texte')).toThrow(/texte/);
    expect(() => lireEntier(parametres, 'decimal')).toThrow(/decimal/);
    expect(() => lireBooleen(parametres, 'entier')).toThrow(/entier/);
  });

  it('lit les valeurs bien typées', () => {
    expect(lireEntier(parametres, 'entier')).toBe(3);
    expect(lireBooleen(parametres, 'vrai')).toBe(true);
  });
});
