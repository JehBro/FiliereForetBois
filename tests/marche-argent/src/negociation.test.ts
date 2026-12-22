/**
 * Gré à gré, indice des prix, contrats d'approvisionnement, réservation.
 * D-0142 et D-0144 (I-0043 P3, P4) : gré à gré en échanges bornés ; contrat au prix de l'indice à la
 * signature, révisé sur l'indice tous les `periode_revision_contrat`.
 * D-0182 : aucun prix fixé ; le seul prix affiché est un indice tiré des transactions récentes,
 * par produit et par région ; sa valeur de départ vient des prix de référence réels (D-0127).
 * ARCHITECTURE §6 [PROPOSITION ARCHITECTURE] : une proposition d'achat réserve la trésorerie.
 */
import { describe, expect, it } from 'vitest';
import { Marche } from './branchement';
import type { Transaction } from './contrat';
import { euros, verifierRefus } from './fixtures';

describe('gré à gré [I-0043 P3]', () => {
  const ouverte = () => Marche.ouvrirGreAGre(1, 100, 7, euros(9_000));

  it('le vendeur propose un prix ; c\'est à l\'acheteur de répondre', () => {
    const n = ouverte();
    expect(n.etat).toBe('ouverte');
    expect(n.prixProposeCentimes).toBe(euros(9_000));
    expect(n.doitRepondre).toBe('acheteur');
  });

  it('accepter conclut la vente au prix proposé', () => {
    const n = Marche.repondre(ouverte(), { type: 'accepter' }, 2);
    expect(n.etat).toBe('conclue');
    expect(n.prixProposeCentimes).toBe(euros(9_000));
  });

  it('refuser rompt la négociation', () => {
    expect(Marche.repondre(ouverte(), { type: 'refuser' }, 2).etat).toBe('rompue');
  });

  it('contre-proposer change le prix et passe la main à l\'autre partie', () => {
    const n = Marche.repondre(ouverte(), { type: 'contre_proposer', prixCentimes: euros(8_000) }, 2);
    expect(n.etat).toBe('ouverte');
    expect(n.prixProposeCentimes).toBe(euros(8_000));
    expect(n.doitRepondre).toBe('vendeur');
    expect(n.contrePropositions).toBe(1);
  });

  it('le vendeur peut accepter la contre-proposition de l\'acheteur', () => {
    const contre = Marche.repondre(ouverte(), { type: 'contre_proposer', prixCentimes: euros(8_000) }, 2);
    const n = Marche.repondre(contre, { type: 'accepter' }, 2);
    expect(n.etat).toBe('conclue');
    expect(n.prixProposeCentimes).toBe(euros(8_000));
  });

  // « au plus tours_negociation échanges » est décidé ; que la contre-proposition de trop rompe
  // la négociation (plutôt qu'être refusée) est [CONTRAT PROPOSÉ].
  it('au-delà du nombre d\'échanges permis, une contre-proposition rompt la négociation', () => {
    let n = ouverte();
    n = Marche.repondre(n, { type: 'contre_proposer', prixCentimes: euros(8_000) }, 2);
    n = Marche.repondre(n, { type: 'contre_proposer', prixCentimes: euros(8_600) }, 2);
    expect(n.etat).toBe('ouverte');
    n = Marche.repondre(n, { type: 'contre_proposer', prixCentimes: euros(8_200) }, 2);
    expect(n.etat).toBe('rompue');
  });

  it('on ne répond pas à une négociation close', () => {
    const close = Marche.repondre(ouverte(), { type: 'refuser' }, 2);
    verifierRefus(() => Marche.repondre(close, { type: 'accepter' }, 2));
  });
});

// ---------------------------------------------------------------- indice

function transaction(id: number, jour: number, prixEuros: number, modif: Partial<Transaction> = {}): Transaction {
  return {
    id,
    produit: 'chene_Q2_50',
    region: 'loire',
    jour,
    prixUnitaireCentimes: euros(prixEuros),
    volumeM3: 50,
    vendeur: 100,
    acheteur: 200,
    ...modif,
  };
}

const DEPART = euros(180);
const FENETRE = 90;
const indice = (transactions: Transaction[], jour = 400) =>
  Marche.indice(transactions, 'chene_Q2_50', 'loire', jour, FENETRE, DEPART);

describe('indice des prix [D-0182, D-0142]', () => {
  it('sans transaction, l\'indice vaut sa valeur de départ (prix de référence réel, D-0127)', () => {
    expect(indice([])).toBe(DEPART);
  });

  it('il suit les transactions récentes', () => {
    expect(indice([transaction(1, 380, 210)])).toBe(euros(210));
  });

  it('il reste entre le plus bas et le plus haut prix de la fenêtre', () => {
    const i = indice([transaction(1, 350, 200), transaction(2, 370, 240), transaction(3, 390, 220)]);
    expect(i).toBeGreaterThanOrEqual(euros(200));
    expect(i).toBeLessThanOrEqual(euros(240));
  });

  it('une transaction sortie de la fenêtre glissante ne compte plus', () => {
    expect(indice([transaction(1, 200, 500), transaction(2, 380, 210)])).toBe(euros(210));
  });

  it('il est propre au produit et à la région', () => {
    const autres = [
      transaction(1, 380, 500, { produit: 'chene_Q1_50' }),
      transaction(2, 380, 90, { region: 'landes' }),
    ];
    expect(indice([...autres, transaction(3, 385, 210)])).toBe(euros(210));
  });

  it('une transaction future n\'est pas lue', () => {
    expect(indice([transaction(1, 380, 210), transaction(2, 420, 900)], 400)).toBe(euros(210));
  });
});

// ---------------------------------------------------------------- contrats d'approvisionnement

/** Indice de test : 100 € en Q1 et 70 € en Q2 l'année 0, puis +10 € par semestre. */
const INDICE_EN_HAUSSE = (jour: number) => {
  const semestres = Math.floor(jour / 182);
  return { Q1: euros(100 + 10 * semestres), Q2: euros(70 + 10 * semestres) };
};

describe('contrat d\'approvisionnement à prix révisé [I-0043 P4]', () => {
  const contrat = () => Marche.signerContrat(10, INDICE_EN_HAUSSE, 182);

  it('à la signature, le prix de chaque qualité est l\'indice du jour', () => {
    expect(contrat().prixParQualite).toEqual({ Q1: euros(100), Q2: euros(70) });
  });

  it('entre deux révisions, le prix ne bouge pas, même si l\'indice bouge', () => {
    expect(Marche.prixDuContrat(contrat(), 191, INDICE_EN_HAUSSE)).toEqual({ Q1: euros(100), Q2: euros(70) });
  });

  it('à chaque révision, le prix reprend l\'indice du jour de révision', () => {
    // Révisions aux jours 192, 374, … ; l'indice du jour 192 est celui du 2e semestre.
    expect(Marche.prixDuContrat(contrat(), 192, INDICE_EN_HAUSSE)).toEqual({ Q1: euros(110), Q2: euros(80) });
    expect(Marche.prixDuContrat(contrat(), 380, INDICE_EN_HAUSSE)).toEqual({ Q1: euros(120), Q2: euros(90) });
  });

  it('le marché se répercute donc avec retard sur le contrat (S-0152)', () => {
    // Jour 370 : l'indice est déjà passé à 120 €, le contrat reste à 110 € jusqu'à la révision du jour 374.
    const jour = 370;
    expect(Marche.prixDuContrat(contrat(), jour, INDICE_EN_HAUSSE).Q1).toBeLessThan(INDICE_EN_HAUSSE(jour).Q1);
  });
});

// ---------------------------------------------------------------- réservation

describe('une proposition d\'achat réserve la trésorerie [PROPOSITION ARCHITECTURE §6]', () => {
  const propositions = [
    { id: 1, montantCentimes: euros(4_000) },
    { id: 2, montantCentimes: euros(5_000) },
    { id: 3, montantCentimes: euros(3_000) },
  ];

  it('toutes les propositions sont retenues quand la trésorerie les couvre', () => {
    const r = Marche.deposerPropositions(euros(12_000), propositions);
    expect([...r.retenues].sort()).toEqual([1, 2, 3]);
    expect(r.reserve).toBe(euros(12_000));
  });

  it('jamais plus de réservé que la trésorerie disponible', () => {
    const r = Marche.deposerPropositions(euros(8_000), propositions);
    expect(r.reserve).toBeLessThanOrEqual(euros(8_000));
    const totalRetenu = propositions.filter((p) => r.retenues.includes(p.id)).reduce((s, p) => s + p.montantCentimes, 0);
    expect(r.reserve).toBe(totalRetenu);
  });
});
