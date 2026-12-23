/**
 * Fichier du scénario SC1 « Après Klaus » (D-0214).
 * La forme du fichier est un [CONTRAT PROPOSÉ] ; les valeurs viennent de D-0214 K1 à K7.
 */
import { describe, expect, it } from 'vitest';
import { Scenarios } from './branchement';

const SC1 = () => Scenarios.sc1(150);

describe('Ouverture et prix (K1)', () => {
  it('s’ouvre le 1er octobre 2008, année affichée 2008', () => {
    expect(SC1().ouverture).toEqual({ annee: 2008, mois: 10, jour: 1 });
    expect(SC1().anneeAfficheeDepart).toBe(2008);
  });

  it('le pin maritime démarre à 25 € le m³ sur pied', () => {
    expect(SC1()).toMatchObject({ essenceDeReference: 'pin_maritime', prixDeReferenceM3: 2_500 });
  });

  it('les autres produits gardent leur rapport actuel au pin', () => {
    const prix = Scenarios.prixDeDepart({ pin_maritime: 5_000, douglas: 7_500, chene: 20_000 }, 'pin_maritime', 2_500);
    expect(prix).toEqual({ pin_maritime: 2_500, douglas: 3_750, chene: 10_000 });
  });

  it('les prix de départ sont arrondis au centime (D-0204)', () => {
    expect(Scenarios.prixDeDepart({ pin_maritime: 3_000, douglas: 4_001 }, 'pin_maritime', 2_500).douglas).toBe(3_334); // 3 334,17
  });
});

describe('Actifs du joueur (K2)', () => {
  it('du pin maritime sur `surface_joueur_sc1`, âges de 5 à 50 ans', () => {
    expect(SC1().joueur).toMatchObject({ essence: 'pin_maritime', surfaceHa: 150, agesMinMax: [5, 50] });
    expect(Scenarios.sc1(120).joueur.surfaceHa).toBe(120);
  });

  it('ni dette, ni assurance, ni certification', () => {
    expect(SC1().joueur).toMatchObject({ dette: 0, assure: false, certifie: false });
  });

  it('une trésorerie égale à un an de frais de gestion', () => {
    expect(Scenarios.tresorerieDeDepart(1_234_500)).toBe(1_234_500);
  });

  it('une assurance souscrite après l’ouverture ne couvre pas la tempête', () => {
    expect(Scenarios.assuranceCouvreLEvenement(SC1(), { annee: 2008, mois: 11, jour: 15 })).toBe(false);
    expect(Scenarios.assuranceCouvreLEvenement(SC1(), { annee: 2009, mois: 1, jour: 23 })).toBe(false);
  });
});

describe('La tempête (K3, K4)', () => {
  it('frappe le 24 janvier 2009, à date fixe', () => {
    expect(SC1().evenement.date).toEqual({ annee: 2009, mois: 1, jour: 24 });
  });

  it('touche 45 % de la surface du bassin, dont 40 % en dégâts lourds', () => {
    expect(SC1().evenement).toMatchObject({ partDeLaSurfaceTouchee: 0.45, partLourdeDansLaZoneTouchee: 0.4 });
  });

  it('un dégât est lourd au-delà de 40 % du volume abattu', () => {
    expect(SC1().evenement.seuilDegatLourd).toBe(0.4);
    expect(Scenarios.degat(0.6, 0.4)).toBe('lourd');
    expect(Scenarios.degat(0.2, 0.4)).toBe('leger');
  });

  it('toutes les parcelles du joueur sont touchées', () => {
    expect(SC1().evenement.toutesLesParcellesDuJoueurTouchees).toBe(true);
  });

  it('le joueur ne connaît pas la date : la fiche d’ouverture ne la montre pas', () => {
    const fiche = JSON.stringify(Scenarios.ficheDOuverture(SC1()));
    expect(fiche).not.toMatch(/2009/);
    expect(fiche).not.toMatch(/"evenement"/);
  });
});

describe('Aides et fin (K5, K7)', () => {
  it('trois aides ouvertes à partir du 2e mois après la tempête', () => {
    const aides = SC1().aides;
    expect(aides.map((a) => a.sorte).sort()).toEqual(['nettoyage_reconstitution', 'stockage_arrose', 'transport_chablis']);
    for (const a of aides) expect(a.ouvertureMoisApres).toBe(2);
  });

  it('l’aide au nettoyage et à la reconstitution reste ouverte 8 ans', () => {
    expect(SC1().aides.find((a) => a.sorte === 'nettoyage_reconstitution')?.dureeAns).toBe(8);
  });

  it('le scénario se termine au 5e anniversaire de la tempête', () => {
    expect(SC1().fin).toEqual({ annee: 2014, mois: 1, jour: 24 });
  });
});

describe('SC1 : stockage sous arrosage des scieries bots [D-0291]', () => {
  it('une scierie bot arrose si la perte évitée dépasse le coût de l’aire', () => {
    expect(Scenarios.scierieBotArrose(5_000_000, 3_000_000)).toBe(true);
    expect(Scenarios.scierieBotArrose(2_000_000, 3_000_000)).toBe(false);
  });
});
