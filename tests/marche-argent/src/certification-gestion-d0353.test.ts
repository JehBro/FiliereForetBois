/** Certification, gestion pour autrui, réunion de peuplements (D-0353). Paramètres 2026-12-28.16. */
import { describe, expect, it } from 'vitest';
import { Certification, Forets } from './branchement';
import { verifierRefus } from './fixtures';

const table = { general: 5, montagne: 2, taillis_peupleraie_plantation_resineuse: 10 };

describe('Certification [D-0353 P2]', () => {
  it('coupe rase : 5 ha en général, 2 ha en montagne, 10 ha pour taillis, peupleraies et plantations résineuses', () => {
    expect(Certification.surfaceMaxCoupeRaseCertifiee('general', table)).toBe(5);
    expect(Certification.surfaceMaxCoupeRaseCertifiee('montagne', table)).toBe(2);
    expect(Certification.surfaceMaxCoupeRaseCertifiee('taillis_peupleraie_plantation_resineuse', table)).toBe(10);
  });

  it('le seuil le plus strict l’emporte : plantation résineuse en montagne, 2 ha [précision]', () => {
    expect(Certification.surfaceMaxCoupeRasePourUneForet(true, true, table)).toBe(2);
    expect(Certification.surfaceMaxCoupeRasePourUneForet(false, true, table)).toBe(10);
    expect(Certification.surfaceMaxCoupeRasePourUneForet(false, false, table)).toBe(5);
  });

  it('une coupe sanitaire ne compte pas', () => {
    expect(Certification.compteDansLaLimiteDeCoupeRase(true)).toBe(false);
    expect(Certification.compteDansLaLimiteDeCoupeRase(false)).toBe(true);
  });

  it('une infraction suspend la certification un an', () => {
    expect(Certification.certificationSuspendue(0.5, 1)).toBe(true);
    expect(Certification.certificationSuspendue(1.5, 1)).toBe(false);
  });
});

describe('Gestion pour autrui [D-0353 P4]', () => {
  it('le bot gestionnaire coupe au plus l’accroissement annuel', () => {
    expect(Forets.volumeMaxParAnEnGestionPourAutrui(320)).toBe(320);
  });

  it('un A1 ou A2 qui ne gère pas lui-même publie une offre avec 5 % de chance par an', () => {
    expect(Forets.publieUneOffreDeGestion('A1', false, 0.03, 0.05)).toBe(true);
    expect(Forets.publieUneOffreDeGestion('A2', false, 0.08, 0.05)).toBe(false);
  });

  it('celui qui gère lui-même, ou un A3, A4, n’en publie pas', () => {
    expect(Forets.publieUneOffreDeGestion('A1', true, 0.01, 0.05)).toBe(false);
    expect(Forets.publieUneOffreDeGestion('A3', false, 0.01, 0.05)).toBe(false);
  });
});

describe('Réunir deux peuplements [D-0353 P5]', () => {
  it('même type : âge moyen pondéré par la surface, 30 ans sur 3 ha et 50 ans sur 1 ha → 35 ans sur 4 ha', () => {
    expect(Forets.reunirDeuxPeuplements({ type: 'futaie_reguliere_resineuse', ageAns: 30, surfaceHa: 3 }, { type: 'futaie_reguliere_resineuse', ageAns: 50, surfaceHa: 1 })).toEqual({
      type: 'futaie_reguliere_resineuse',
      ageAns: 35,
      surfaceHa: 4,
    });
  });

  it('deux types différents ne se réunissent pas', () => {
    verifierRefus(() => Forets.reunirDeuxPeuplements({ type: 'futaie_reguliere_resineuse', ageAns: 30, surfaceHa: 3 }, { type: 'taillis', ageAns: 20, surfaceHa: 1 }));
  });
});
