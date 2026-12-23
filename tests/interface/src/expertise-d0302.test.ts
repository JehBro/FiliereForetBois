/** Ce que montre une parcelle sans expertise (D-0302, amende D-0265 P3 et P4). Indicatif (D-0185). */
import { describe, expect, it } from 'vitest';
import { Interface } from './branchement';

describe('Parcelle sans expertise [D-0302]', () => {
  const etat = {
    surfaceHa: 12,
    type: 'futaie_reguliere_resineuse',
    essencePrincipale: 'douglas',
    classeDAgeOuDeCapital: '40-60 ans',
    classeDExploitabilite: 'moyenne',
    volumeM3: 3_600,
    volumesParClasseDeDiametre: { '30': 1_200, '40': 2_400 },
  };

  it('seulement surface, type, essence principale, classe d’âge ou de capital et classe d’exploitabilité', () => {
    expect(Interface.ficheSansExpertise(etat)).toEqual({
      surfaceHa: 12,
      type: 'futaie_reguliere_resineuse',
      essencePrincipale: 'douglas',
      classeDAgeOuDeCapital: '40-60 ans',
      classeDExploitabilite: 'moyenne',
    });
  });

  it('ni volume ni diamètres', () => {
    const fiche = Interface.ficheSansExpertise(etat) as unknown as Record<string, unknown>;
    expect(fiche.volumeM3).toBeUndefined();
    expect(fiche.volumesParClasseDeDiametre).toBeUndefined();
  });

  it('une expertise est datée et son âge s’affiche', () => {
    expect(Interface.ageDeLExpertise(100, 465)).toBe(365);
  });
});
