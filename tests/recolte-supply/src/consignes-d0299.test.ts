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

describe('Consignes propres à chaque scierie [D-0329 P5]', () => {
  it('régler C6 d’une scierie ne change pas celles de l’autre', () => {
    const defaut = Consignes.consignesParDefaut();
    const avant = { 'scierie-1': defaut, 'scierie-2': defaut };
    const c6 = { code: 'C6' as const, active: true, parametres: { semaines: 6, moisDeDebut: 10 } };
    const apres = Consignes.reglerUneConsigneDeScierie(avant, 'scierie-1', c6);
    expect(apres['scierie-1'].find((c) => c.code === 'C6')).toEqual(c6);
    expect(apres['scierie-2']).toEqual(defaut);
  });
});
