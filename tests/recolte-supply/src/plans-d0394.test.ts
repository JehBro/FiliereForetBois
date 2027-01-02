/** Plans d'achats, de chantiers et de camions (D-0394, R-109). */
import { describe, expect, it } from 'vitest';
import { Pilotage } from './branchement';

describe('Plans fixés à l\'avance [D-0394]', () => {
  it('achats et chantiers : jusqu\'à quatre semaines à l\'avance, pas cinq', () => {
    expect(Pilotage.semainePeutEtreFixee('achats', 4)).toBe(true);
    expect(Pilotage.semainePeutEtreFixee('chantiers', 4)).toBe(true);
    expect(Pilotage.semainePeutEtreFixee('achats', 5)).toBe(false);
  });

  it('camions : trois semaines à l\'avance, pas quatre', () => {
    expect(Pilotage.semainePeutEtreFixee('camions', 3)).toBe(true);
    expect(Pilotage.semainePeutEtreFixee('camions', 4)).toBe(false);
  });

  it('une semaine d\'achats fixée remplace la consigne C2', () => {
    expect(Pilotage.achatsVoulusDeLaSemaine(1_200, 800, 0)).toBe(1_200);
  });

  it('non fixée, la consigne C2 s\'applique', () => {
    expect(Pilotage.achatsVoulusDeLaSemaine(null, 800, 0)).toBe(800);
  });

  it('les achats non trouvés ne passent pas à la semaine suivante', () => {
    expect(Pilotage.achatsVoulusDeLaSemaine(1_200, 800, 300)).toBe(1_200);
    expect(Pilotage.achatsVoulusDeLaSemaine(null, 800, 300)).toBe(800);
  });

  it('cocher un chantier ne le fait pas passer devant les autres', () => {
    const file = [
      { id: 'a', coche: false },
      { id: 'b', coche: false },
      { id: 'c', coche: true },
    ];
    expect(Pilotage.ordreDeLaFileDesChantiers(file)).toEqual(['a', 'b', 'c']);
  });

  it('repasser en automatique garde les camions déjà réservés', () => {
    const reservations = [
      { semaine: 1, voyages: 12 },
      { semaine: 2, voyages: 8 },
    ];
    expect(Pilotage.camionsApresRetourEnAutomatique(reservations)).toEqual(reservations);
  });
});
