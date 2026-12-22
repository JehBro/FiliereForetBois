/**
 * Plateforme de données : adhésion des bots (D-0223, remplace I-0061 §14) ; cotisation, vue et précision (D-0171 F3, F4, F6).
 * Le montant de la cotisation (F3, `cotisation_plateforme_pct` × volume) entre ici déjà calculé.
 */
import { describe, expect, it } from 'vitest';
import { Plateforme } from './branchement';
import type { PlanVerse } from './contrat';

describe('coût des imprévus sur 12 mois (D-0223 A1)', () => {
  it('ruptures, surstocks dégradés, renforts urgents et achats au-dessus de la limite s’additionnent', () => {
    const c = Plateforme.coutImprevus(
      [
        { sorte: 'rupture_ou_arret', jour: 900, cout: 500_000 },
        { sorte: 'surstock_degrade', jour: 950, cout: 200_000 },
        { sorte: 'renfort_urgent', jour: 980, cout: 50_000 },
        { sorte: 'achat_au_dessus_de_la_limite', jour: 990, cout: 30_000 },
      ],
      1_000,
    );
    expect(c).toBe(780_000);
  });

  it('un imprévu de plus de 12 mois ne compte plus', () => {
    expect(Plateforme.coutImprevus([{ sorte: 'rupture_ou_arret', jour: 500, cout: 500_000 }, { sorte: 'renfort_urgent', jour: 980, cout: 50_000 }], 1_000)).toBe(50_000);
  });
});

describe('gain attendu (D-0223 A2, D-0171 F6)', () => {
  it('sa propre part compte : membres 300 + lui 100 sur un bassin de 1 000 = 0,4', () => {
    expect(Plateforme.partCouverteSiAdhere(300, 1_000, 100, false)).toBeCloseTo(0.4, 9);
  });

  it('déjà membre, sa part est déjà dans celle des membres', () => {
    expect(Plateforme.partCouverteSiAdhere(400, 1_000, 100, true)).toBeCloseTo(0.4, 9);
  });

  it('gain attendu = 7 800 € × 0,4 = 3 120 €', () => {
    expect(Plateforme.gainAttendu(780_000, 0.4)).toBe(312_000);
  });
});

describe('décision annuelle (D-0223 A3)', () => {
  it('il adhère si le gain attendu dépasse la cotisation et si sa trésorerie le permet', () => {
    expect(Plateforme.adhere(312_000, 200_000, true)).toBe(true);
  });

  it('pas d’adhésion si le gain ne dépasse pas la cotisation', () => {
    expect(Plateforme.adhere(200_000, 200_000, true)).toBe(false);
    expect(Plateforme.adhere(150_000, 200_000, true)).toBe(false);
  });

  it('pas d’adhésion si sa trésorerie ne le permet pas', () => {
    expect(Plateforme.adhere(312_000, 200_000, false)).toBe(false);
  });

  it('il part après deux ans de suite de gain mesuré sous la cotisation', () => {
    expect(Plateforme.quitte([300_000, 150_000, 120_000], 200_000)).toBe(true);
  });

  it('une seule mauvaise année ne suffit pas, ni deux mauvaises années séparées', () => {
    expect(Plateforme.quitte([300_000, 150_000], 200_000)).toBe(false);
    expect(Plateforme.quitte([150_000, 300_000, 150_000], 200_000)).toBe(false);
  });
});

describe('ce que voit un membre (D-0171 F4)', () => {
  const plans: PlanVerse[] = [
    { acteur: 1, zone: 'Z1', essence: 'chene', mois: '2027-03', volumeM3: 100, prixM3: 9_000 },
    { acteur: 2, zone: 'Z1', essence: 'chene', mois: '2027-03', volumeM3: 50, prixM3: 8_500 },
    { acteur: 2, zone: 'Z2', essence: 'douglas', mois: '2027-04', volumeM3: 80 },
    { acteur: 9, zone: 'Z1', essence: 'chene', mois: '2027-03', volumeM3: 1_000 },
  ];
  const vue = () => Plateforme.vueDuMembre(plans, [1, 2, 3], 3);

  it('les plans des membres sont additionnés par zone, essence et mois', () => {
    const z1 = vue().find((l) => l.zone === 'Z1' && l.essence === 'chene' && l.mois === '2027-03');
    expect(z1?.volumeM3).toBe(150);
    expect(vue()).toHaveLength(2);
  });

  it('les plans d’un non-membre n’y figurent pas', () => {
    expect(vue().reduce((s, l) => s + l.volumeM3, 0)).toBe(230);
  });

  it('ni nom ni prix', () => {
    for (const l of vue()) expect(Object.keys(l).sort()).toEqual(['essence', 'mois', 'volumeM3', 'zone']);
  });

  it('un non-membre ne voit rien', () => {
    expect(Plateforme.vueDuMembre(plans, [1, 2, 3], 9)).toEqual([]);
  });
});
