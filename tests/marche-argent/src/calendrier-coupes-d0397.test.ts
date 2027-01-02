/** Calendrier de coupes à la main, assisté et automatique (D-0397, R-110). */
import { describe, expect, it } from 'vitest';
import { Forets } from './branchement';

describe('Calendrier de coupes [D-0397]', () => {
  it('une coupe à la fois par forêt', () => {
    expect(Forets.peutProgrammerUneCoupe(0, 3)).toBe(true);
    expect(Forets.peutProgrammerUneCoupe(1, 3)).toBe(false);
  });

  it('dans l\'un des onze mois qui suivent, pas au-delà', () => {
    expect(Forets.peutProgrammerUneCoupe(0, 11)).toBe(true);
    expect(Forets.peutProgrammerUneCoupe(0, 12)).toBe(false);
  });

  it('assisté : le mois proposé est celui où le bassin vend le moins', () => {
    expect(Forets.moisProposePourLaCoupe([900, 800, 650, 300, 500, 700, 900, 950, 1_000, 880, 760])).toBe(3);
  });

  it('forêt rattachée à une scierie du joueur : livraison ; sinon : séance, même gérée pour un autre', () => {
    expect(Forets.voieDeLaCoupeProgrammee({ rattacheeAUneScierieDuJoueur: true, gereePourUnAutre: false })).toBe('livraison');
    expect(Forets.voieDeLaCoupeProgrammee({ rattacheeAUneScierieDuJoueur: false, gereePourUnAutre: false })).toBe('seance');
    expect(Forets.voieDeLaCoupeProgrammee({ rattacheeAUneScierieDuJoueur: true, gereePourUnAutre: true })).toBe('livraison');
    expect(Forets.voieDeLaCoupeProgrammee({ rattacheeAUneScierieDuJoueur: false, gereePourUnAutre: true })).toBe('seance');
  });

  it('l\'automatique est désactivé au départ', () => {
    expect(Forets.automatiqueDesCoupesAuDepart()).toBe(false);
  });

  it('activé, il ne met en vente que les coupes du plan agréé prévues cette année', () => {
    const coupes = [
      { id: 'a', anneePrevue: 2027, duPlanAgree: true },
      { id: 'b', anneePrevue: 2028, duPlanAgree: true },
      { id: 'c', anneePrevue: 2027, duPlanAgree: false },
    ];
    expect(Forets.coupesMisesEnVenteParLAutomatique(true, coupes, 2027)).toEqual(['a']);
  });

  it('désactivé, il ne met rien en vente', () => {
    expect(Forets.coupesMisesEnVenteParLAutomatique(false, [{ id: 'a', anneePrevue: 2027, duPlanAgree: true }], 2027)).toEqual([]);
  });
});
