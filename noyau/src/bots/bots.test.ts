import { describe, expect, it } from 'vitest';
import { taillesDesScieries } from './depart-du-bassin';
import { margeMoyenne } from './vie-des-scieries';
import { prixDuMoment, repondre, espoir } from './moule';
import { urgenceStock, coutArretEvite, urgenceETF, urgenceTresorerie, valeurDUsage } from './limites';
import { offreSousPli, choisirLots } from './seance';
import { servir, type Demande } from './clients';
import { propositionOuverte } from './gre-a-gre';
import { probabiliteMensuelleDeBase, decalageDuPlan, facteurPrix } from './coupes';
import { postesDeLaSemaine } from './production';
import { reventeSuspecte, disponible } from './comptes';

const tirageFixe = { uniforme: () => 0.5 };
const demande = (acheteur: number, autres: Partial<Demande> = {}): Demande => ({
  acheteur,
  volumeM3: 100,
  prixUnitaire: 10_000,
  coutDuDelaiDePaiement: 0,
  risqueAcheteur: 0,
  bonusRelation: 0,
  sousContrat: false,
  ancienneteRelationJours: 0,
  ...autres,
});

describe('moule', () => {
  it('refuse une urgence hors de [0, 1] et un caractère nul', () => {
    const p = { espoir: 200, limite: 150, urgence: 1.2, caractere: 1 };
    expect(() => prixDuMoment('vendeur', p)).toThrow(RangeError);
    expect(() => prixDuMoment('vendeur', { ...p, urgence: 0.5, caractere: 0 })).toThrow(RangeError);
  });

  it("l'acheteur refuse au-dessus de sa limite et contre-propose son prix sinon", () => {
    const p = { espoir: 150, limite: 200, urgence: 0, caractere: 1 };
    expect(repondre('acheteur', p, 201)).toEqual({ action: 'refuse' });
    expect(repondre('acheteur', p, 150)).toEqual({ action: 'accepte' });
    expect(repondre('acheteur', p, 180)).toEqual({ action: 'contre_propose', prix: 150 });
  });

  it("sans indice, l'espoir part du prix de départ", () => {
    expect(espoir('acheteur', null, 1_000, 0.1)).toBe(900);
  });
});

describe('limites', () => {
  it('urgence de stock : nulle au-delà de la cible, entière sans stock', () => {
    const couverture = { stockM3: 0, achetesNonLivresM3: 0, contratsAttendusM3: 0, consommationJourM3: 10 };
    expect(urgenceStock(30, couverture)).toBe(1);
    expect(urgenceStock(30, { ...couverture, stockM3: 600 })).toBe(0);
  });

  it('refuse les divisions par zéro', () => {
    expect(() => coutArretEvite(1_000, 0)).toThrow(RangeError);
    expect(() => urgenceETF(1, 0)).toThrow(RangeError);
    expect(() => urgenceTresorerie(1, 0)).toThrow(RangeError);
  });

  it("l'exploitation ne compte que sur pied", () => {
    const comptes = { rendementSciage: 0.5, prixSciagesM3: 200, valeurConnexesM3: 20, coutSciageM3: 50, transportM3: 10, exploitationM3: 30, surPied: false };
    expect(valeurDUsage(comptes)).toBe(50);
    expect(valeurDUsage({ ...comptes, surPied: true })).toBe(20);
  });
});

describe('séance sous pli', () => {
  it('refuse moins d\'un concurrent attendu', () => {
    expect(() => offreSousPli(200, 100, 0)).toThrow(RangeError);
  });

  it('saute un lot trop cher et prend le suivant qui tient dans le disponible', () => {
    const candidats = [
      { lot: 1, limite: 300, offre: 200 },
      { lot: 2, limite: 150, offre: 90 },
      { lot: 3, limite: 100, offre: 60 },
    ];
    expect(choisirLots(candidats, 160)).toEqual([2, 3]);
  });

  it('sert d’abord les lots dont l’offre atteint le prix demandé, en argent et en volume (D-0349)', () => {
    const candidats = [
      { lot: 1, limite: 300, offre: 100, offreBasse: true, volumeM3: 50 },
      { lot: 2, limite: 120, offre: 100, offreBasse: false, volumeM3: 60 },
      { lot: 3, limite: 150, offre: 40, offreBasse: true, volumeM3: 40 },
    ];
    expect(choisirLots(candidats, 1_000, 100)).toEqual([2, 3]);
    expect(choisirLots(candidats, 150, 1_000)).toEqual([2, 3]);
  });
});

describe('servir', () => {
  it("après la contre-proposition, les demandes suivantes ne sont pas servies", () => {
    const r = servir(150, [demande(1, { prixUnitaire: 12_000 }), demande(2, { prixUnitaire: 11_000 }), demande(3)], tirageFixe);
    expect(r.contrePropositions).toEqual([{ acheteur: 2, volumeM3: 50 }]);
    expect(r.nonServies).toEqual([3]);
  });

  it("l'ordre de réception des demandes ne change pas le résultat", () => {
    const a = servir(100, [demande(1), demande(2), demande(3)], { uniforme: () => 0.3 });
    const b = servir(100, [demande(3), demande(1), demande(2)], { uniforme: () => 0.3 });
    expect(a).toEqual(b);
  });
});

describe('gré à gré, coupes, production, comptes', () => {
  it('une proposition n\'est pas ouverte avant son émission', () => {
    expect(propositionOuverte(10, 9, 3)).toBe(false);
  });

  it('refuse un taux sur 5 ans de 100 % et un indice nul', () => {
    expect(() => probabiliteMensuelleDeBase(1)).toThrow(RangeError);
    expect(() => facteurPrix(0, 200, 1)).toThrow(RangeError);
  });

  it('pile à la tolérance, le plan ne bouge pas', () => {
    expect(decalageDuPlan(0, 170, 200, 0.15, 3)).toBe(0);
    expect(decalageDuPlan(0, 230, 200, 0.15, 3)).toBe(0);
  });

  it('le nombre de postes ne descend pas sous zéro et ne bouge pas à marge nulle', () => {
    expect(postesDeLaSemaine(0, 3, 10, -1, 8)).toBe(0);
    expect(postesDeLaSemaine(2, 3, 10, 0, 8)).toBe(2);
  });

  it('revente : pile au délai et pile à la marge, elle est suspecte', () => {
    const revente = { jourAchat: 0, jourRevente: 30, prixAchat: 10_000, prixRevente: 12_500, transforme: false };
    expect(reventeSuspecte(revente, 30, 0.25)).toBe(true);
    expect(disponible(0, 0, 0)).toBe(0);
  });
});

describe('caractère à la création', () => {
  it('refuse une plage vide ou négative', async () => {
    const { caractereALaCreation } = await import('./moule');
    expect(() => caractereALaCreation(0, 2, tirageFixe)).toThrow(RangeError);
    expect(() => caractereALaCreation(2, 0.5, tirageFixe)).toThrow(RangeError);
    expect(caractereALaCreation(1, 1, tirageFixe)).toBe(1);
  });
});

describe('taille des scieries du bassin (D-0318)', () => {
  const capacites = { grande: 200, moyenne: 40, petite: 5 };

  it('le nombre est tenu, et les plus grosses lignes prennent la place qui reste', () => {
    expect(taillesDesScieries(4, 60, capacites, 1)).toEqual(['moyenne', 'petite', 'petite', 'petite']);
    expect(taillesDesScieries(4, 90, capacites, 1)).toEqual(['moyenne', 'moyenne', 'petite', 'petite']);
    expect(taillesDesScieries(2, 300, capacites, 1)).toEqual(['grande', 'moyenne']);
  });

  it('pas plus de petites que la capacité n\'en porte, et au moins une', () => {
    expect(taillesDesScieries(4, 12, capacites, 1)).toEqual(['petite', 'petite']);
    expect(taillesDesScieries(4, 1, capacites, 1)).toEqual(['petite']);
  });
});

describe('la marge moyenne (D-0317 P1)', () => {
  it('ne se juge pas avant trois ans', () => {
    expect(margeMoyenne([-10, -10], 3)).toBeNull();
    expect(margeMoyenne([99, 3, 6, 9], 3)).toBe(6);
  });
});
