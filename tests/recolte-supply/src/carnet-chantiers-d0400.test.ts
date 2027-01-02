/** Carnet de chantiers (D-0400, R-112). La date promise et sa pénalité sont testées avec D-0293 P7 (marche-argent). */
import { describe, expect, it } from 'vitest';
import { Pilotage } from './branchement';

describe('Carnet de chantiers [D-0400]', () => {
  it('pendant la semaine, le chantier attend l\'équipe à qui il est donné, même si d\'autres sont libres', () => {
    expect(Pilotage.equipeDuChantier({ equipeAffectee: 'e1', semaineTerminee: false, equipesLibres: ['e2', 'e3'] })).toBe('e1');
  });

  it('la semaine finie, il va à la première équipe libre', () => {
    expect(Pilotage.equipeDuChantier({ equipeAffectee: 'e1', semaineTerminee: true, equipesLibres: ['e2', 'e3'] })).toBe('e2');
  });

  it('la semaine finie et aucune équipe libre : personne', () => {
    expect(Pilotage.equipeDuChantier({ equipeAffectee: 'e1', semaineTerminee: true, equipesLibres: [] })).toBeNull();
  });

  it('les machines suivent leur équipe', () => {
    expect(Pilotage.machinesDuChantier('e2', { e1: ['abatteuse-1'], e2: ['abatteuse-2', 'porteur-2'] })).toEqual(['abatteuse-2', 'porteur-2']);
  });

  it('le tableau des quatre semaines disparaît pendant un arrêt', () => {
    expect(Pilotage.tableauDesQuatreSemainesVisible(true)).toBe(false);
    expect(Pilotage.tableauDesQuatreSemainesVisible(false)).toBe(true);
  });
});
