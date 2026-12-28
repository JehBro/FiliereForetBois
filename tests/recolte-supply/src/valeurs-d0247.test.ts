/** Paramètres et règles de la récolte (D-0247), avec les valeurs du fichier de paramètres du registre (version 2026-12-23.1). */
import { describe, expect, it } from 'vitest';
import { Recolte } from './branchement';

describe('coût d’abattage et de débardage [D-0247 P1]', () => {
  it('mécanisable : tiré uniformément entre 20 et 37 €/m³, plus 4 € d’organisation', () => {
    expect(Recolte.coutAbattageDebardageM3('mecanisable', 0)).toBeCloseTo(24, 9);
    expect(Recolte.coutAbattageDebardageM3('mecanisable', 0.5)).toBeCloseTo(32.5, 9);
  });

  it('câble : entre 35 et 60 €/m³, plus 4', () => {
    expect(Recolte.coutAbattageDebardageM3('cable', 0)).toBeCloseTo(39, 9);
    expect(Recolte.coutAbattageDebardageM3('cable', 0.9999)).toBeLessThanOrEqual(64);
  });
});

describe('qualité [D-0247 P5]', () => {
  it('sans martelage, une chance de 0,15 de se tromper d’une classe', () => {
    expect(Recolte.classeAnnoncee('Q2', false, 0.1, 0.9)).not.toBe('Q2');
    expect(['Q1', 'Q3']).toContain(Recolte.classeAnnoncee('Q2', false, 0.1, 0.9));
    expect(Recolte.classeAnnoncee('Q2', false, 0.2, 0.9)).toBe('Q2');
  });

  it('avec un martelage payant, la chance tombe à 0,05', () => {
    expect(Recolte.classeAnnoncee('Q2', true, 0.1, 0.9)).toBe('Q2');
    expect(Recolte.classeAnnoncee('Q2', true, 0.04, 0.9)).not.toBe('Q2');
  });

  it('feuillus : prix de départ par rapport à Q2 : Q1 1,5 ; Q3 0,7 ; rebut 0,4', () => {
    expect(Recolte.prixDeReferenceDeLaClasse(100, 'Q1', 'feuillus')).toBeCloseTo(150, 9);
    expect(Recolte.prixDeReferenceDeLaClasse(100, 'Q2', 'feuillus')).toBeCloseTo(100, 9);
    expect(Recolte.prixDeReferenceDeLaClasse(100, 'Q3', 'feuillus')).toBeCloseTo(70, 9);
    expect(Recolte.prixDeReferenceDeLaClasse(100, 'rebut', 'feuillus')).toBeCloseTo(40, 9);
  });

  it('résineux : écarts plus serrés, Q1 1,1 ; Q3 0,85 ; rebut 0,4 (D-0289 P2)', () => {
    expect(Recolte.prixDeReferenceDeLaClasse(100, 'Q1', 'resineux')).toBeCloseTo(110, 9);
    expect(Recolte.prixDeReferenceDeLaClasse(100, 'Q2', 'resineux')).toBeCloseTo(100, 9);
    expect(Recolte.prixDeReferenceDeLaClasse(100, 'Q3', 'resineux')).toBeCloseTo(85, 9);
    expect(Recolte.prixDeReferenceDeLaClasse(100, 'rebut', 'resineux')).toBeCloseTo(40, 9);
  });

  it('un élagage fait monter d’une classe 0,3 du volume de la bille de pied, 15 ans plus tard', () => {
    expect(Recolte.partMonteeParLElagage(14)).toBe(0);
    expect(Recolte.partMonteeParLElagage(15)).toBeCloseTo(0.3, 12);
  });
});

describe('niveaux de desserte [D-0247 P6]', () => {
  it('débardage × 1,5 sans desserte, × 1,2 sur piste, × 1 sur route empierrée', () => {
    expect(Recolte.facteurDebardage('sans_desserte')).toBe(1.5);
    expect(Recolte.facteurDebardage('piste')).toBe(1.2);
    expect(Recolte.facteurDebardage('route_empierree')).toBe(1);
  });

  it('pas de chantier en période humide, avec ou sans piste (D-0332, D-0334 P2)', () => {
    expect(Recolte.chantierPossible('sans_desserte', true)).toBe(false);
    expect(Recolte.chantierPossible('sans_desserte', false)).toBe(true);
    expect(Recolte.chantierPossible('piste', true)).toBe(false);
    expect(Recolte.chantierPossible('piste', false)).toBe(true);
  });

  it('création : piste 15 €/m, route empierrée 50 €/m', () => {
    expect(Recolte.coutDeCreationParM('piste')).toBe(15);
    expect(Recolte.coutDeCreationParM('route_empierree')).toBe(50);
  });
});
