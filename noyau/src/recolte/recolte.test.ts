// Tests du développeur pour la récolte, en plus des tests du registre (tests/recolte-supply).
import { describe, expect, it } from 'vitest';
import { depuisM3, versM3 } from '../foret/grandeurs';
import { decouper } from './billonnage';
import { convertir } from './conversions';
import { avancerUnJour } from './exploitation';
import { facteurCapacite } from './hiver';
import { coutDuChantier, type ChaineExploitation } from './operations';

const MECANISEE: ChaineExploitation = { nom: 'mecanisee', postes: [{ nom: 'abatteuse', coutCentimesParM3: 1000 }], rendementM3ParJour: 100 };

describe('conversions', () => {
  it('refuse un taux d\'écorce de 100 % ou plus', () => {
    expect(() => convertir(1, 'm3_sous_ecorce', 'm3_sur_ecorce', { tauxEcorce: 1, m3ApparentParM3: 1.5, masseVolumiqueKgParM3: 900 })).toThrow();
  });
});

describe('billonnage', () => {
  it('refuse une longueur nulle', () => {
    expect(() => decouper(50, [4, 0], 0.3, { decroissanceCmParM: 1, ecorceCm: 1 })).toThrow();
  });
});

describe('coût du chantier', () => {
  it('arrondit au centime un volume qui ne tombe pas juste', () => {
    const cout = coutDuChantier(MECANISEE, depuisM3(0.0003), { tauxStructureEtMarge: 0.15, organisationCentimesParM3: 400 });
    expect(Number.isInteger(cout)).toBe(true);
  });
});

describe('chantiers', () => {
  it('un chantier pas encore entré en file ne démarre pas', () => {
    const etat = {
      equipes: [{ id: 1, chaine: 'mecanisee' as const, region: 'nord' }],
      chantiers: [{ id: 5, chaine: 'mecanisee' as const, region: 'nord', entreEnFile: 3, volumeRestant: depuisM3(100) }],
    };
    expect(avancerUnJour(etat, 2, [MECANISEE], 1).sorties).toEqual([]);
    expect(versM3(avancerUnJour(etat, 3, [MECANISEE], 1).sorties[0].volume)).toBe(100);
  });

  it('un chantier terminé quitte l\'état', () => {
    const etat = {
      equipes: [{ id: 1, chaine: 'mecanisee' as const, region: 'nord' }],
      chantiers: [{ id: 5, chaine: 'mecanisee' as const, region: 'nord', entreEnFile: 0, volumeRestant: depuisM3(80) }],
    };
    expect(avancerUnJour(etat, 0, [MECANISEE], 1).etat.chantiers).toEqual([]);
  });

  it('refuse une chaîne absente du catalogue', () => {
    const etat = {
      equipes: [{ id: 1, chaine: 'cable' as const, region: 'nord' }],
      chantiers: [{ id: 5, chaine: 'cable' as const, region: 'nord', entreEnFile: 0, volumeRestant: depuisM3(80) }],
    };
    expect(() => avancerUnJour(etat, 0, [MECANISEE], 1)).toThrow();
  });
});

describe('hiver', () => {
  it('refuse un taux de réduction hors de [0, 1]', () => {
    expect(() => facteurCapacite(0, { premierJour: 0, dernierJour: 10 }, { tauxReduction: 1.2 })).toThrow();
  });
});
