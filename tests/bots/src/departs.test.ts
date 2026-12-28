/**
 * Départ de conteneurs du négociant exportateur : D-0220 (N1 à N7), complète D-0184 (I-0061 B4) et D-0145.
 * Valeurs de test : 10 conteneurs, 30 jours, 28 780 kg, 67,3 m³, remplissage 0,6, billons de 11,9 m au plus.
 * `cout_empotage` et `cout_conteneur_vide` sont des valeurs de test.
 */
import { describe, expect, it } from 'vitest';
import { Departs } from './branchement';
import type { ParametresDepart } from './contrat';

function verifierRefus(action: () => unknown): void {
  let erreur: unknown;
  try {
    action();
  } catch (e) {
    erreur = e;
  }
  expect(erreur, 'un refus était attendu').toBeInstanceOf(Error);
  expect((erreur as Error).message).not.toMatch(/pas encore construit/);
}

const PARAMETRES_DEPART: ParametresDepart = {
  nbConteneursDepart: 10,
  echeanceDepartJours: 30,
  chargeUtileKg: 28_780,
  volumeInterieurM3: 67.3,
  tauxRemplissageConteneur: 0.6,
  longueurMaxBillonM: 11.9,
  coutEmpotage: 40_000,
  coutConteneurVide: 150_000,
  stockMaxNegociantDeparts: 2,
};
const P = PARAMETRES_DEPART;
/** Bois vert à 1 000 kg/m³ : la charge utile limite, 28,78 m³ par conteneur. */
const CAPACITE = 28.78;

describe('capacité d’un conteneur (D-0220 N2)', () => {
  it('bois lourd (1 000 kg/m³) : la charge utile limite, 28 780 / 1 000 = 28,78 m³', () => {
    expect(Departs.capaciteConteneurM3(1_000, P)).toBeCloseTo(28.78, 6);
  });

  it('bois léger (600 kg/m³) : le volume limite, 67,3 × 0,6 = 40,38 m³', () => {
    expect(Departs.capaciteConteneurM3(600, P)).toBeCloseTo(40.38, 6);
  });
});

describe('réserver et charger un départ (D-0220 N1 à N3)', () => {
  it('un départ réservé le jour 100 compte 10 conteneurs vides et part le jour 130', () => {
    expect(Departs.reserver('Le Havre', 100, CAPACITE, P)).toEqual({
      port: 'Le Havre',
      dateDepart: 130,
      conteneurs: 10,
      capaciteConteneurM3: CAPACITE,
      chargeM3: 0,
    });
  });

  it('charger ajoute le volume au départ', () => {
    const d = Departs.charger(Departs.reserver('Le Havre', 100, CAPACITE, P), 50, 6, P);
    expect(d.chargeM3).toBeCloseTo(50, 6);
  });

  it('refuse des billons de plus de 11,9 m', () => {
    verifierRefus(() => Departs.charger(Departs.reserver('Le Havre', 100, CAPACITE, P), 10, 12, P));
  });

  it('refuse plus que la place restante (10 × 28,78 = 287,8 m³)', () => {
    verifierRefus(() => Departs.charger(Departs.reserver('Le Havre', 100, CAPACITE, P), 290, 6, P));
  });
});

describe('urgence du négociant (D-0220 N4)', () => {
  const aMoitie = () => Departs.charger(Departs.reserver('Le Havre', 100, CAPACITE, P), 143.9, 6, P);

  it('à moitié vide, 15 jours restants sur 30 : 0,5 × 0,5 = 0,25', () => {
    expect(Departs.urgence(aMoitie(), 115, P)).toBeCloseTo(0.25, 6);
  });

  it('le jour de la réservation, l’urgence est nulle', () => {
    expect(Departs.urgence(Departs.reserver('Le Havre', 100, CAPACITE, P), 100, P)).toBeCloseTo(0, 6);
  });

  it('le jour du départ, elle vaut la part manquante', () => {
    expect(Departs.urgence(aMoitie(), 130, P)).toBeCloseTo(0.5, 6);
  });

  it('un départ plein ne presse plus', () => {
    const plein = Departs.charger(Departs.reserver('Le Havre', 100, CAPACITE, P), 287.8, 6, P);
    expect(Departs.urgence(plein, 125, P)).toBeCloseTo(0, 6);
  });

  it('elle reste entre 0 et 1', () => {
    const d = Departs.reserver('Le Havre', 100, CAPACITE, P);
    for (const jour of [90, 100, 115, 130, 140]) {
      const u = Departs.urgence(d, jour, P);
      expect(u).toBeGreaterThanOrEqual(0);
      expect(u).toBeLessThanOrEqual(1);
    }
  });
});

describe('le départ part à sa date (D-0220 N3, N5)', () => {
  it('avec 100 m³ chargés, 4 conteneurs servent et 6 partent vides, payés 6 × 1 500 €', () => {
    const d = Departs.charger(Departs.reserver('Le Havre', 100, CAPACITE, P), 100, 6, P);
    const r = Departs.partir(d, 130, P);
    expect(r.conteneursVides).toBe(6);
    expect(r.coutConteneursVides).toBe(900_000);
  });

  it('sans bois en attente, aucun départ suivant n’est réservé [D-0345 P2]', () => {
    const r = Departs.partir(Departs.reserver('Le Havre', 100, CAPACITE, P), 130, P);
    expect(r.suivant).toBeNull();
  });

  it('moins d’un conteneur en attente : pas de réservation, le bois attend [D-0345 P2]', () => {
    const r = Departs.partir(Departs.reserver('Le Havre', 100, CAPACITE, P), 130, P, 20);
    expect(r.suivant).toBeNull();
    expect(r.resteEnAttenteM3).toBeCloseTo(20, 6);
  });

  it('un conteneur acheté suffit pour réserver [D-0345 P2]', () => {
    expect(Departs.peutReserverUnDepart(28.78, CAPACITE)).toBe(true);
    expect(Departs.peutReserverUnDepart(28, CAPACITE)).toBe(false);
  });

  it('il ne part pas avant sa date', () => {
    verifierRefus(() => Departs.partir(Departs.reserver('Le Havre', 100, CAPACITE, P), 120, P));
  });
});

describe('valeur du bois pour le négociant (D-0220 N6, R07-10 bis)', () => {
  it('V = prix extérieur − transport jusqu’au port − empotage au m³ : 20 000 − 1 500 − 40 000 / 28,78 = 17 110', () => {
    // 40 000 / 28,78 = 1 389,85, arrondi au centime le plus proche (D-0204) : 1 390.
    expect(Departs.valeurAuM3(20_000, 1_500, CAPACITE, P)).toBe(17_110);
  });
});

describe('lot plus gros que la place restante (D-0221)', () => {
  const aMoitie = () => Departs.charger(Departs.reserver('Le Havre', 100, CAPACITE, P), 143.9, 6, P);

  it('le lot est pris entier : le départ se remplit (287,8 m³), le surplus de 56,1 m³ reste en stock', () => {
    const r = Departs.repartirAchat(aMoitie(), 200);
    expect(r.depart.chargeM3).toBeCloseTo(287.8, 6);
    expect(r.surplusM3).toBeCloseTo(56.1, 6);
  });

  it('un lot qui tient ne laisse pas de surplus', () => {
    const r = Departs.repartirAchat(aMoitie(), 100);
    expect(r.depart.chargeM3).toBeCloseTo(243.9, 6);
    expect(r.surplusM3).toBe(0);
  });

  it('le surplus, plus d’un conteneur, part avec le départ suivant, réservé au même port 30 jours plus tard [D-0345 P2]', () => {
    const plein = Departs.repartirAchat(aMoitie(), 200).depart;
    const r = Departs.partir(plein, 130, P, 56.1);
    expect(r.suivant).toMatchObject({ port: 'Le Havre', dateDepart: 160 });
    expect(r.suivant!.chargeM3).toBeCloseTo(56.1, 6);
    expect(r.resteEnAttenteM3).toBeCloseTo(0, 6);
  });
});

describe('Trésorerie de départ du négociant [D-0340 P1]', () => {
  it('deux mois d’achats : 2 départs de 10 conteneurs de 40 m³ à 50 €/m³ = 40 000 €', () => {
    expect(Departs.tresorerieDeDepartDuNegociant(10, 40, 5_000)).toBe(4_000_000);
  });
});

describe('Port d’export et impôt du négociant [D-0351]', () => {
  const ports = { nouvelle_aquitaine: 150, occitanie: 150, auvergne_rhone_alpes: 300, centre_val_de_loire: 300, grand_est: 400, bourgogne_franche_comte: 500 };

  it('la distance au port dépend de la région, pas de la distance au dehors', () => {
    expect(Departs.distanceAuPortDExport('nouvelle_aquitaine', ports, 250)).toBe(150);
    expect(Departs.distanceAuPortDExport('bourgogne_franche_comte', ports, 250)).toBe(500);
  });

  it('il paie l’impôt sur les sociétés comme toute société : 100 000 € de bénéfice → 25 000 €, 20 750 € s’il est PME ; rien sur une perte', () => {
    const IS = { tauxReduit: 0.15, plafondTauxReduitCentimes: 4_250_000, tauxNormal: 0.25 };
    expect(Departs.impotDuNegociant(10_000_000, false, IS)).toBe(2_500_000);
    expect(Departs.impotDuNegociant(10_000_000, true, IS)).toBe(2_075_000);
    expect(Departs.impotDuNegociant(-500_000, false, IS)).toBe(0);
  });
});

describe('Stock du négociant dans son bénéfice imposable [D-0357]', () => {
  it('au prix payé, ou à ce qu’il peut en tirer si c’est moins', () => {
    expect(Departs.valeurDuStockPourLImpot(1_000_000, 1_400_000)).toBe(1_000_000);
    expect(Departs.valeurDuStockPourLImpot(1_000_000, 700_000)).toBe(700_000);
  });
});
