/** Coupes invendues, bois sciable, valeur nette, saisie, carbone (D-0307 à D-0309). Paramètres 2026-12-24.34. */
import { describe, expect, it } from 'vitest';
import { Economie, Forets, Marche } from './branchement';

describe('Coupe invendue [D-0307 P2]', () => {
  it('représentée 10 % moins cher après une séance sans acheteur', () => {
    expect(Marche.prixDemandeApresInvendus(1_000_000, 1, 500_000, 0.1)).toBe(900_000);
  });

  it('la baisse est composée : 81 % après deux séances, 72,9 % après trois (précision de D-0307)', () => {
    expect(Marche.prixDemandeApresInvendus(1_000_000, 2, 500_000, 0.1)).toBe(810_000);
    expect(Marche.prixDemandeApresInvendus(1_000_000, 3, 500_000, 0.1)).toBe(729_000);
  });

  it('jamais sous la limite du vendeur', () => {
    expect(Marche.prixDemandeApresInvendus(1_000_000, 1, 950_000, 0.1)).toBe(950_000);
    expect(Marche.prixDemandeApresInvendus(1_000_000, 10, 700_000, 0.1)).toBe(700_000);
  });

  it('sans séance invendue, le prix ne bouge pas', () => {
    expect(Marche.prixDemandeApresInvendus(1_000_000, 0, 500_000, 0.1)).toBe(1_000_000);
  });
});

describe('Bois sciable pour la valeur d’une forêt [D-0308 P6]', () => {
  const lignes = [
    { minCm: 20, maxCm: 50 },
    { minCm: 30, maxCm: 70 },
  ];

  it('sciable s’il entre dans la fourchette d’au moins une ligne et atteint la qualité', () => {
    expect(Forets.usageDuBoisPourLaValeur(25, true, lignes)).toBe('sciage');
    expect(Forets.usageDuBoisPourLaValeur(65, true, lignes)).toBe('sciage');
  });

  it('au-dessus de toutes les fourchettes : gros bois décoté', () => {
    expect(Forets.usageDuBoisPourLaValeur(75, true, lignes)).toBe('gros_bois_decote');
  });

  it('en dessous, ou sans la qualité : industrie ou énergie', () => {
    expect(Forets.usageDuBoisPourLaValeur(15, true, lignes)).toBe('industrie_ou_energie');
    expect(Forets.usageDuBoisPourLaValeur(40, false, lignes)).toBe('industrie_ou_energie');
  });
});

describe('Diamètre minimal de sciage par ligne [D-0310]', () => {
  it('grande canter : douglas 17, autres résineux 20, feuillus 30', () => {
    expect(Forets.diametreMinDeSciage('grande_canter', false, 'douglas')).toBe(17);
    expect(Forets.diametreMinDeSciage('grande_canter', false, 'epicea')).toBe(20);
    expect(Forets.diametreMinDeSciage('grande_canter', false, 'chene')).toBe(30);
  });

  it('toute ligne qui produit de l’emballage : les quatre pins à 15 cm', () => {
    for (const pin of ['pin_maritime', 'pin_sylvestre', 'pin_laricio', 'autres_pins']) {
      expect(Forets.diametreMinDeSciage('moyenne', true, pin)).toBe(15);
      expect(Forets.diametreMinDeSciage('petite_ruban', true, pin)).toBe(15);
    }
  });

  it('la clé emballage prime sur celle de la ligne pour les pins', () => {
    expect(Forets.diametreMinDeSciage('grande_canter', true, 'pin_maritime')).toBe(15);
  });

  it('ailleurs, le défaut : résineux 20, feuillus 30, y compris les feuillus sous l’emballage', () => {
    expect(Forets.diametreMinDeSciage('moyenne', false, 'pin_maritime')).toBe(20);
    expect(Forets.diametreMinDeSciage('moyenne', false, 'douglas')).toBe(20);
    expect(Forets.diametreMinDeSciage('moyenne', true, 'hetre')).toBe(30);
  });

  it('pas de ligne bois rond avant février : un petit bois de 12 cm va en industrie', () => {
    expect(Forets.usageDuBoisPourLaValeur(12, true, [{ minCm: 15, maxCm: 50 }])).toBe('industrie_ou_energie');
  });
});

describe('Prix minimum par défaut [D-0308 P9]', () => {
  it('70 % de l’estimation', () => {
    expect(Marche.prixMinimumParDefaut(1_000_000, 0.7)).toBe(700_000);
  });
});

describe('Valeur nette [D-0308 P7, D-0309 P12]', () => {
  it('sans vente comparable, une forêt compte pour sa propre estimation', () => {
    expect(Economie.valeurDUneForet(null, 8_000_000)).toBe(8_000_000);
    expect(Economie.valeurDUneForet(9_000_000, 8_000_000)).toBe(9_000_000);
  });

  it('une vente signée et pas encore payée compte dès la signature', () => {
    expect(
      Economie.creancesDeVentes([
        { montant: 1_000_000, signee: true, payee: false },
        { montant: 2_000_000, signee: true, payee: true },
        { montant: 4_000_000, signee: false, payee: false },
      ]),
    ).toBe(1_000_000);
  });
});

describe('Forêt saisie après un impayé [D-0309 P10]', () => {
  it('si le prix ne couvre pas la dette, le reste est toujours dû', () => {
    expect(Economie.venteDeLaForetSaisie(6_000_000, 10_000_000)).toEqual({ resteDu: 4_000_000, surplusAuJoueur: 0 });
  });

  it('s’il la dépasse, le surplus revient au joueur', () => {
    expect(Economie.venteDeLaForetSaisie(12_000_000, 10_000_000)).toEqual({ resteDu: 0, surplusAuJoueur: 2_000_000 });
  });
});

describe('Score S1 carbone [D-0309 P11]', () => {
  it('volume sur pied × 1 t de CO2 par m³', () => {
    expect(Economie.scoreCarboneS1(3_600, 1)).toBe(3_600);
  });
});
