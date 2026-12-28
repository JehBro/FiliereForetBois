/** Contrats d'appro et carte du jour (D-0339). Paramètres 2026-12-28.8. */
import { describe, expect, it } from 'vitest';
import { Cartes, Marche } from './branchement';

describe('Contrats d’appro [D-0339 P2, P3]', () => {
  it('la livraison est jugée sur l’année : un trimestre en retard se rattrape [précision : au moins le volume annuel]', () => {
    expect(Marche.contratLivreSurLAnnee([100, 500, 700, 700], 2_000)).toBe(true);
    expect(Marche.contratLivreSurLAnnee([500, 500, 500, 400], 2_000)).toBe(false);
    expect(Marche.contratLivreSurLAnnee([500, 500, 500, 500], 2_000)).toBe(true);
  });

  it('le bois façonné d’une forêt publique va d’abord à ses contrats', () => {
    expect(Marche.boisFaconnePublic(1_000, 600)).toEqual({ auxContrats: 600, misEnVente: 400 });
    expect(Marche.boisFaconnePublic(400, 600)).toEqual({ auxContrats: 400, misEnVente: 0 });
  });

  it('un contrat dure de 1 à 3 ans', () => {
    const bornes = { min: 1, max: 3 };
    expect(Marche.dureeDeContratAdmise(1, bornes)).toBe(true);
    expect(Marche.dureeDeContratAdmise(3, bornes)).toBe(true);
    expect(Marche.dureeDeContratAdmise(4, bornes)).toBe(false);
  });
});

describe('Achat dehors [D-0339 P5, précision]', () => {
  it('avec la série branchée : prix du scénario bord de route + transport, sans abattage ni débardage', () => {
    expect(Marche.prixDAchatDehorsAvecLaSerie(9_000, 1_500)).toBe(10_500);
  });
});

describe('Carte du jour [D-0339 P6]', () => {
  it('change à minuit heure de Paris, en hiver (UTC + 1)', () => {
    expect(Cartes.jourDeLaCarte('2026-12-28T22:59:00Z')).toBe('2026-12-28');
    expect(Cartes.jourDeLaCarte('2026-12-28T23:00:00Z')).toBe('2026-12-29');
  });

  it('et en été (UTC + 2)', () => {
    expect(Cartes.jourDeLaCarte('2027-07-01T21:59:00Z')).toBe('2027-07-01');
    expect(Cartes.jourDeLaCarte('2027-07-01T22:00:00Z')).toBe('2027-07-02');
  });
});
