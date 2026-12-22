/**
 * Stocks : emplacements des lots et dégradation des bois stockés.
 * D-0015 : bord de route et dépôt de bassin.
 * D-0206 (amende D-0103 à D-0105) : deux sortes de dégâts (coloration plafonnée à Q3, pourriture jusqu'au
 * rebut), cinq groupes d'essences, apparition au hasard selon la chaleur du mois (L1), vitesse propre au lot
 * (L2), intensité qui croît de vitesse × chaleur × (1 + accélération × intensité) et s'arrête au froid (L3),
 * seuils de classe (L4), arrosage possible sur tout stock en amont du parc (L6), dégradation partout ailleurs.
 *
 * Le facteur en cloche de L2 suit l'outil de D-0200 (somme de 12 tirages − 6) : avec un tirage constant
 * de 0,5, il vaut 1, et la vitesse du lot est la vitesse nominale. Les tests s'en servent pour tomber juste.
 */
import { describe, expect, it } from 'vitest';
import { Stocks } from './branchement';
import type { ClasseQualite, Emplacement, EtatStocks, LotEnStock, ParametresDegradation, Tirage } from './contrat';
import { ORDRE_DES_QUALITES } from './contrat';
import {
  avecLoi,
  DEGRADATION_DE_TEST,
  m3,
  MOIS_CHAUD,
  MOIS_FROID,
  tirageConstant,
  tirageDeTest,
  v,
  verifierRefus,
} from './fixtures';

const rang = (q: ClasseQualite) => ORDRE_DES_QUALITES.indexOf(q);
const BORD_DE_ROUTE: Emplacement = { type: 'bord_de_route', parcelle: 5 };
const DEPOT: Emplacement = { type: 'depot', depot: 1 };
const AU_MILIEU = tirageConstant(0.5); // facteur en cloche = 1 ; apparaît si la chance dépasse 0,5

function lot(id: number, essence: string, modif: Partial<LotEnStock> = {}): LotEnStock {
  return {
    id,
    essence,
    volume: v(30),
    qualiteALAbattage: 'Q1',
    qualite: 'Q1',
    jourAbattage: 0,
    emplacement: BORD_DE_ROUTE,
    degats: {
      coloration: { installe: false, intensite: 0, vitesse: 0 },
      pourriture: { installe: false, intensite: 0, vitesse: 0 },
    },
    attaque: false,
    sec: false,
    ...modif,
  };
}

const stocks = (...lots: LotEnStock[]): EtatStocks => ({ lots, depots: [{ id: 1 }], arrosages: [] });

/** Fait passer `jours` jours du même mois ; rend l'état après chaque jour. */
function vieillir(
  etat: EtatStocks,
  jours: number,
  parametres: ParametresDegradation,
  { mois = MOIS_CHAUD, tirage = AU_MILIEU, premierJour = 1 }: { mois?: number; tirage?: Tirage; premierJour?: number } = {},
) {
  const historique: EtatStocks[] = [];
  for (let i = 0; i < jours; i++) {
    etat = Stocks.degraderUnJour(etat, premierJour + i, mois, parametres, tirage);
    historique.push(etat);
  }
  return historique;
}

const leLot = (etat: EtatStocks, id = 1) => etat.lots.find((l) => l.id === id)!;

// Lois de test.
const COLORATION_CERTAINE = avecLoi('pins', 'coloration', { chanceApparition: 1, vitesse: 0.7, acceleration: 0 });
const POURRITURE_CERTAINE = avecLoi('pins', 'pourriture', { chanceApparition: 1, vitesse: 0.7, acceleration: 0 });

describe('un lot est toujours en un seul emplacement [A-0003 Lot, Emplacement]', () => {
  const etat = () => stocks(lot(1, 'chene'), lot(2, 'chene', { emplacement: DEPOT }));

  it('déplacer un lot le retire de son emplacement et le pose au nouveau', () => {
    const apres = Stocks.deplacer(etat(), 1, { type: 'camion', camion: 7 });
    const deplace = apres.lots.filter((l) => l.id === 1);
    expect(deplace).toHaveLength(1);
    expect(deplace[0].emplacement).toEqual({ type: 'camion', camion: 7 });
  });

  it('le déplacement garde le volume et ne touche pas les autres lots', () => {
    const apres = Stocks.deplacer(etat(), 1, { type: 'camion', camion: 7 });
    expect(apres.lots.reduce((s, l) => s + m3(l.volume), 0)).toBeCloseTo(60, 6);
    expect(apres.lots.find((l) => l.id === 2)).toEqual(etat().lots[1]);
  });

  it('déplacer un lot inconnu est refusé', () => {
    verifierRefus(() => Stocks.deplacer(etat(), 99, { type: 'camion', camion: 7 }));
  });
});

describe('apparition au hasard, selon la chaleur [D-0206 L1]', () => {
  it('sans chance d\'apparition, le lot ne se dégrade jamais', () => {
    const h = vieillir(stocks(lot(1, 'pin_maritime')), 365, DEGRADATION_DE_TEST);
    expect(leLot(h.at(-1)!).degats.coloration.installe).toBe(false);
    expect(leLot(h.at(-1)!).qualite).toBe('Q1');
  });

  it('par temps chaud, le dégât apparaît quand le tirage tombe sous la chance du jour', () => {
    const h = vieillir(stocks(lot(1, 'pin_maritime')), 1, COLORATION_CERTAINE);
    expect(leLot(h[0]).degats.coloration.installe).toBe(true);
  });

  it('par temps froid (chaleur nulle), rien n\'apparaît', () => {
    const h = vieillir(stocks(lot(1, 'pin_maritime')), 60, COLORATION_CERTAINE, { mois: MOIS_FROID });
    expect(leLot(h.at(-1)!).degats.coloration.installe).toBe(false);
  });

  it('une attaque d\'insectes multiplie la chance d\'apparition', () => {
    const faible = avecLoi('pins', 'coloration', { chanceApparition: 0.1, vitesse: 1, acceleration: 0 });
    const tirage = tirageConstant(0.3); // 0,3 > 0,1, mais 0,3 < 0,1 × 4
    const sans = vieillir(stocks(lot(1, 'pin_maritime')), 1, faible, { tirage });
    const avec = vieillir(stocks(lot(1, 'pin_maritime', { attaque: true })), 1, faible, { tirage });
    expect(leLot(sans[0]).degats.coloration.installe).toBe(false);
    expect(leLot(avec[0]).degats.coloration.installe).toBe(true);
  });

  it('le délai sans perte n\'est plus garanti : le jour d\'apparition varie d\'un lot à l\'autre', () => {
    const loi = avecLoi('pins', 'coloration', { chanceApparition: 0.05, vitesse: 1, acceleration: 0 });
    const lots = Array.from({ length: 200 }, (_, i) => lot(i + 1, 'pin_maritime'));
    const h = vieillir(stocks(...lots), 120, loi, { tirage: tirageDeTest(21) });
    const jourDApparition = (id: number) => h.findIndex((e) => leLot(e, id).degats.coloration.installe);
    const jours = lots.map((l) => jourDApparition(l.id)).filter((j) => j >= 0);
    expect(Math.min(...jours)).toBeLessThan(10);
    expect(Math.max(...jours)).toBeGreaterThan(30);
  });
});

describe('vitesse propre au lot [D-0206 L2]', () => {
  it('deux lots semblables tirent des vitesses différentes', () => {
    const h = vieillir(stocks(lot(1, 'pin_maritime'), lot(2, 'pin_maritime')), 1, COLORATION_CERTAINE, {
      tirage: tirageDeTest(8),
    });
    expect(leLot(h[0], 1).degats.coloration.vitesse).not.toBe(leLot(h[0], 2).degats.coloration.vitesse);
  });

  it('avec un facteur en cloche égal à 1, la vitesse du lot est la vitesse du groupe', () => {
    const h = vieillir(stocks(lot(1, 'pin_maritime')), 1, COLORATION_CERTAINE);
    expect(leLot(h[0]).degats.coloration.vitesse).toBeCloseTo(0.7, 9);
  });

  it('le facteur en cloche est centré sur 1, d\'écart-type `ecart_vitesse_degradation` [D-0208 N1]', () => {
    const lots = Array.from({ length: 2_000 }, (_, i) => lot(i + 1, 'pin_maritime'));
    const h = vieillir(stocks(...lots), 1, COLORATION_CERTAINE, { tirage: tirageDeTest(31) });
    const facteurs = h[0].lots.map((l) => l.degats.coloration.vitesse / 0.7);
    const moyenne = facteurs.reduce((a, b) => a + b, 0) / facteurs.length;
    const ecart = Math.sqrt(facteurs.reduce((a, f) => a + (f - moyenne) ** 2, 0) / facteurs.length);
    expect(moyenne).toBeGreaterThan(0.98);
    expect(moyenne).toBeLessThan(1.02);
    expect(ecart).toBeGreaterThan(0.23);
    expect(ecart).toBeLessThan(0.27);
  });

  it('avec un écart nul, tous les lots prennent la vitesse du groupe [D-0208 N1]', () => {
    const sansEcart = { ...COLORATION_CERTAINE, ecartVitesse: 0 };
    const h = vieillir(stocks(lot(1, 'pin_maritime'), lot(2, 'pin_maritime')), 1, sansEcart, { tirage: tirageDeTest(8) });
    expect(leLot(h[0], 1).degats.coloration.vitesse).toBeCloseTo(0.7, 9);
    expect(leLot(h[0], 2).degats.coloration.vitesse).toBeCloseTo(0.7, 9);
  });

  it('le même hasard donne les mêmes stocks [D-0136]', () => {
    const loi = avecLoi('pins', 'coloration', { chanceApparition: 0.05, vitesse: 1, acceleration: 0.02 });
    const etat = stocks(lot(1, 'pin_maritime'), lot(2, 'pin_maritime'));
    expect(vieillir(etat, 100, loi, { tirage: tirageDeTest(4) })).toEqual(
      vieillir(etat, 100, loi, { tirage: tirageDeTest(4) }),
    );
  });
});

describe('allure du dégât [D-0206 L3]', () => {
  const intensites = (h: EtatStocks[], sorte: 'coloration' | 'pourriture' = 'coloration') =>
    h.map((e) => leLot(e).degats[sorte].intensite);
  const ecarts = (xs: number[]) => xs.slice(1).map((x, i) => x - xs[i]);

  it('sans accélération, l\'intensité croît à vitesse constante (vitesse × chaleur)', () => {
    const i = intensites(vieillir(stocks(lot(1, 'pin_maritime')), 12, COLORATION_CERTAINE));
    ecarts(i.slice(2)).forEach((e) => expect(e).toBeCloseTo(0.7, 9));
  });

  it('avec une accélération, le dégât s\'emballe', () => {
    const loi = avecLoi('pins', 'coloration', { chanceApparition: 1, vitesse: 0.7, acceleration: 0.05 });
    const e = ecarts(intensites(vieillir(stocks(lot(1, 'pin_maritime')), 12, loi)).slice(2));
    e.slice(1).forEach((x, k) => expect(x).toBeGreaterThan(e[k]));
  });

  it('la croissance suit la chaleur du mois', () => {
    const tiede = { ...COLORATION_CERTAINE, facteurChaleur: COLORATION_CERTAINE.facteurChaleur.map(() => 0.6) };
    const i = intensites(vieillir(stocks(lot(1, 'pin_maritime')), 12, tiede, { mois: 3 }));
    ecarts(i.slice(2)).forEach((e) => expect(e).toBeCloseTo(0.42, 9)); // 0,7 × 0,6
  });

  it('par temps froid, un dégât installé s\'arrête net', () => {
    const chaud = vieillir(stocks(lot(1, 'pin_maritime')), 10, COLORATION_CERTAINE);
    const avant = leLot(chaud.at(-1)!).degats.coloration.intensite;
    const froid = vieillir(chaud.at(-1)!, 30, COLORATION_CERTAINE, { mois: MOIS_FROID, premierJour: 11 });
    expect(leLot(froid.at(-1)!).degats.coloration.intensite).toBe(avant);
  });

  it('quand le bois est sec, la coloration s\'arrête, pas la pourriture', () => {
    const lesDeux = avecLoi('pins', 'pourriture', { chanceApparition: 1, vitesse: 0.7, acceleration: 0 }, COLORATION_CERTAINE);
    const h = vieillir(stocks(lot(1, 'pin_maritime', { sec: true })), 10, lesDeux);
    expect(leLot(h.at(-1)!).degats.coloration.intensite).toBe(0);
    expect(leLot(h.at(-1)!).degats.pourriture.intensite).toBeGreaterThan(0);
  });

  it('le groupe de l\'essence fixe sa loi : le chêne ne prend pas la coloration des pins', () => {
    const h = vieillir(stocks(lot(1, 'pin_maritime'), lot(2, 'chene')), 20, COLORATION_CERTAINE);
    expect(leLot(h.at(-1)!, 1).degats.coloration.intensite).toBeGreaterThan(0);
    expect(leLot(h.at(-1)!, 2).degats.coloration.installe).toBe(false);
  });
});

describe('seuils de classe [D-0206 L4, J2, J3]', () => {
  /** Vérifie, jour par jour, la qualité attendue pour l'intensité du jour (on évite les valeurs pile au seuil). */
  function verifierSeuils(h: EtatStocks[], sorte: 'coloration' | 'pourriture', attendue: (i: number) => ClasseQualite) {
    let verifies = 0;
    for (const e of h) {
      const i = leLot(e).degats[sorte].intensite;
      if ([2, 5, 10, 20, 50].some((s) => Math.abs(i - s) < 1e-6)) continue;
      expect(leLot(e).qualite).toBe(attendue(i));
      verifies++;
    }
    expect(verifies).toBeGreaterThan(50);
  }

  it('coloration : une classe perdue à 5 % puis à 20 % de la section, jamais sous Q3', () => {
    const h = vieillir(stocks(lot(1, 'pin_maritime')), 110, COLORATION_CERTAINE);
    expect(leLot(h.at(-1)!).degats.coloration.intensite).toBeGreaterThan(50);
    verifierSeuils(h, 'coloration', (i) => (i < 5 ? 'Q1' : i < 20 ? 'Q2' : 'Q3'));
  });

  it('coloration : un lot parti de Q2 descend en Q3 et y reste', () => {
    const h = vieillir(stocks(lot(1, 'pin_maritime', { qualiteALAbattage: 'Q2', qualite: 'Q2' })), 110, COLORATION_CERTAINE);
    verifierSeuils(h, 'coloration', (i) => (i < 5 ? 'Q2' : 'Q3'));
  });

  it('pourriture : une classe perdue à 2 % et à 5 % de perte de masse, rebut à 10 %', () => {
    const h = vieillir(stocks(lot(1, 'pin_maritime')), 60, POURRITURE_CERTAINE);
    verifierSeuils(h, 'pourriture', (i) => (i < 2 ? 'Q1' : i < 5 ? 'Q2' : i < 10 ? 'Q3' : 'rebut'));
    expect(leLot(h.at(-1)!).qualite).toBe('rebut');
  });

  /** Un lot qui porte déjà les deux dégâts, figés (vitesse nulle), pour lire la classe qui en résulte. */
  const lesDeuxDegats = (coloration: number, pourriture: number) =>
    lot(1, 'pin_maritime', {
      degats: {
        coloration: { installe: true, intensite: coloration, vitesse: 0 },
        pourriture: { installe: true, intensite: pourriture, vitesse: 0 },
      },
    });

  it('coloration et pourriture : le lot prend la pire des deux classes [D-0208 N2]', () => {
    // coloration 25 % → Q3 ; pourriture 3 % → Q2 : le lot est en Q3
    const h = vieillir(stocks(lesDeuxDegats(25, 3)), 1, DEGRADATION_DE_TEST);
    expect(leLot(h[0]).qualite).toBe('Q3');
  });

  it('les pertes des deux dégâts ne s\'additionnent pas [D-0208 N2]', () => {
    // coloration 6 % → Q2 (une classe) ; pourriture 6 % → Q3 (deux classes) : Q3, pas trois classes perdues
    const h = vieillir(stocks(lesDeuxDegats(6, 6)), 1, DEGRADATION_DE_TEST);
    expect(leLot(h[0]).qualite).toBe('Q3');
  });

  it('la qualité ne remonte jamais', () => {
    const h = vieillir(stocks(lot(1, 'pin_maritime')), 60, POURRITURE_CERTAINE);
    const rangs = h.map((e) => rang(leLot(e).qualite));
    rangs.slice(1).forEach((r, k) => expect(r).toBeGreaterThanOrEqual(rangs[k]));
  });

  it('le volume du lot ne change pas : la perte est un déclassement', () => {
    const h = vieillir(stocks(lot(1, 'pin_maritime')), 60, POURRITURE_CERTAINE);
    expect(m3(leLot(h.at(-1)!).volume)).toBeCloseTo(30, 6);
  });
});

describe('la dégradation s\'applique partout, camion et parc compris [D-0206]', () => {
  for (const emplacement of [
    { type: 'camion', camion: 7 },
    { type: 'stock_entree', scierie: 3 },
    { type: 'box', scierie: 3, classe: 2 },
  ] as Emplacement[]) {
    it(`en ${emplacement.type}`, () => {
      const h = vieillir(stocks(lot(1, 'pin_maritime', { emplacement })), 20, COLORATION_CERTAINE);
      expect(leLot(h.at(-1)!).degats.coloration.intensite).toBeGreaterThan(0);
    });
  }
});

describe('arrosage d\'un stock en amont du parc [D-0206 L6, D-0105 amendée]', () => {
  it('on peut l\'installer en bord de route ou sur un dépôt', () => {
    let etat = stocks();
    etat = Stocks.installerArrosage(etat, BORD_DE_ROUTE, 0);
    etat = Stocks.installerArrosage(etat, DEPOT, 0);
    expect(etat.arrosages).toHaveLength(2);
  });

  for (const emplacement of [
    { type: 'stock_entree', scierie: 3 },
    { type: 'box', scierie: 3, classe: 2 },
    { type: 'camion', camion: 7 },
  ] as Emplacement[]) {
    it(`on ne peut pas arroser en ${emplacement.type} (le parc à grumes ne s'arrose pas)`, () => {
      verifierRefus(() => Stocks.installerArrosage(stocks(), emplacement, 0));
    });
  }

  it('sous arrosage, rien n\'apparaît ni ne progresse', () => {
    const arrose = Stocks.installerArrosage(stocks(lot(1, 'pin_maritime', { emplacement: DEPOT })), DEPOT, 0);
    const h = vieillir(arrose, 300, COLORATION_CERTAINE);
    expect(leLot(h.at(-1)!).degats.coloration.installe).toBe(false);
  });

  it('un dégât déjà installé ne progresse plus sous arrosage', () => {
    const chaud = vieillir(stocks(lot(1, 'pin_maritime', { emplacement: DEPOT })), 10, COLORATION_CERTAINE);
    const avant = leLot(chaud.at(-1)!).degats.coloration.intensite;
    const arrose = Stocks.installerArrosage(chaud.at(-1)!, DEPOT, 10);
    const h = vieillir(arrose, 100, COLORATION_CERTAINE, { premierJour: 11 });
    expect(leLot(h.at(-1)!).degats.coloration.intensite).toBe(avant);
  });

  it('passé la durée maximale de suspension, la dégradation reprend', () => {
    const courte = { ...COLORATION_CERTAINE, dureeSuspensionArroseJours: 30 };
    const arrose = Stocks.installerArrosage(stocks(lot(1, 'pin_maritime', { emplacement: DEPOT })), DEPOT, 0);
    const h = vieillir(arrose, 60, courte);
    expect(leLot(h[10]).degats.coloration.installe).toBe(false);
    expect(leLot(h.at(-1)!).degats.coloration.installe).toBe(true);
  });

  it('à l\'arrêt de l\'arrosage, le lot repart comme un bois abattu le jour même', () => {
    const arrose = Stocks.installerArrosage(stocks(lot(1, 'pin_maritime', { emplacement: DEPOT })), DEPOT, 0);
    const arrete = Stocks.arreterArrosage(arrose, DEPOT, 400);
    expect(leLot(arrete).jourAbattage).toBe(400);
    expect(arrete.arrosages).toHaveLength(0);
  });

  it('un arrosage ne protège que les lots de son emplacement', () => {
    const etat = Stocks.installerArrosage(
      stocks(lot(1, 'pin_maritime', { emplacement: DEPOT }), lot(2, 'pin_maritime')),
      DEPOT,
      0,
    );
    const h = vieillir(etat, 20, COLORATION_CERTAINE);
    expect(leLot(h.at(-1)!, 1).degats.coloration.installe).toBe(false);
    expect(leLot(h.at(-1)!, 2).degats.coloration.installe).toBe(true);
  });
});

describe('Arrivées puis dégradation (D-0215 J2)', () => {
  it('un lot arrivé ce jour se dégrade dès ce jour : comme s’il était déjà en stock au moment de la dégradation', () => {
    const avant = stocks(lot(1, 'pin_maritime'));
    const arrive = lot(2, 'pin_maritime', { emplacement: DEPOT, jourAbattage: 20 });
    const parametres = DEGRADATION_DE_TEST;
    expect(Stocks.journeeDesStocks(avant, [arrive], 20, MOIS_CHAUD, parametres, AU_MILIEU)).toEqual(
      Stocks.degraderUnJour(stocks(lot(1, 'pin_maritime'), arrive), 20, MOIS_CHAUD, parametres, AU_MILIEU),
    );
  });
});
