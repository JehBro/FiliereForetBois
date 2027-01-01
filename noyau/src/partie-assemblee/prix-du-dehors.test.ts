import { describe, expect, it } from 'vitest';
import { jourDeJeuDe, sc1, sc2 } from '../scenarios/scenarios';
import { ouvertureDesAides } from './depart-apres-klaus';
import { prixDeLaSerie } from './prix-du-dehors';

const fichier = sc1(150);
const le = jourDeJeuDe(fichier.evenement.date, fichier);
const P = { version: 'essai', valeurs: { serie_prix_pin_maritime_sc1: { '2008': 30, '2009': 10, '2010': 20, '2014': 40 } } };
const prixLe = (annee: number, mois = 7, jour = 1) => prixDeLaSerie({ nom: 'klaus', fichier, tempete: { le } }, jourDeJeuDe({ annee, mois, jour }, fichier), P);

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

it('suit l\'épicéa par palier annuel dans « Scolytes dans l\'Est », sa valeur de 2018 dès l\'ouverture (D-0375 P1)', () => {
  const scolytes = sc2(60_000, { debutMois: 4, finMois: 9 });
  const parametres = { version: 'essai', valeurs: { serie_prix_epicea_sc2: { '2018': 50, '2019': 30, '2020': 30, '2021': 40 } } };
  const le1er = (annee: number, mois: number) => prixDeLaSerie({ nom: 'scolytes', fichier: scolytes }, jourDeJeuDe({ annee, mois, jour: 1 }, scolytes), parametres);
  expect([le1er(2017, 4), le1er(2018, 4), le1er(2018, 12), le1er(2019, 1), le1er(2021, 3)]).toEqual([50, 50, 50, 30, 40]);
});

it('ouvre les aides le 1er mars 2009, au 2e mois après la tempête (D-0214 K5, D-0370 P5)', () => {
  expect(ouvertureDesAides(fichier)).toEqual({ annee: 2009, mois: 3, jour: 1 });
});
