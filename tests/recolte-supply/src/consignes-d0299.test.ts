/** Consignes par défaut C1 et C6 (D-0299). Paramètres 2026-12-23.29. */
import { describe, expect, it } from 'vitest';
import { Consignes } from './branchement';

describe('Consignes par défaut [D-0299]', () => {
  it('C1 par défaut : délai automatique, en jours, calculé depuis la dégradation', () => {
    const d = Consignes.delaiC1ParDefaut('epicea', 'ete');
    expect(d.automatique).toBe(true);
    expect(d.jours).toBeGreaterThan(0);
  });

  it('C1 par défaut est plus court l’été que l’hiver, la dégradation allant plus vite', () => {
    expect(Consignes.delaiC1ParDefaut('epicea', 'ete').jours).toBeLessThan(Consignes.delaiC1ParDefaut('epicea', 'hiver').jours);
  });

  // Les noms des paramètres (« semaines », « moisDeDebut ») sont [CONTRAT PROPOSÉ].
  it('C6 par défaut : 4 semaines de stock d’hiver, constitué à partir de novembre', () => {
    const c6 = Consignes.consignesParDefaut().find((c) => c.code === 'C6')!;
    expect(c6.parametres.semaines).toBe(4);
    expect(c6.parametres.moisDeDebut).toBe(11);
  });
});
