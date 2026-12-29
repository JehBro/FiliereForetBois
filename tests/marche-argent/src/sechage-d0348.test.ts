/** Séchage : sec et vert, deux produits (D-0348 P2, D-0352). La table vient d'un témoignage privé : ici, des nombres inventés. */
import { describe, expect, it } from 'vitest';
import { Marche } from './branchement';

const table = { construction: 0.6, menuiserie: 0.6, exterieur: 0.6, divers: 0.6, emballage: 0.2 };

describe('Séchage [D-0348 P2]', () => {
  it('la part de la demande qui part séchée dépend de la famille', () => {
    for (const f of ['construction', 'menuiserie', 'exterieur', 'divers']) expect(Marche.partDemandeSechee(f, table)).toBe(0.6);
    expect(Marche.partDemandeSechee('emballage', table)).toBe(0.2);
  });

  it('au départ, l’indice du sec vaut le prix vert plus l’énergie plus le séchoir : 200 + 15 + 2,50 €/m³ [D-0352 P2]', () => {
    expect(Marche.indiceDeDepartDuSec(20_000, 1_500, 250)).toBe(21_750);
  });
});

describe('Coût du séchoir et séchoirs au départ [D-0352]', () => {
  it('séchoir de 300 000 €, 10 ans, entretien 5 % par an, 18 000 m³ séchés par cellule et par an : 45 000 € / 18 000 = 2,50 €/m³', () => {
    expect(Marche.coutDuSechoirAuM3(30_000_000, 10, 0.05, 18_000)).toBe(250);
  });

  it('un vert qu’on ne demande que sec part chez un sécheur : prix du sec − énergie − séchoir', () => {
    expect(Marche.prixDuVertVenduAuSecheur(21_750, 1_500, 250)).toBe(20_000);
  });

  it('une ligne dont rien ne sèche n’a pas de séchoir', () => {
    expect(Marche.cellulesDeSechoirAuDepart(0, 18_000)).toBe(0);
  });

  it('les autres ont les cellules qu’il faut pour leur part séchée, arrondi au-dessus [précision]', () => {
    expect(Marche.cellulesDeSechoirAuDepart(36_000, 18_000)).toBe(2);
    expect(Marche.cellulesDeSechoirAuDepart(40_000, 18_000)).toBe(3);
  });

  it('volume séché par cellule et par an : 250 m³ × 365 jours ÷ cycle (résineux 5 j, feuillus 40 j) [précision]', () => {
    expect(Marche.volumeSecheParCelluleParAn(250, 5)).toBeCloseTo(18_250, 9);
    expect(Marche.volumeSecheParCelluleParAn(250, 40)).toBeCloseTo(2_281.25, 9);
  });
});

describe('Voies de séchage, sécheur du dehors, séchage à l’air [D-0362 P3, P5]', () => {
  // Familles inventées : la vraie table est privée.
  const table = { verte: 0, seche: 1 };

  it('une famille qui ne se vend pas sèche ne passe jamais au séchoir, ni chez un sécheur du dehors : vert ou séché à l’air', () => {
    for (const place of [true, false]) {
      const voies = Marche.voiesPourDesSciages('verte', table, place);
      expect(voies).not.toContain('sechoir');
      expect(voies).not.toContain('secheur_du_dehors');
      expect(voies).toContain('vert');
      expect(voies).toContain('air');
    }
  });

  it('une famille vendue sèche va au séchoir s’il y a la place', () => {
    expect(Marche.voiesPourDesSciages('seche', table, true)).toContain('sechoir');
  });

  it('séchoir plein : chez le sécheur du dehors, ou à l’air si le joueur le choisit', () => {
    const voies = Marche.voiesPourDesSciages('seche', table, false);
    expect(voies).not.toContain('sechoir');
    expect(voies).toContain('secheur_du_dehors');
    expect(voies).toContain('air');
  });
});
