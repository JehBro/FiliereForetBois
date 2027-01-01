import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parametresEffectifs, type FichierParametres } from '../../../noyau/src/parametres/fichier';
import type { Parametres } from '../../../noyau/src/parametres/lecture';
import { lireDepart, pisteDeDepart, propositionDeDepart } from './depart';

const EURO = 100;
const fichier = JSON.parse(readFileSync(new URL('../../../parametres/parametres-foretbois.json', import.meta.url), 'utf8')) as FichierParametres;
const P: Parametres = parametresEffectifs(fichier, 'publique', []);

describe('départ d\'une partie (V16)', () => {
  it('le camion de départ donne les montants de D-0261', () => {
    const { creditInitial, camion } = propositionDeDepart(P);
    expect(creditInitial).toBe(200_000 * EURO);
    expect(camion).toEqual({ prix: 220_000 * EURO, apport: 88_000 * EURO, emprunt: 132_000 * EURO, reste: 112_000 * EURO });
  });

  it('la petite scierie s\'achète avec le crédit en apport et un emprunt (D-0256)', () => {
    const { petiteScierie } = propositionDeDepart(P);
    expect(petiteScierie.apport + petiteScierie.emprunt).toBe(petiteScierie.prix);
    expect(petiteScierie.reste).toBeGreaterThan(0);
  });

  it('les six régions de D-0279 sont proposées, chacune avec son relief complet', () => {
    const { regions } = propositionDeDepart(P);
    expect(regions).toHaveLength(6);
    for (const { relief } of regions) expect(relief.plaine + relief.colline + relief.montagne).toBeCloseTo(1, 6);
  });

  it('un choix complet est gardé ; le métier est oublié hors de l\'entrée par métier', () => {
    expect(lireDepart({ entree: 'metier', metier: 'scieur', region: 'grand_est' }, P)).toEqual({ entree: 'metier', metier: 'scieur', region: 'grand_est' });
    expect(lireDepart({ entree: 'carte_libre', metier: 'scieur', region: 'occitanie' }, P)).toEqual({ entree: 'carte_libre', metier: null, region: 'occitanie' });
  });

  it('un scénario ne se propose que si le fichier donne la surface du joueur (D-0214 K2)', () => {
    const { surface_joueur_sc1: _klaus, surface_joueur_sc3: _corbieres, ...valeurs } = P.valeurs as Record<string, unknown>;
    const [sans, avec] = [{ ...P, valeurs }, { ...P, valeurs: { ...valeurs, surface_joueur_sc1: 150 } }];
    const choix = { entree: 'scenario', scenario: 'klaus' };
    expect(propositionDeDepart(sans).scenarios).toEqual([]);
    expect(lireDepart(choix, sans)).toBeNull();
    expect(propositionDeDepart(avec).scenarios).toEqual(['klaus']);
    expect(lireDepart(choix, avec)).toEqual({ ...choix, metier: null, region: 'nouvelle_aquitaine' });
    expect(lireDepart({ entree: 'scenario', scenario: 'autre' }, avec)).toBeNull();
    expect(pisteDeDepart(lireDepart(choix, avec)!)).toBe('commune');
  });

  it('chaque entrée a ses objectifs (D-0252, D-0266)', () => {
    const piste = (recu: object) => pisteDeDepart(lireDepart(recu, P)!);
    expect(piste({ entree: 'tutoriel' })).toBe('tutoriel');
    expect(piste({ entree: 'metier', metier: 'scieur', region: 'occitanie' })).toBe('scieur');
    expect(piste({ entree: 'carte_libre', region: 'occitanie' })).toBe('commune');
  });

  it('le tutoriel ne laisse pas choisir la région (D-0286)', () => {
    expect(lireDepart({ entree: 'tutoriel', region: 'occitanie' }, P)).toEqual({ entree: 'tutoriel', metier: null, region: 'bourgogne_franche_comte' });
  });

  it('un choix incomplet ou inconnu est refusé', () => {
    for (const recu of [
      null,
      'scieur',
      { entree: 'metier', region: 'grand_est' },
      { entree: 'metier', metier: 'papetier', region: 'grand_est' },
      { entree: 'carte_libre' },
      { entree: 'carte_libre', region: 'bretagne' },
      { entree: 'autre', region: 'grand_est' },
    ]) {
      expect(lireDepart(recu, P)).toBeNull();
    }
  });
});
