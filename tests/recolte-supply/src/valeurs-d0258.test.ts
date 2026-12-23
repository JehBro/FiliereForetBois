/** Équipes de chantier (D-0258) : machines + salariés ; une équipe incomplète ne travaille pas. Paramètres 2026-12-23.6. */
import { describe, expect, it } from 'vitest';
import { Recolte } from './branchement';

describe('Équipes de chantier [D-0258]', () => {
  it('mécanisée : une abatteuse, un porteur, deux salariés, 1 500 m³ par mois', () => {
    expect(Recolte.manquesDeLEquipe('mecanisee', { abatteuse: 1, porteur: 1, salaries: 2 })).toEqual({});
    expect(Recolte.capaciteMensuelle('mecanisee', { abatteuse: 1, porteur: 1, salaries: 2 })).toBe(1500);
  });

  it('manuelle : deux équipements de bûcheron, un débusqueur, trois salariés, 400 m³', () => {
    expect(Recolte.capaciteMensuelle('manuelle', { equipement_bucheron: 2, debusqueur: 1, salaries: 3 })).toBe(400);
  });

  it('câble : un câble-mât, deux équipements, trois salariés, 600 m³', () => {
    expect(Recolte.capaciteMensuelle('cable', { cable_mat: 1, equipement_bucheron: 2, salaries: 3 })).toBe(600);
  });

  it('cheval : un cheval, un équipement, deux salariés, 150 m³', () => {
    expect(Recolte.capaciteMensuelle('cheval', { cheval: 1, equipement_bucheron: 1, salaries: 2 })).toBe(150);
  });

  it('une équipe incomplète ne travaille pas, et l’on sait ce qui manque', () => {
    expect(Recolte.capaciteMensuelle('mecanisee', { abatteuse: 1, salaries: 2 })).toBe(0);
    expect(Recolte.manquesDeLEquipe('mecanisee', { abatteuse: 1, salaries: 1 })).toEqual({ porteur: 1, salaries: 1 });
  });

  it('du matériel en plus ne travaille pas plus vite', () => {
    expect(Recolte.capaciteMensuelle('cheval', { cheval: 2, equipement_bucheron: 3, salaries: 5 })).toBe(150);
  });
});
