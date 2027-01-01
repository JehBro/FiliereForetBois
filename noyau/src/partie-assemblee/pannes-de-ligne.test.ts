// Les grosses pannes d'une ligne (D-0392 P2). Tests du développeur, avec des fréquences inventées.

import { describe, expect, it } from 'vitest';
import { debitDesJoursSansPanne, joursPerdusParLesPannes } from '../scierie/transformation';
import { JOURS_DE_SCIAGE_PAR_AN, partPerdue } from './pannes-de-ligne';

const PANNES = { grosse_nombre: 20, grosse_duree_jours: 0.5, tres_grosse_nombre: 10, tres_grosse_duree_jours: 1 };

describe('les pannes de ligne', () => {
  it('sur tous les tirages possibles, leur nombre et le débit moyen de l’année sont tenus', () => {
    const TIRAGES = 100_000;
    const pertes = Array.from({ length: TIRAGES }, (_, n) => partPerdue(PANNES, n / TIRAGES));
    const parAn = (perte: number) => (pertes.filter((x) => x === perte).length / TIRAGES) * JOURS_DE_SCIAGE_PAR_AN;
    expect(parAn(1)).toBeCloseTo(10, 1);
    expect(parAn(0.5)).toBeCloseTo(20, 1);
    const sansPanne = debitDesJoursSansPanne(1, JOURS_DE_SCIAGE_PAR_AN, joursPerdusParLesPannes(PANNES));
    expect(pertes.reduce((s, perte) => s + sansPanne * (1 - perte), 0) / TIRAGES).toBeCloseTo(1, 3);
  });
});
