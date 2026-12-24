/**
 * Ce que la vue transmet d'une parcelle : [PROPOSITION ARCHITECTURE] (PR #49) et D-0302.
 * Test de fuite : le volume et les diamètres courants ne quittent jamais le serveur.
 */
import { describe, expect, it } from 'vitest';
import { Connaissance } from './branchement';

const etat = { id: 'p1', volumeM3: 3_617, volumesParClasseDeDiametre: { '30': 1_211, '40': 2_406 } };
const expertise = { jour: 100, volumeM3: 3_400, volumesParClasseDeDiametre: { '30': 1_150, '40': 2_250 } };

describe('Vue d’une parcelle [D-0302, PROPOSITION ARCHITECTURE]', () => {
  it('ne transmet jamais le volume ni les diamètres courants, même au propriétaire', () => {
    for (const proprietaire of [true, false]) {
      for (const exp of [expertise, null]) {
        const texte = JSON.stringify(Connaissance.vueDeParcelle(etat, exp, proprietaire));
        expect(texte).not.toContain('3617');
        expect(texte).not.toContain('1211');
        expect(texte).not.toContain('2406');
      }
    }
  });

  it('transmet la dernière expertise, figée et datée', () => {
    expect(Connaissance.vueDeParcelle(etat, expertise, true).expertise).toEqual(expertise);
  });

  it('sans expertise, aucune donnée chiffrée du peuplement', () => {
    expect(Connaissance.vueDeParcelle(etat, null, true).expertise).toBeNull();
  });
});
