/**
 * Stocks amont : emplacements des lots, dégradation en bord de route et au dépôt.
 * D-0015 (bord de route et dépôt), D-0103 (délai sans perte selon saison et essence, puis déclassement ;
 * attaque qui déclasse le lot entier), D-0104 (trois classes de sensibilité), D-0105 (dépôt arrosé).
 * Métrique M05-6 : ordre rapide < moyenne < lente.
 */
import { describe, expect, it } from 'vitest';
import { Stocks } from './branchement';
import type { ClasseQualite, EtatStocks, LotEnStock, ParametresDegradation, Tirage } from './contrat';
import { ORDRE_DES_QUALITES } from './contrat';
import { DEGRADATION_DE_TEST, m3, tirageConstant, tirageDeTest, v, verifierRefus } from './fixtures';

const rang = (q: ClasseQualite) => ORDRE_DES_QUALITES.indexOf(q);

function lot(id: number, essence: string, jourAbattage: number, modif: Partial<LotEnStock> = {}): LotEnStock {
  return {
    id,
    essence,
    volume: v(30),
    qualite: 'Q1',
    jourAbattage,
    emplacement: { type: 'bord_de_route', parcelle: 5 },
    ...modif,
  };
}

/** Fait vieillir les stocks du jour `debut` au jour `fin` inclus ; rend l'état jour par jour. */
function vieillir(
  etat: EtatStocks,
  debut: number,
  fin: number,
  parametres: ParametresDegradation = DEGRADATION_DE_TEST,
  tirage: Tirage = tirageConstant(0.5),
) {
  const historique: EtatStocks[] = [];
  for (let jour = debut; jour <= fin; jour++) {
    etat = Stocks.degraderUnJour(etat, jour, parametres, tirage);
    historique.push(etat);
  }
  return historique;
}

/** Premier jour où la qualité du lot a baissé. */
function premierDeclassement(historique: EtatStocks[], debut: number, id: number): number {
  const i = historique.findIndex((e) => e.lots.find((l) => l.id === id)!.qualite !== 'Q1');
  return i < 0 ? Infinity : debut + i;
}

describe('un lot est toujours en un seul emplacement [A-0003 Lot, Emplacement]', () => {
  const etat = (): EtatStocks => ({
    lots: [lot(1, 'chene', 0), lot(2, 'chene', 0, { emplacement: { type: 'depot', depot: 1 } })],
    depots: [{ id: 1, type: 'sec' }],
  });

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

describe('dégradation en bord de route [D-0103, D-0104]', () => {
  // Pin maritime (classe rapide) abattu en été (jour 200) : délai sans perte de 20 jours.
  const pinEnEte = (): EtatStocks => ({ lots: [lot(1, 'pin_maritime', 200)], depots: [] });

  it('aucune perte avant le délai propre à la classe et à la saison d\'abattage', () => {
    const h = vieillir(pinEnEte(), 200, 218);
    expect(h.at(-1)!.lots[0].qualite).toBe('Q1');
  });

  // Le rythme du déclassement après le délai (`joursParDeclassement`) est [CONTRAT PROPOSÉ].
  it('passé le délai, le lot perd de la valeur par déclassement', () => {
    const h = vieillir(pinEnEte(), 200, 200 + 20 + 30 + 5);
    expect(rang(h.at(-1)!.lots[0].qualite)).toBeGreaterThan(rang('Q1'));
  });

  it('la qualité ne remonte jamais et ne descend pas sous le rebut', () => {
    const h = vieillir(pinEnEte(), 200, 600);
    const rangs = h.map((e) => rang(e.lots[0].qualite));
    rangs.slice(1).forEach((r, i) => expect(r).toBeGreaterThanOrEqual(rangs[i]));
    expect(h.at(-1)!.lots[0].qualite).toBe('rebut');
  });

  it('le volume du lot ne change pas : la perte est un déclassement', () => {
    const h = vieillir(pinEnEte(), 200, 400);
    expect(m3(h.at(-1)!.lots[0].volume)).toBeCloseTo(30, 6);
  });

  it('ordre des classes : rapide avant moyenne avant lente [D-0104, M05-6]', () => {
    const etat: EtatStocks = {
      lots: [lot(1, 'pin_maritime', 200), lot(2, 'douglas', 200), lot(3, 'chene', 200)],
      depots: [],
    };
    const h = vieillir(etat, 200, 600);
    const pin = premierDeclassement(h, 200, 1);
    const douglas = premierDeclassement(h, 200, 2);
    const chene = premierDeclassement(h, 200, 3);
    expect(pin).toBeLessThan(douglas);
    expect(douglas).toBeLessThan(chene);
  });

  it('le délai dépend de la saison d\'abattage : un pin abattu en hiver tient plus longtemps', () => {
    const etat: EtatStocks = { lots: [lot(1, 'pin_maritime', 10), lot(2, 'pin_maritime', 200)], depots: [] };
    const hHiver = vieillir({ ...etat, lots: [etat.lots[0]] }, 10, 300);
    const hEte = vieillir({ ...etat, lots: [etat.lots[1]] }, 200, 500);
    const tenueHiver = premierDeclassement(hHiver, 10, 1) - 10;
    const tenueEte = premierDeclassement(hEte, 200, 2) - 200;
    expect(tenueHiver).toBeGreaterThan(tenueEte);
  });

  it('le même hasard donne les mêmes stocks [D-0136]', () => {
    const avecRisque = { ...DEGRADATION_DE_TEST, risqueAttaqueParJour: { rapide: 0.05, moyenne: 0.02, lente: 0.01 } };
    const etat: EtatStocks = { lots: [lot(1, 'pin_maritime', 0), lot(2, 'chene', 0)], depots: [] };
    expect(vieillir(etat, 0, 100, avecRisque, tirageDeTest(4))).toEqual(vieillir(etat, 0, 100, avecRisque, tirageDeTest(4)));
  });
});

describe('attaque : le lot entier est déclassé [D-0103]', () => {
  const certaine = { ...DEGRADATION_DE_TEST, risqueAttaqueParJour: { rapide: 1, moyenne: 0, lente: 0 } };
  const etat = (): EtatStocks => ({ lots: [lot(1, 'pin_maritime', 200)], depots: [] });

  it('une attaque déclasse le lot, même avant la fin du délai sans perte', () => {
    const apres = Stocks.degraderUnJour(etat(), 201, certaine, tirageConstant(0));
    expect(rang(apres.lots[0].qualite)).toBeGreaterThan(rang('Q1'));
  });

  it('elle touche le lot entier : il reste un seul lot, de même volume', () => {
    const apres = Stocks.degraderUnJour(etat(), 201, certaine, tirageConstant(0));
    expect(apres.lots).toHaveLength(1);
    expect(m3(apres.lots[0].volume)).toBeCloseTo(30, 6);
  });

  it('sans risque, pas d\'attaque', () => {
    const apres = Stocks.degraderUnJour(etat(), 201, DEGRADATION_DE_TEST, tirageConstant(0));
    expect(apres.lots[0].qualite).toBe('Q1');
  });
});

describe('dépôt de bassin [D-0015, D-0105]', () => {
  it('le dépôt arrosé suspend la dégradation, quand le bord de route se dégrade', () => {
    const etat: EtatStocks = {
      lots: [lot(1, 'pin_maritime', 200), lot(2, 'pin_maritime', 200, { emplacement: { type: 'depot', depot: 1 } })],
      depots: [{ id: 1, type: 'arrose' }],
    };
    const h = vieillir(etat, 200, 600);
    expect(h.at(-1)!.lots.find((l) => l.id === 1)!.qualite).not.toBe('Q1');
    expect(h.at(-1)!.lots.find((l) => l.id === 2)!.qualite).toBe('Q1');
  });
});
