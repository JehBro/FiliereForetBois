/**
 * Le moule commun des bots (D-0184, I-0061 §2) : limite, espoir, urgence, caractère.
 * Le prix va de l'espoir vers la limite selon urgence^(1/caractère) (S-0237) ; on accepte une offre
 * qui vaut au moins sa prochaine proposition (S-0238) ; aucune règle de partage de l'écart.
 * D-0208 N3 : caractère tiré uniformément sur le logarithme entre `caractere_min` et `caractere_max`.
 */
import { describe, expect, it } from 'vitest';
import { Moule } from './branchement';
import { acheteur, CONCILIANT, DUR, euros, tirageConstant, tirageDeTest, vendeur } from './fixtures';

describe('prix du moment [D-0184, I-0061 §2]', () => {
  it('sans urgence, le vendeur demande son espoir et l\'acheteur offre le sien', () => {
    expect(Moule.prixDuMoment('vendeur', vendeur(0))).toBe(euros(200));
    expect(Moule.prixDuMoment('acheteur', acheteur(0))).toBe(euros(150));
  });

  it('à l\'urgence maximale, chacun est à sa limite, quel que soit son caractère', () => {
    for (const c of [DUR, 1, CONCILIANT]) {
      expect(Moule.prixDuMoment('vendeur', vendeur(1, c))).toBe(euros(150));
      expect(Moule.prixDuMoment('acheteur', acheteur(1, c))).toBe(euros(200));
    }
  });

  it('vendeur : E − (E − L) × u^(1/caractère)', () => {
    // u = 0,5 ; caractère 1 : 200 − 50 × 0,5 = 175 € ; caractère 0,5 : 200 − 50 × 0,25 = 187,50 €
    expect(Moule.prixDuMoment('vendeur', vendeur(0.5, 1))).toBe(euros(175));
    expect(Moule.prixDuMoment('vendeur', vendeur(0.5, DUR))).toBe(euros(187.5));
  });

  it('acheteur : E + (L − E) × u^(1/caractère)', () => {
    // u = 0,5 ; caractère 1 : 150 + 50 × 0,5 = 175 € ; caractère 0,5 : 150 + 50 × 0,25 = 162,50 €
    expect(Moule.prixDuMoment('acheteur', acheteur(0.5, 1))).toBe(euros(175));
    expect(Moule.prixDuMoment('acheteur', acheteur(0.5, DUR))).toBe(euros(162.5));
  });

  it('à urgence égale, un bot dur concède moins qu\'un bot conciliant', () => {
    const dur = Moule.prixDuMoment('vendeur', vendeur(0.3, DUR));
    const conciliant = Moule.prixDuMoment('vendeur', vendeur(0.3, CONCILIANT));
    expect(dur).toBeGreaterThan(conciliant);
  });

  it('le prix reste toujours entre l\'espoir et la limite', () => {
    for (const u of [0, 0.1, 0.37, 0.8, 1]) {
      for (const c of [DUR, 1, CONCILIANT]) {
        const p = Moule.prixDuMoment('vendeur', vendeur(u, c));
        expect(p).toBeGreaterThanOrEqual(euros(150));
        expect(p).toBeLessThanOrEqual(euros(200));
      }
    }
  });

  it('le prix est en centimes entiers, arrondi au plus proche [D-0136, D-0204]', () => {
    // u = 0,5 ; caractère 2 : 200 − 50 × √0,5 = 164,6446… € → 16 464 centimes
    expect(Moule.prixDuMoment('vendeur', vendeur(0.5, CONCILIANT))).toBe(16_464);
  });
});

describe('accepter, refuser, contre-proposer [D-0184, S-0238]', () => {
  it('une offre hors de la limite est refusée', () => {
    expect(Moule.repondre('vendeur', vendeur(0.5), euros(140))).toEqual({ action: 'refuse' });
    expect(Moule.repondre('acheteur', acheteur(0.5), euros(210))).toEqual({ action: 'refuse' });
  });

  it('une offre qui vaut au moins le prix du moment est acceptée', () => {
    expect(Moule.repondre('vendeur', vendeur(0.5), euros(175))).toEqual({ action: 'accepte' });
    expect(Moule.repondre('vendeur', vendeur(0.5), euros(190))).toEqual({ action: 'accepte' });
    expect(Moule.repondre('acheteur', acheteur(0.5), euros(160))).toEqual({ action: 'accepte' });
  });

  it('sinon, le bot contre-propose son prix du moment, pas sa limite [D-0184, précise P6 de D-0144]', () => {
    const r = Moule.repondre('vendeur', vendeur(0.5), euros(160));
    expect(r).toEqual({ action: 'contre_propose', prix: euros(175) });
  });

  it('pas de partage de l\'écart : la contre-proposition ne dépend pas de l\'offre reçue', () => {
    const a = Moule.repondre('vendeur', vendeur(0.5), euros(151));
    const b = Moule.repondre('vendeur', vendeur(0.5), euros(170));
    expect(a).toEqual(b);
  });

  it('une offre pile à la limite n\'est pas refusée : c\'est le pire prix accepté', () => {
    expect(Moule.repondre('vendeur', vendeur(1), euros(150))).toEqual({ action: 'accepte' });
  });
});

describe('espoir [D-0184, I-0061 §2]', () => {
  it('le vendeur vise au-dessus de l\'indice, l\'acheteur en dessous', () => {
    expect(Moule.espoir('vendeur', euros(200), euros(180), 0.1)).toBe(euros(220));
    expect(Moule.espoir('acheteur', euros(200), euros(180), 0.1)).toBe(euros(180));
  });

  it('sans indice (produit jamais vendu), il part du prix de départ réel [R07-02 bis]', () => {
    expect(Moule.espoir('vendeur', null, euros(180), 0.1)).toBe(euros(198));
  });
});

describe('caractère et urgence [D-0184]', () => {
  it('le caractère est tiré dans la plage du type', () => {
    const t = tirageDeTest(7);
    for (let i = 0; i < 500; i++) {
      const c = Moule.caractereALaCreation(0.5, 2, t);
      expect(c).toBeGreaterThanOrEqual(0.5);
      expect(c).toBeLessThanOrEqual(2);
    }
  });

  it('le tirage est uniforme sur le logarithme : le bot médian de 0,5 à 2 vaut 1 [D-0208 N3]', () => {
    expect(Moule.caractereALaCreation(0.5, 2, tirageConstant(0.5))).toBeCloseTo(1, 10);
    expect(Moule.caractereALaCreation(0.5, 2, tirageConstant(0))).toBeCloseTo(0.5, 10);
    expect(Moule.caractereALaCreation(0.5, 2, tirageConstant(0.25))).toBeCloseTo(Math.SQRT1_2, 10);
  });

  it('autant de bots durs que de bots conciliants [D-0208 N3]', () => {
    const t = tirageDeTest(5);
    const caracteres = Array.from({ length: 4_000 }, () => Moule.caractereALaCreation(0.5, 2, t));
    const durs = caracteres.filter((c) => c < 1).length / caracteres.length;
    expect(durs).toBeGreaterThan(0.47);
    expect(durs).toBeLessThan(0.53);
  });

  it('le tirage est reproductible : même graine, même population [D-0136]', () => {
    const a = [1, 2, 3].map(() => Moule.caractereALaCreation(0.5, 2, tirageDeTest(11)));
    const b = [1, 2, 3].map(() => Moule.caractereALaCreation(0.5, 2, tirageDeTest(11)));
    expect(a).toEqual(b);
  });

  it('on retient la plus forte des urgences, ramenée entre 0 et 1', () => {
    expect(Moule.urgenceRetenue([0.2, 0.7, 0.4])).toBe(0.7);
    expect(Moule.urgenceRetenue([1.4])).toBe(1);
    expect(Moule.urgenceRetenue([-0.3, 0])).toBe(0);
  });
});
