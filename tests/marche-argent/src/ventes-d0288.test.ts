/** Canaux de vente et calendrier des séances (D-0288 P4, P5). Paramètres 2026-12-23.17. */
import { describe, expect, it } from 'vitest';
import { Marche } from './branchement';

describe('Canaux de vente des bots propriétaires [D-0288 P4]', () => {
  it('A1 et A2 tout de gré à gré, A3 et A4 tout en séance, forêts publiques 46 % en séance', () => {
    expect(Marche.partVendueEnSeance('A1')).toBe(0);
    expect(Marche.partVendueEnSeance('A2')).toBe(0);
    expect(Marche.partVendueEnSeance('A3')).toBe(1);
    expect(Marche.partVendueEnSeance('A4')).toBe(1);
    expect(Marche.partVendueEnSeance('publique')).toBe(0.46);
  });

  it('un invendu de séance passe de gré à gré', () => {
    expect(Marche.canalDUnInvendu()).toBe('gre_a_gre');
  });
});

describe('Calendrier des séances [D-0288 P5]', () => {
  it('le premier mardi du mois : 5 janvier 2027, 6 avril 2027', () => {
    expect(Marche.dateDeLaSeance(2027, 1)).toBe('2027-01-05');
    expect(Marche.dateDeLaSeance(2027, 4)).toBe('2027-04-06');
  });

  it('grandes séances en avril et octobre ; lots publics seulement à celles-là', () => {
    expect(Marche.estUneGrandeSeance(4)).toBe(true);
    expect(Marche.estUneGrandeSeance(10)).toBe(true);
    expect(Marche.estUneGrandeSeance(6)).toBe(false);
    expect(Marche.lotPublicAdmis(10)).toBe(true);
    expect(Marche.lotPublicAdmis(6)).toBe(false);
  });

  it('catalogue publié 30 jours avant : 7 mars 2027 pour la séance du 6 avril', () => {
    expect(Marche.dateDePublicationDuCatalogue('2027-04-06')).toBe('2027-03-07');
  });
});

describe('Lots invendus [D-0289 P5]', () => {
  it('retiré après 3 séances sans vente', () => {
    expect(Marche.lotRetire(2, false)).toBe(false);
    expect(Marche.lotRetire(3, false)).toBe(true);
  });

  it('représenté 12 mois plus tard', () => {
    expect(Marche.moisDeRepresentation('2027-04-01')).toBe('2028-04-01');
  });
});
