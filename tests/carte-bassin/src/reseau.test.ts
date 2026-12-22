/**
 * Distances par le réseau (D-0192) : le transport suit le plus court chemin praticable par un grumier ;
 * restrictions par tronçon (tonnage, dégel) ; calcul déterministe, mis à jour quand le réseau change.
 */
import { describe, expect, it } from 'vitest';
import { Reseau } from './branchement';
import { EN_DEGEL, GRUMIER_LEGER, GRUMIER_LOURD, RESEAU, troncon } from './fixtures';

describe('plus court chemin praticable [D-0192]', () => {
  it('le transport prend le plus court chemin par les routes', () => {
    const it_ = Reseau.precalculer(RESEAU, GRUMIER_LEGER);
    expect(Reseau.distanceKm(it_, 'P', 'S')).toBe(7);
    expect(Reseau.chemin(it_, 'P', 'S')).toEqual(['pa', 'ac', 'cs']);
  });

  it('un grumier ne passe pas par une piste, même plus courte', () => {
    const it_ = Reseau.precalculer(RESEAU, GRUMIER_LEGER);
    expect(Reseau.chemin(it_, 'P', 'S')).not.toContain('pb');
  });

  it('un tronçon limité en tonnage est évité par un camion trop lourd', () => {
    const it_ = Reseau.precalculer(RESEAU, GRUMIER_LOURD);
    expect(Reseau.distanceKm(it_, 'P', 'S')).toBe(12);
  });

  it('les barrières de dégel ferment les tronçons concernés', () => {
    const it_ = Reseau.precalculer(RESEAU, EN_DEGEL);
    expect(Reseau.distanceKm(it_, 'P', 'S')).toBe(12);
  });

  it('les tronçons se parcourent dans les deux sens', () => {
    const it_ = Reseau.precalculer(RESEAU, GRUMIER_LEGER);
    expect(Reseau.distanceKm(it_, 'S', 'P')).toBe(7);
  });

  it('sans chemin praticable, pas de distance', () => {
    const seul = [troncon('pb', 'P', 'B', 1, 'piste')];
    expect(Reseau.distanceKm(Reseau.precalculer(seul, GRUMIER_LEGER), 'P', 'B')).toBeNull();
  });

  it('à longueur égale, le choix est toujours le même, quel que soit l\'ordre des tronçons [D-0136]', () => {
    const egaux = [
      troncon('x1', 'P', 'X', 2, 'route_publique'),
      troncon('x2', 'X', 'S', 2, 'route_publique'),
      troncon('y1', 'P', 'Y', 2, 'route_publique'),
      troncon('y2', 'Y', 'S', 2, 'route_publique'),
    ];
    const a = Reseau.chemin(Reseau.precalculer(egaux, GRUMIER_LEGER), 'P', 'S');
    const b = Reseau.chemin(Reseau.precalculer([...egaux].reverse(), GRUMIER_LEGER), 'P', 'S');
    expect(a).toEqual(b);
  });
});

describe('créer une desserte change les trajets [D-0192, R04-09, H-0013]', () => {
  it('une route forestière nouvelle raccourcit le trajet', () => {
    const avant = Reseau.precalculer(RESEAU, GRUMIER_LOURD);
    const apres = Reseau.ajouterTroncon(avant, troncon('pd', 'P', 'B', 1.5, 'route_forestiere'));
    expect(Reseau.distanceKm(apres, 'P', 'S')).toBe(5.5);
  });

  it('les itinéraires mis à jour valent ceux d\'un calcul complet sur le nouveau réseau', () => {
    const nouvelle = troncon('pd', 'P', 'B', 1.5, 'route_forestiere');
    const misAJour = Reseau.ajouterTroncon(Reseau.precalculer(RESEAU, GRUMIER_LEGER), nouvelle);
    const complet = Reseau.precalculer([...RESEAU, nouvelle], GRUMIER_LEGER);
    for (const [de, a] of [['P', 'S'], ['A', 'B'], ['C', 'P']]) {
      expect(Reseau.distanceKm(misAJour, de, a)).toBe(Reseau.distanceKm(complet, de, a));
    }
  });
});
