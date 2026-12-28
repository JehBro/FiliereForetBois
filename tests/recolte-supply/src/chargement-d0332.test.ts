/** Lieu de chargement, places de dépôt, arrêt des chantiers (D-0332). Paramètres 2026-12-28.2. */
import { describe, expect, it } from 'vitest';
import { Exploitation, Transport } from './branchement';

describe('Lieu de chargement [D-0332 P1]', () => {
  it('route empierrée à moins de 500 m : une place de dépôt au bord de la route', () => {
    expect(Transport.lieuDeChargement(300, 500)).toBe('place_route_empierree');
  });

  it('à 500 m pile, encore la place au bord de la route [précision]', () => {
    expect(Transport.lieuDeChargement(500, 500)).toBe('place_route_empierree');
  });

  it('sinon, une piste', () => {
    expect(Transport.lieuDeChargement(800, 500)).toBe('piste');
  });
});

describe('Places de dépôt pleines [D-0332 P2]', () => {
  it('le lot va sur la place s’il y tient, sinon sur une piste', () => {
    expect(Transport.ouAttendLeLot(80, 120)).toBe('place_route_empierree');
    expect(Transport.ouAttendLeLot(150, 120)).toBe('piste');
  });
});

describe('Arrêt des chantiers [D-0332 P3, P4]', () => {
  it('pendant la période humide, dans toutes les parcelles', () => {
    expect(Exploitation.chantiersPossibles(true, false)).toBe(false);
  });

  it('les jours de danger de feu extrême', () => {
    expect(Exploitation.chantiersPossibles(false, true)).toBe(false);
  });

  it('sinon, les chantiers avancent', () => {
    expect(Exploitation.chantiersPossibles(false, false)).toBe(true);
  });
});
