import { describe, expect, it } from 'vitest';
import { sc1 } from '../scenarios/scenarios';
import { jourDeJeuDe, ouvertureDesAides } from './depart-du-scenario';
import { prixDeLaSerie } from './prix-du-dehors';

const fichier = sc1(150);
const le = jourDeJeuDe(fichier.evenement.date, fichier);
const P = { version: 'essai', valeurs: { serie_prix_pin_maritime_sc1: { '2008': 30, '2009': 10, '2010': 20, '2014': 40 } } };
const prixLe = (annee: number, mois = 7, jour = 1) => prixDeLaSerie({ nom: 'klaus', fichier, tempete: { le } as never }, jourDeJeuDe({ annee, mois, jour }, fichier), P);

describe('le prix du dehors dans « Après Klaus » (D-0370 P1)', () => {
  it('suit les années de la série, et une droite entre deux années connues', () => {
    expect([2008, 2009, 2010, 2012, 2014].map((annee) => prixLe(annee))).toEqual([30, 10, 20, 30, 40]);
  });

  it('garde la valeur la plus proche hors de la série', () => {
    expect([prixLe(2007), prixLe(2020)]).toEqual([30, 40]);
  });

  it('ne baisse pas avant la tempête, qui reste une surprise (D-0214 K3)', () => {
    expect([prixLe(2009, 1, 23), prixLe(2009, 1, 24)]).toEqual([30, 10]);
  });
});

it('ouvre les aides le 1er mars 2009, au 2e mois après la tempête (D-0214 K5, D-0370 P5)', () => {
  expect(ouvertureDesAides(fichier)).toEqual({ annee: 2009, mois: 3, jour: 1 });
});
