// L'argent d'un scénario daté (D-0214 K1, D-0369 P1). Tests du développeur.

import { describe, expect, it } from 'vitest';
import { parametresDuScenario } from '../../../noyau/src/partie-assemblee/argent-du-scenario';
import { sc1 } from '../../../noyau/src/scenarios/scenarios';
import fichier from '../../../parametres/parametres-foretbois.json';
import { PARAMETRES_DU_JEU } from '../../../tests/commun/parametres-du-jeu';
import { parametresComplets } from './bassin-d-essai';

const COMPLETS = parametresComplets(PARAMETRES_DU_JEU).valeurs;
const DE_2008 = parametresDuScenario(sc1(50), { ...PARAMETRES_DU_JEU, valeurs: COMPLETS }).valeurs;
const RAPPORT = 25 / (COMPLETS.prix_reference_sur_pied as Record<string, number>).pin_maritime;
const PRIX = ['prix_reference_sur_pied', 'prix_reference_sciages', 'prix_reference_connexes', 'prix_bois_industrie_t', 'prix_reference_chutes_scierie'];

const RESTENT_EN_EUROS_D_AUJOURD_HUI = [
  // D-0369 P3 : montants de 2009, jamais actualisés.
  'aide_transport_chablis', 'aide_rupture_charge_chablis', 'plafond_aide_stockage_chablis_t',
  'serie_prix_pin_maritime_sc1', // D-0370 P1 : déjà en euros de chaque année
  'serie_prix_epicea_sc2', // D-0375 P1 : de même
  'prix_boutique', // de l'argent réel
  'repere_ca_par_m3_scie', // un repère du banc B6, que la partie ne lit pas
];
const parleDEuros = ({ unite, valeur }: { unite: string; valeur: unknown }) => /€/.test(unite) || /euro|_eur|_meur/.test(JSON.stringify(valeur));

describe('l\'argent d\'un scénario daté', () => {
  it.each(PRIX)('ramène %s à 2008, dans son rapport d\'aujourd\'hui au pin maritime', (nom) => {
    const enTable = (valeur: unknown) => (typeof valeur === 'number' ? { valeur } : valeur) as Record<string, number>;
    for (const [produit, prix] of Object.entries(enTable(DE_2008[nom]))) expect(prix).toBeCloseTo(enTable(COMPLETS[nom])[produit] * RAPPORT, 1);
  });

  // Un montant oublié garderait son prix d'aujourd'hui, sans que rien d'autre ne le montre.
  it('n\'oublie aucun montant du fichier', () => {
    const oublies = fichier.entrees.filter(parleDEuros).map(({ nom }) => nom)
      .filter((nom) => JSON.stringify(COMPLETS[nom]) === JSON.stringify(DE_2008[nom]) && COMPLETS[nom] !== 0);
    expect(oublies.sort()).toEqual([...RESTENT_EN_EUROS_D_AUJOURD_HUI].sort());
  });

  it('ramène les coûts dans le même rapport', () => {
    const cout = (nom: string) => DE_2008[nom] as number;
    expect(cout('cout_salarial')).toBeCloseTo((COMPLETS.cout_salarial as number) * RAPPORT, 3);
    expect(cout('cout_surveillance')).toBeCloseTo((COMPLETS.cout_surveillance as number) * RAPPORT, 3);
    const [min, max] = (DE_2008.cout_abattage_debardage as Record<string, number[]>).mecanisable;
    const [minAujourdhui, maxAujourdhui] = (COMPLETS.cout_abattage_debardage as Record<string, number[]>).mecanisable;
    expect(min / max).toBeCloseTo(minAujourdhui / maxAujourdhui, 4);
  });

  it('laisse les taux, les multiplicateurs et les autres paramètres tels quels', () => {
    const { plafond_reduit: plafond, ...taux } = DE_2008.taux_impot_societes as Record<string, number>;
    expect(taux).toEqual({ normal: 0.25, reduit: 0.15 });
    expect(plafond).toBeCloseTo(42_500 * RAPPORT, 3);
    const { route_empierree: route } = DE_2008.niveaux_desserte as Record<string, Record<string, unknown>>;
    expect(route).toMatchObject({ multiplicateur_debardage: 1, humide_possible: true });
    expect(route.cout_m).toBeCloseTo(50 * RAPPORT, 3);
    expect(DE_2008.densite_verte).toEqual(COMPLETS.densite_verte);
  });

  it('garde le barème et la grille d\'assurance lisibles : bornes et capitaux suivent aussi', () => {
    const tranches = DE_2008.bareme_contribution_chaine_controle as Record<string, number | null>[];
    expect(tranches[1].ca_min_meur).toBe(tranches[0].ca_max_meur);
    expect(tranches.at(-1)!.ca_max_meur).toBeNull();
    expect(tranches[1].variable_eur_par_meur).toBe(400);
    const { incendie } = DE_2008.grille_prime_assurance as Record<string, Record<string, number>>;
    expect(Object.keys(incendie)).toEqual([1000, 2000, 5000].map((capital) => String(Math.round(capital * RAPPORT))));
    expect(incendie[Object.keys(incendie)[0]]).toBeCloseTo(2.75 * RAPPORT, 3);
  });
});
