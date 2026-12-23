import { expect, it } from 'vitest';
import { AUCUNE_VISITE, noterAbsence, noterLecture, noterResumeLu } from './visites';

const vue = (jour: number) => ({ jour, tresorerieCentimes: 100 * jour, valeurNetteCentimes: 200 * jour });

it('le résumé part de la dernière lecture, et reste jusqu\'à ce que le joueur l\'ait lu', () => {
  expect(noterAbsence(AUCUNE_VISITE).retourDepuis).toBeNull();
  const parti = noterAbsence(noterLecture(AUCUNE_VISITE, vue(10)));
  expect(parti.retourDepuis).toEqual(vue(10));
  // Il recharge la page, puis repart sans avoir lu : le résumé couvre les deux absences.
  const reparti = noterAbsence(noterLecture(parti, vue(100)));
  expect(reparti).toMatchObject({ retourDepuis: vue(10), absentDepuis: 10 });
  const lu = noterResumeLu(reparti);
  expect(lu).toMatchObject({ retourDepuis: null, absentDepuis: 10 });
  expect(noterAbsence(lu).retourDepuis).toEqual(vue(100));
});
