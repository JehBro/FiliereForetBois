/**
 * Séances de soumission sous pli.
 * D-0142 : le bois rond se vend par lots indivisibles, avec un prix de retrait.
 * D-0143 : offres cachées, la plus haute au-dessus du prix de retrait l'emporte ; pas de criée.
 * D-0144 (I-0043 P1, P2, P9) : invendus, résultat publié (prix gagnant, nombre d'offres),
 * plafond de dépense par acheteur ; égalité tirée au sort de façon déterministe (R07-02 ter).
 * D-0207 M5, M6 : lots dépouillés dans l'ordre du catalogue, l'acheteur perd ceux qui dépasseraient son
 * plafond ; une offre égale au prix de retrait est refusée.
 * D-0181 : jamais de prorata, un lot va entier à un seul acheteur.
 */
import { describe, expect, it } from 'vitest';
import { Marche } from './branchement';
import type { LotEnSeance, OffreSousPli } from './contrat';
import { euros, melanger, tirageDeTest } from './fixtures';

const LOTS: LotEnSeance[] = [
  { id: 1, vendeur: 100, prixRetraitCentimes: euros(5_000) },
  { id: 2, vendeur: 100, prixRetraitCentimes: euros(8_000) },
  { id: 3, vendeur: 101, prixRetraitCentimes: euros(3_000) },
];

const OFFRES: OffreSousPli[] = [
  { acheteur: 1, lot: 1, montantCentimes: euros(6_000) },
  { acheteur: 2, lot: 1, montantCentimes: euros(7_500) },
  { acheteur: 3, lot: 1, montantCentimes: euros(4_000) },
  { acheteur: 1, lot: 2, montantCentimes: euros(7_000) }, // sous le prix de retrait
  { acheteur: 3, lot: 3, montantCentimes: euros(3_500) },
];

const depouiller = (offres = OFFRES, lots = LOTS) => Marche.depouiller(lots, offres, [], tirageDeTest(1));
const attributionDu = (lot: number, offres = OFFRES) => depouiller(offres).attributions.find((a) => a.lot === lot);

describe('la plus haute offre au-dessus du prix de retrait l\'emporte [D-0143]', () => {
  it('le lot va à la plus haute offre', () => {
    expect(attributionDu(1)?.acheteur).toBe(2);
  });

  it('l\'acheteur paie son offre (soumission au premier prix, I-0043)', () => {
    expect(attributionDu(1)?.prixCentimes).toBe(euros(7_500));
  });

  it('un lot sans offre au-dessus du prix de retrait est invendu et reste au vendeur [I-0043 P2]', () => {
    const r = depouiller();
    expect(r.invendus).toContain(2);
    expect(r.attributions.find((a) => a.lot === 2)).toBeUndefined();
  });

  it('une offre égale au prix de retrait est refusée : il faut la dépasser [D-0207 M6]', () => {
    const r = depouiller([{ acheteur: 1, lot: 3, montantCentimes: euros(3_000) }]);
    expect(r.invendus).toContain(3);
  });

  it('un lot sans aucune offre est invendu', () => {
    const r = depouiller(OFFRES.filter((o) => o.lot !== 3));
    expect(r.invendus).toContain(3);
  });

  it('le résultat publie le nombre d\'offres reçues pour chaque lot vendu [I-0043 P9]', () => {
    expect(attributionDu(1)?.nombreOffres).toBe(3);
    expect(attributionDu(3)?.nombreOffres).toBe(1);
  });
});

describe('un lot est indivisible [D-0142, D-0181]', () => {
  it('chaque lot vendu a un seul acheteur, et chaque lot est vendu ou invendu', () => {
    const r = depouiller();
    const lotsAttribues = r.attributions.map((a) => a.lot);
    expect(new Set(lotsAttribues).size).toBe(lotsAttribues.length);
    expect([...lotsAttribues, ...r.invendus].sort()).toEqual([1, 2, 3]);
  });
});

describe('égalité tirée au sort de façon déterministe [R07-02 ter, D-0136]', () => {
  const egalite: OffreSousPli[] = [
    { acheteur: 1, lot: 1, montantCentimes: euros(6_000) },
    { acheteur: 2, lot: 1, montantCentimes: euros(6_000) },
    { acheteur: 3, lot: 1, montantCentimes: euros(5_500) },
  ];
  const gagnant = (graine: number) =>
    Marche.depouiller([LOTS[0]], egalite, [], tirageDeTest(graine)).attributions[0].acheteur;

  it('le gagnant est l\'un des ex aequo', () => {
    expect([1, 2]).toContain(gagnant(3));
  });

  it('le même hasard donne le même gagnant', () => {
    expect(gagnant(7)).toBe(gagnant(7));
  });

  it('c\'est un vrai tirage : selon le hasard, chacun des ex aequo peut gagner', () => {
    const gagnants = new Set(Array.from({ length: 30 }, (_, graine) => gagnant(graine)));
    expect(gagnants).toEqual(new Set([1, 2]));
  });
});

describe('l\'ordre de dépôt des offres ne change rien [ARCHITECTURE §6, D-0136]', () => {
  it('les offres mélangées donnent le même résultat', () => {
    const reference = depouiller();
    for (const graine of [1, 2, 3]) {
      const r = Marche.depouiller(LOTS, melanger(OFFRES, graine), [], tirageDeTest(1));
      expect(new Set(r.attributions.map((a) => JSON.stringify(a)))).toEqual(
        new Set(reference.attributions.map((a) => JSON.stringify(a))),
      );
      expect([...r.invendus].sort()).toEqual([...reference.invendus].sort());
    }
  });
});

describe('plafond de dépense d\'un acheteur sur la séance [I-0043, S-0169]', () => {
  // L'acheteur 1 offre le plus sur les deux lots, mais son plafond ne couvre qu'un seul des deux.
  const lots: LotEnSeance[] = [
    { id: 1, vendeur: 100, prixRetraitCentimes: euros(1_000) },
    { id: 2, vendeur: 100, prixRetraitCentimes: euros(1_000) },
  ];
  const offres: OffreSousPli[] = [
    { acheteur: 1, lot: 1, montantCentimes: euros(8_000) },
    { acheteur: 1, lot: 2, montantCentimes: euros(7_000) },
    { acheteur: 2, lot: 1, montantCentimes: euros(6_000) },
    { acheteur: 2, lot: 2, montantCentimes: euros(6_000) },
  ];
  const r = () =>
    Marche.depouiller(lots, offres, [{ acheteur: 1, montantCentimes: euros(10_000) }], tirageDeTest(1));

  it('l\'acheteur ne dépense jamais plus que son plafond', () => {
    const depense = r()
      .attributions.filter((a) => a.acheteur === 1)
      .reduce((somme, a) => somme + a.prixCentimes, 0);
    expect(depense).toBeLessThanOrEqual(euros(10_000));
  });

  it('le lot que son plafond ne couvre plus va à l\'offre suivante', () => {
    const acheteurs = r().attributions.map((a) => a.acheteur).sort();
    expect(acheteurs).toEqual([1, 2]);
  });

  it('les lots se dépouillent dans l\'ordre du catalogue [D-0207 M5]', () => {
    // Catalogue : lot 1 puis lot 2 → l'acheteur 1 prend le lot 1 (8 000 €) et perd le lot 2.
    const dansLOrdre = r().attributions.find((a) => a.acheteur === 1)!;
    expect(dansLOrdre.lot).toBe(1);
    // Catalogue inversé : lot 2 puis lot 1 → il prend le lot 2 (7 000 €) et perd le lot 1.
    const inverse = Marche.depouiller([lots[1], lots[0]], offres, [{ acheteur: 1, montantCentimes: euros(10_000) }], tirageDeTest(1));
    expect(inverse.attributions.find((a) => a.acheteur === 1)!.lot).toBe(2);
    expect(inverse.attributions.find((a) => a.lot === 1)!.acheteur).toBe(2);
  });

  it('sans plafond, il remporte les deux lots', () => {
    const sansPlafond = Marche.depouiller(lots, offres, [], tirageDeTest(1));
    expect(sansPlafond.attributions.map((a) => a.acheteur)).toEqual([1, 1]);
  });
});
