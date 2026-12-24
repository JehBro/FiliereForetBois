/**
 * Marché des forêts tenu par les bots (I-0061 §10, B14 ; D-0061, D-0176, D-0184)
 * et réinvestissement des bots intégrés (I-0061 §13, B17 ; R7 de D-0165).
 * Règles précisées par D-0224 (marché des forêts) et D-0225 (réinvestissement).
 */
import { describe, expect, it } from 'vitest';
import { MarcheDesForetsBot, Reinvestissement } from './branchement';
import type { ParametresMarcheDesForets, Tirage } from './contrat';

const PMF: ParametresMarcheDesForets = {
  droitsMutationForet: 0.058,
  fraisNotairePct: 0.01,
  fraisVentePct: 0.05,
  urgenceMutation: 0.5,
  delaiVenteMutationAnnees: 2,
  urgenceRendement: 0.2,
  tauxRendementCibleA4: 0.02,
};

const tirageQuiDonne = (x: number): Tirage => ({ uniforme: () => x });

describe('vendeurs du marché des forêts (I-0061 §10)', () => {
  it('A1 et A2 vendent quand le tirage de l’année tombe sous `taux_mutation_annuel`', () => {
    expect(MarcheDesForetsBot.vendSurEvenementDeVie('A1', 0.05, tirageQuiDonne(0.03))).toBe(true);
    expect(MarcheDesForetsBot.vendSurEvenementDeVie('A2', 0.05, tirageQuiDonne(0.03))).toBe(true);
    expect(MarcheDesForetsBot.vendSurEvenementDeVie('A1', 0.05, tirageQuiDonne(0.07))).toBe(false);
  });

  it('les autres archétypes ne vendent pas sur un événement de vie', () => {
    for (const a of ['A3', 'A4', 'public'] as const) {
      expect(MarcheDesForetsBot.vendSurEvenementDeVie(a, 0.05, tirageQuiDonne(0))).toBe(false);
    }
  });

  it('rendement d’un A4 = (recettes nettes moyennes + hausse annuelle de l’estimation) / estimation : (2 000 + 1 000) / 200 000 = 1,5 % (D-0224 V5)', () => {
    expect(MarcheDesForetsBot.rendementA4(200_000, 100_000, 20_000_000)).toBeCloseTo(0.015, 9);
  });

  it('A4 met en vente si son rendement reste sous 2 % deux ans de suite (D-0224 V5)', () => {
    expect(MarcheDesForetsBot.a4Vend([0.03, 0.015, 0.018], PMF)).toBe(true);
  });

  it('une seule année sous la cible, ou deux années séparées, ne suffit pas', () => {
    expect(MarcheDesForetsBot.a4Vend([0.03, 0.015], PMF)).toBe(false);
    expect(MarcheDesForetsBot.a4Vend([0.015, 0.025, 0.015], PMF)).toBe(false);
  });

  it('espoir du vendeur = estimation × (1 + écart) (D-0224 V3)', () => {
    expect(MarcheDesForetsBot.espoirVendeur(20_000_000, 0.1)).toBe(22_000_000);
  });

  it('après un événement de vie, son urgence monte de 0,5 à 1 en 2 ans (D-0224 V3)', () => {
    expect(MarcheDesForetsBot.urgenceVendeur('evenement_de_vie', 0, PMF)).toBeCloseTo(0.5, 9);
    expect(MarcheDesForetsBot.urgenceVendeur('evenement_de_vie', 1, PMF)).toBeCloseTo(0.75, 9);
    expect(MarcheDesForetsBot.urgenceVendeur('evenement_de_vie', 2, PMF)).toBeCloseTo(1, 9);
    expect(MarcheDesForetsBot.urgenceVendeur('evenement_de_vie', 5, PMF)).toBeCloseTo(1, 9);
  });

  it('un A4 qui vend pour rendement insuffisant a une urgence de 0,2', () => {
    expect(MarcheDesForetsBot.urgenceVendeur('rendement_insuffisant', 1, PMF)).toBeCloseTo(0.2, 9);
  });

  it('le vendeur paie 5 % de frais de vente (D-0224 V4)', () => {
    expect(MarcheDesForetsBot.netPourLeVendeur(20_000_000, PMF)).toBe(19_000_000);
  });
});

describe('acheteurs du marché des forêts (I-0061 §10)', () => {
  it('A4 et les bots intégrés achètent, les autres non', () => {
    expect(MarcheDesForetsBot.peutAcheterUneForet('A4', false)).toBe(true);
    expect(MarcheDesForetsBot.peutAcheterUneForet('scierie', true)).toBe(true);
    expect(MarcheDesForetsBot.peutAcheterUneForet('scierie', false)).toBe(false);
    expect(MarcheDesForetsBot.peutAcheterUneForet('A1', false)).toBe(false);
  });

  it('valeur d’avenir : 50 000 € dans 10 ans à 3 % = 37 204,70 € (D-0224 V1)', () => {
    // 50 000 / 1,03^10 = 37 204,6957 €, arrondi au centime le plus proche (D-0204).
    expect(MarcheDesForetsBot.valeurDAvenir([{ dansAnnees: 10, montant: 5_000_000 }], 0.03, false)).toBe(3_720_470);
  });

  it('plusieurs coupes s’additionnent, chacune actualisée à sa date (à un centime près selon l’arrondi)', () => {
    const v = MarcheDesForetsBot.valeurDAvenir([{ dansAnnees: 10, montant: 5_000_000 }, { dansAnnees: 5, montant: 2_000_000 }], 0.03, false);
    expect(Math.abs(v - 5_445_687)).toBeLessThanOrEqual(1);
  });

  it('en irrégulier, seules les coupes des 30 prochaines années comptent', () => {
    const coupes = [{ dansAnnees: 10, montant: 5_000_000 }, { dansAnnees: 40, montant: 9_000_000 }];
    expect(MarcheDesForetsBot.valeurDAvenir(coupes, 0.03, true)).toBe(3_720_470);
    expect(MarcheDesForetsBot.valeurDAvenir(coupes, 0.03, false)).toBeGreaterThan(3_720_470);
  });

  it('un taux d’actualisation plus fort baisse la valeur d’avenir', () => {
    const coupes = [{ dansAnnees: 10, montant: 5_000_000 }];
    expect(MarcheDesForetsBot.valeurDAvenir(coupes, 0.05, false)).toBeLessThan(MarcheDesForetsBot.valeurDAvenir(coupes, 0.03, false));
  });

  it('estimation = sol nu + max(consommation, avenir) : 20 ha × 1 000 € + 60 000 € = 80 000 € (D-0303)', () => {
    expect(MarcheDesForetsBot.estimation(100_000, 20, 6_000_000, 4_500_000)).toBe(8_000_000);
    // jeune plantation : la valeur d'avenir l'emporte sur le sol nu (D-0304 P6)
    expect(MarcheDesForetsBot.estimation(100_000, 20, 0, 2_500_000)).toBe(4_500_000);
  });

  it('limite de l’acheteur : un prix tel que prix + droits (5,8 %) + notaire (1 %) = estimation, soit 100 000 / 1,068 = 93 632,96 € (D-0224 V2, V4)', () => {
    expect(MarcheDesForetsBot.limiteAcheteur(10_000_000, PMF)).toBe(9_363_296);
  });

  it('l’acheteur paie droits et notaire en plus du prix : 100 000 € coûtent 106 800 € (D-0224 V4)', () => {
    expect(MarcheDesForetsBot.coutPourLAcheteur(10_000_000, PMF)).toBe(10_680_000);
  });
});

describe('réinvestissement des bots intégrés (I-0061 §13, D-0308 P8)', () => {
  it('budget = résultat net de l’an passé + trésorerie au-delà de 6 mois de charges (D-0308 P8)', () => {
    // 100 000 € + (900 000 − 6 × 100 000) = 400 000 €
    expect(Reinvestissement.montantAReinvestir(true, 10_000_000, 90_000_000, 10_000_000, 6)).toBe(40_000_000);
    // trésorerie sous la réserve : le résultat seul
    expect(Reinvestissement.montantAReinvestir(true, 10_000_000, 50_000_000, 10_000_000, 6)).toBe(10_000_000);
  });

  it('une perte réduit d’abord l’excédent de trésorerie, et le budget n’est jamais négatif (précision de D-0308)', () => {
    // −200 000 € + 300 000 € d'excédent = 100 000 €
    expect(Reinvestissement.montantAReinvestir(true, -20_000_000, 90_000_000, 10_000_000, 6)).toBe(10_000_000);
    // −500 000 € + 300 000 € : ramené à 0
    expect(Reinvestissement.montantAReinvestir(true, -50_000_000, 90_000_000, 10_000_000, 6)).toBe(0);
  });

  it('un bot non intégré ne réinvestit jamais', () => {
    expect(Reinvestissement.montantAReinvestir(false, 10_000_000, 90_000_000, 10_000_000, 6)).toBe(0);
  });

  it('un achat se fait si son rendement dépasse 3 % (D-0308 P8)', () => {
    expect(Reinvestissement.achatRentable(0.035, 0.03)).toBe(true);
    expect(Reinvestissement.achatRentable(0.025, 0.03)).toBe(false);
  });

  it('scierie : sa consommation est couverte d’abord par ses forêts, puis par ses contrats, le reste au marché (D-0225 I1)', () => {
    expect(Reinvestissement.couvertureScierie(1_000, 300, 400)).toMatchObject({ actifsPropres: 300, contratsLongs: 400, marche: 300 });
    expect(Reinvestissement.couvertureScierie(1_000, 1_200, 400)).toMatchObject({ actifsPropres: 1_000, contratsLongs: 0, marche: 0 });
  });

  it('A4 : ses coupes couvertes par ses contrats de vente, le reste au marché', () => {
    expect(Reinvestissement.couvertureA4(800, 500)).toMatchObject({ actifsPropres: 0, contratsLongs: 500, marche: 300 });
  });

  it('maillons possibles : forêt, contrat d’approvisionnement ou camions pour une scierie ; forêt, contrat de vente ou capacité d’ETF pour un A4 ; jamais de ligne de scierie (D-0225 I2, I5)', () => {
    expect([...Reinvestissement.maillonsPossibles('scierie')].sort()).toEqual(['camions', 'contrat_approvisionnement', 'foret']);
    expect([...Reinvestissement.maillonsPossibles('A4')].sort()).toEqual(['capacite_etf', 'contrat_vente', 'foret']);
  });

  it('il choisit le maillon où le marché pèse le plus dans la couverture de son besoin', () => {
    const choix = Reinvestissement.maillonChoisi([
      { maillon: 'foret', actifsPropres: 20, contratsLongs: 10, contreparties: 0, marche: 70 },
      { maillon: 'camions', actifsPropres: 0, contratsLongs: 40, contreparties: 0, marche: 60 },
    ]);
    expect(choix).toBe('foret');
  });

  it('la part du marché compte, pas son volume : 30 sur 40 pèse plus que 60 sur 200', () => {
    const choix = Reinvestissement.maillonChoisi([
      { maillon: 'foret', actifsPropres: 100, contratsLongs: 40, contreparties: 0, marche: 60 },
      { maillon: 'camions', actifsPropres: 10, contratsLongs: 0, contreparties: 0, marche: 30 },
    ]);
    expect(choix).toBe('camions');
  });

  it('rendement attendu = (gain annuel + coût des imprévus × part couverte) / prix : (3 000 + 8 000 × 0,25) / 100 000 = 5 % (D-0225 I3)', () => {
    expect(Reinvestissement.rendementAttendu(300_000, 800_000, 0.25, 10_000_000)).toBeCloseTo(0.05, 9);
  });

  it('un contrat long se signe si son prix respecte sa limite, sans calcul de rendement (D-0225 I4)', () => {
    expect(Reinvestissement.signeLeContratLong('acheteur', 9_000, 9_500)).toBe(true);
    expect(Reinvestissement.signeLeContratLong('acheteur', 9_600, 9_500)).toBe(false);
    expect(Reinvestissement.signeLeContratLong('vendeur', 9_600, 9_500)).toBe(true);
    expect(Reinvestissement.signeLeContratLong('vendeur', 9_000, 9_500)).toBe(false);
  });

  it('il n’investit que si le rendement attendu dépasse sa cible', () => {
    expect(Reinvestissement.investit(0.05, 0.04)).toBe(true);
    expect(Reinvestissement.investit(0.03, 0.04)).toBe(false);
    expect(Reinvestissement.investit(0.04, 0.04)).toBe(false);
  });
});
