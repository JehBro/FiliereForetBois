import { expect, it } from 'vitest';
import { resumerLesVieillesAnnees } from './journal-du-joueur';

const ANNEE = 365;

it('le journal garde dix années détaillées, puis compte ce qui est arrivé chaque année (D-0269)', () => {
  const nouvelles = [0, 10, ANNEE, 10 * ANNEE].map((jour) => ({ jour, unite: 1, nom: 'coupe_vendue' as const }));
  const neufAns = resumerLesVieillesAnnees({ nouvelles, bilans: {} }, 9 * ANNEE, 10);
  expect(neufAns).toEqual({ nouvelles, bilans: {} });
  const dixAns = resumerLesVieillesAnnees({ nouvelles, bilans: {} }, 10 * ANNEE, 10);
  expect(dixAns.nouvelles.map((n) => n.jour)).toEqual([ANNEE, 10 * ANNEE]);
  expect(dixAns.bilans).toEqual({ 1: { coupe_vendue: 2 } });
  const onzeAns = resumerLesVieillesAnnees(dixAns, 11 * ANNEE, 10);
  expect(onzeAns.bilans).toEqual({ 1: { coupe_vendue: 2 }, 2: { coupe_vendue: 1 } });
});
