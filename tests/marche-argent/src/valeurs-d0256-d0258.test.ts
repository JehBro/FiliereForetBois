/** Achat d'actif avec emprunt (D-0256), catalogue des prix neufs (D-0257), machines de chantier (D-0258). Fichier de paramètres 2026-12-23.6. */
import { describe, expect, it } from 'vitest';
import { Actifs, Economie } from './branchement';
import { euros, verifierRefus } from './fixtures';

describe('Acheter un actif avec un emprunt gagé sur lui [D-0256]', () => {
  it('le scieur débutant : 200 000 € d’apport et 200 000 € d’emprunt pour une petite scierie à 400 000 €', () => {
    // plafond 0,6 × (0 + 400 000) = 240 000 ≥ 200 000
    expect(Economie.emprunterPourAcheter(0, euros(200_000), 0, euros(400_000), 0.6)).toBe(euros(200_000));
  });

  it('le transporteur débutant : camion à 220 000 €, 88 000 € d’apport, 132 000 € d’emprunt, juste au plafond [D-0261]', () => {
    expect(Economie.emprunterPourAcheter(0, euros(132_000), 0, euros(220_000), 0.6)).toBe(euros(132_000));
    verifierRefus(() => Economie.emprunterPourAcheter(0, euros(132_001), 0, euros(220_000), 0.6));
  });

  it('au-delà du plafond, l’emprunt est refusé', () => {
    verifierRefus(() => Economie.emprunterPourAcheter(0, euros(250_000), 0, euros(400_000), 0.6));
  });

  it('les actifs déjà détenus et la dette en cours comptent aussi', () => {
    // 0,6 × (100 000 + 400 000) = 300 000 ; dette 50 000 + 250 000 = 300 000 : accepté, juste au plafond
    expect(Economie.emprunterPourAcheter(euros(50_000), euros(250_000), euros(100_000), euros(400_000), 0.6)).toBe(euros(300_000));
    verifierRefus(() => Economie.emprunterPourAcheter(euros(50_001), euros(250_000), euros(100_000), euros(400_000), 0.6));
  });

  it('une scierie moyenne à 3 M€ reste hors de portée du crédit initial : 200 000 + 0,6 × 3 M€ < 3 M€', () => {
    verifierRefus(() => Economie.emprunterPourAcheter(0, euros(2_800_000), 0, euros(3_000_000), 0.6));
  });
});

describe('Prix neufs du catalogue [D-0257, D-0258]', () => {
  it('camion grumier 220 000 €, petite scierie à ruban 400 000 €, moyenne 3 M€, grande 25 M€', () => {
    expect(Actifs.prixNeuf('camion')).toBe(euros(220_000));
    expect(Actifs.prixNeuf('petite_ruban')).toBe(euros(400_000));
    expect(Actifs.prixNeuf('moyenne')).toBe(euros(3_000_000));
    expect(Actifs.prixNeuf('grande_canter')).toBe(euros(25_000_000));
  });

  it('séchoir 300 000 €, granulation 3 M€, plaquettes 500 000 €', () => {
    expect(Actifs.prixNeuf('sechoir')).toBe(euros(300_000));
    expect(Actifs.prixNeuf('atelier_granulation')).toBe(euros(3_000_000));
    expect(Actifs.prixNeuf('atelier_plaquettes')).toBe(euros(500_000));
  });

  it('machines : abatteuse 450 000, porteur 380 000, débusqueur 250 000, câble-mât 320 000, bûcheron 3 000, cheval 10 000', () => {
    expect(Actifs.prixNeuf('abatteuse')).toBe(euros(450_000));
    expect(Actifs.prixNeuf('porteur')).toBe(euros(380_000));
    expect(Actifs.prixNeuf('debusqueur')).toBe(euros(250_000));
    expect(Actifs.prixNeuf('cable_mat')).toBe(euros(320_000));
    expect(Actifs.prixNeuf('equipement_bucheron')).toBe(euros(3_000));
    expect(Actifs.prixNeuf('cheval')).toBe(euros(10_000));
  });

  it('dépôt de bassin : 15 € par m³ de capacité', () => {
    expect(Actifs.prixDuDepot(10_000)).toBe(euros(150_000));
  });
});

describe('Amortissement, entretien et aide des machines [D-0258]', () => {
  it('durées : machines 7 ans, équipement de bûcheron 3, cheval 12, séchoir et ateliers 10', () => {
    expect(Actifs.dureeDAmortissement('machine_chantier')).toBe(7);
    expect(Actifs.dureeDAmortissement('equipement_bucheron')).toBe(3);
    expect(Actifs.dureeDAmortissement('cheval')).toBe(12);
    expect(Actifs.dureeDAmortissement('sechoir')).toBe(10);
    expect(Actifs.dureeDAmortissement('atelier')).toBe(10);
  });

  it('entretien : machines et bûcheron 10 % du prix par an, séchoir et ateliers 5 %', () => {
    expect(Actifs.entretienAnnuel(euros(450_000), 'machine_chantier')).toBe(euros(45_000));
    expect(Actifs.entretienAnnuel(euros(3_000), 'equipement_bucheron')).toBe(euros(300));
    expect(Actifs.entretienAnnuel(euros(300_000), 'sechoir')).toBe(euros(15_000));
    expect(Actifs.entretienAnnuel(euros(3_000_000), 'atelier')).toBe(euros(150_000));
  });

  it('le cheval coûte 3 000 € par an d’entretien, quel que soit son prix', () => {
    expect(Actifs.entretienAnnuelDuCheval()).toBe(euros(3_000));
  });

  it('aide à l’investissement : 20 % du prix, 40 % pour le câble-mât et le cheval', () => {
    expect(Actifs.aideALInvestissement('abatteuse', euros(450_000))).toBe(euros(90_000));
    expect(Actifs.aideALInvestissement('cable_mat', euros(320_000))).toBe(euros(128_000));
    expect(Actifs.aideALInvestissement('cheval', euros(10_000))).toBe(euros(4_000));
  });
});
