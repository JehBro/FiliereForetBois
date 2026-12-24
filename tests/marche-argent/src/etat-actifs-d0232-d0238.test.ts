/**
 * Débroussaillement (D-0232 I5), amortissement et revente (D-0234), forêts de protection en
 * mission (D-0236), cartes (D-0237 K2, K3), vol de bois (D-0238).
 * Les paramètres non sourcés passent en argument avec des valeurs de test, sauf ceux que la décision fixe.
 */
import { describe, expect, it } from 'vitest';
import { Actifs, Cartes, Etat } from './branchement';
import { euros } from './fixtures';

describe('débroussaillement [D-0232 I5]', () => {
  it('50 m autour d’une construction à moins de 200 m des bois ; 100 m si la commune l’a décidé ; rien au-delà de 200 m', () => {
    expect(Etat.largeurADebroussailler(150, false)).toBe(50);
    expect(Etat.largeurADebroussailler(150, true)).toBe(100);
    expect(Etat.largeurADebroussailler(250, false)).toBe(0);
  });

  it('10 m le long des accès privés', () => {
    expect(Etat.largeurLeLongDesAcces()).toBe(10);
  });

  it('travail non fait : amende de 50 €/m² et exécution d’office au coût du catalogue, sans blocage (D-0161)', () => {
    expect(Etat.sanctionDebroussaillement(200, euros(0.8))).toEqual({ amende: euros(10_000), executionDOffice: euros(160), bloque: false });
  });
});

describe('amortissement et revente [D-0234]', () => {
  it('durées : camion 5 ans, ligne de scierie 10, bâtiment 30, desserte 15 ; forêt et foncier ne s’amortissent pas (A1)', () => {
    expect(Actifs.dureeDAmortissement('camion')).toBe(5);
    expect(Actifs.dureeDAmortissement('ligne_scierie')).toBe(10);
    expect(Actifs.dureeDAmortissement('batiment')).toBe(30);
    expect(Actifs.dureeDAmortissement('desserte')).toBe(15);
    expect(Actifs.dureeDAmortissement('foret')).toBeNull();
    expect(Actifs.dureeDAmortissement('foncier')).toBeNull();
  });

  it('linéaire : un camion de 150 000 € vaut 90 000 € après 2 ans, 0 après 5 et au-delà (A1)', () => {
    expect(Actifs.valeurComptable(euros(150_000), 5, 2)).toBe(euros(90_000));
    expect(Actifs.valeurComptable(euros(150_000), 5, 5)).toBe(0);
    expect(Actifs.valeurComptable(euros(150_000), 5, 8)).toBe(0);
  });

  it('une forêt garde sa valeur d’achat comptable (A1)', () => {
    expect(Actifs.valeurComptable(euros(200_000), null, 20)).toBe(euros(200_000));
  });

  it('un actif amorti continue de servir ; son entretien × (1 + 0,10 × années au-delà de sa durée) (A2, D-0241 R7)', () => {
    expect(Actifs.entretienAvecLAge(euros(1_000), 5, 4, 0.1, 1)).toBe(euros(1_000));
    expect(Actifs.entretienAvecLAge(euros(1_000), 5, 5, 0.1, 1)).toBe(euros(1_000));
    expect(Actifs.entretienAvecLAge(euros(1_000), 5, 7, 0.1, 1)).toBe(euros(1_200));
    expect(Actifs.entretienAvecLAge(euros(1_000), 5, 8, 0.1, 1)).toBe(euros(1_300));
  });

  it('acheteur d’occasion abstrait : valeur comptable × (1 − 0,5) (A3)', () => {
    expect(Actifs.prixDOccasion(euros(400_000), 0.5)).toBe(euros(200_000));
  });

  it('l’écart avec la valeur comptable est une plus-value ou une moins-value (A3)', () => {
    expect(Actifs.plusValue(euros(100_000), euros(90_000))).toBe(euros(10_000));
    expect(Actifs.plusValue(euros(200_000), euros(400_000))).toBe(-euros(200_000));
  });
});

describe('forêts de protection en mission [D-0236]', () => {
  const coupeSage = { partPreleveeDuPassage: 0.2, plusGrandeOuvertureAres: 20, couvertRestant: 0.8, zoneDeDepartDeBlocs: true, tigesRestantesParHa: 30 };

  it('une coupe dans les règles de protection ne dépasse rien (P2)', () => {
    expect(Etat.reglesDeProtectionDepassees(coupeSage)).toEqual([]);
  });

  it('plus de 25 % du volume par passage, une ouverture de plus de 25 ares, un couvert sous 70 % : chacun est signalé (P2)', () => {
    expect(Etat.reglesDeProtectionDepassees({ ...coupeSage, partPreleveeDuPassage: 0.3 })).toEqual(['plafond_jardinage']);
    expect(Etat.reglesDeProtectionDepassees({ ...coupeSage, plusGrandeOuvertureAres: 30 })).toEqual(['ouverture']);
    expect(Etat.reglesDeProtectionDepassees({ ...coupeSage, couvertRestant: 0.6 })).toEqual(['couvert']);
  });

  it('en zone de départ de blocs, il faut au moins environ 25 tiges/ha ; ailleurs, la règle ne s’applique pas (P2)', () => {
    expect(Etat.reglesDeProtectionDepassees({ ...coupeSage, tigesRestantesParHa: 10 })).toEqual(['tiges_blocs']);
    expect(Etat.reglesDeProtectionDepassees({ ...coupeSage, zoneDeDepartDeBlocs: false, tigesRestantesParHa: 10 })).toEqual([]);
  });

  it('l’infraction n’est pas bloquée, mais durcie : règle citée, contrôle certain, fin de mission, réputation (P1)', () => {
    expect(Etat.infractionEnMission('couvert')).toEqual({
      bloquee: false,
      avertissementCite: 'couvert',
      controleCertain: true,
      finDeMission: true,
      perteDeReputation: true,
    });
  });
});

describe('cartes : prix et collection complète [D-0237]', () => {
  it('commune 100 €, rare 1 000 €, très rare 10 000 € (K2)', () => {
    expect(Cartes.prixCarte('commune')).toBe(euros(100));
    expect(Cartes.prixCarte('rare')).toBe(euros(1_000));
    expect(Cartes.prixCarte('tres_rare')).toBe(euros(10_000));
  });

  it('une collection complète rapporte la somme des prix d’achat de ses cartes (K3)', () => {
    expect(Cartes.creditDeCollection(['commune', 'commune', 'rare', 'tres_rare'])).toBe(euros(11_200));
  });
});

describe('vol de bois [D-0238]', () => {
  it('coupe illégale : 1 à 3 camions de la charge donnée (V1)', () => {
    for (const u of [0, 0.4, 0.999]) {
      const v = Etat.volumeDUnVolSurPied(u, 30);
      expect([30, 60, 90]).toContain(v);
    }
    expect(Etat.volumeDUnVolSurPied(0, 30)).toBe(30);
    expect(Etat.volumeDUnVolSurPied(0.999, 30)).toBe(90);
  });

  it('coupe illégale : 0,5 % par an jusqu’à 200 m d’une route, puis linéaire jusqu’à 0 à 1 km (V1, D-0241 R8)', () => {
    const c = (d: number) => Etat.chanceAnnuelleDeVolSurPied({ distanceRouteM: d, moisDepuisLaDerniereVisite: 3 });
    expect(c(100)).toBeCloseTo(0.005, 12);
    expect(c(200)).toBeCloseTo(0.005, 12);
    expect(c(600)).toBeCloseTo(0.0025, 12);
    expect(c(1_000)).toBe(0);
    expect(c(1_500)).toBe(0);
  });

  it('× 2 si le propriétaire n’est pas venu depuis 12 mois (V1, D-0241 R8)', () => {
    expect(Etat.chanceAnnuelleDeVolSurPied({ distanceRouteM: 100, moisDepuisLaDerniereVisite: 12 })).toBeCloseTo(0.01, 12);
    expect(Etat.chanceAnnuelleDeVolSurPied({ distanceRouteM: 100, moisDepuisLaDerniereVisite: 11 })).toBeCloseTo(0.005, 12);
  });

  it('dépassement de contrat : au plus 10 % du lot (V2)', () => {
    expect(Etat.depassementDeContrat(0.999, 500, 0.1)).toBeLessThanOrEqual(50);
    expect(Etat.depassementDeContrat(0, 500, 0.1)).toBeGreaterThanOrEqual(0);
  });

  it('le dépassement n’est vu que si le lot a été martelé ou vérifié à la réception (V2)', () => {
    expect(Etat.depassementVu(false, false)).toBe(false);
    expect(Etat.depassementVu(true, false)).toBe(true);
    expect(Etat.depassementVu(false, true)).toBe(true);
  });

  it('bord de route : 0,1 % par semaine de stockage, × 2 au-delà de 500 m du bâti, × 0,3 sous surveillance (V3, D-0241 R8)', () => {
    const c = Etat.chanceDeVolParSemaineEnBordDeRoute;
    expect(c(300, false)).toBeCloseTo(0.001, 12);
    expect(c(800, false)).toBeCloseTo(0.002, 12);
    expect(c(800, true)).toBeCloseTo(0.0006, 12);
  });

  it('aucune assurance ne couvre un vol (V4)', () => {
    expect(Etat.volAssurable()).toBe(false);
  });
});
