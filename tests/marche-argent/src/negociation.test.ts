/**
 * Gré à gré, indice des prix, contrats d'approvisionnement, réservation.
 * D-0142 et D-0144 (I-0043 P3, P4) : gré à gré en échanges bornés ; contrat au prix de l'indice à la
 * signature, révisé sur l'indice tous les `periode_revision_contrat`.
 * D-0182 : aucun prix fixé ; le seul prix affiché est un indice tiré des transactions récentes.
 * D-0207 M1 à M4, M7 : par région et produit fin ; moyenne pondérée par le volume sur la fenêtre, bords
 * compris ; hors ventes à soi-même et transactions aberrantes ; gré à gré compté ; sans transaction,
 * dernière valeur (au départ, prix de référence réel, D-0022, D-0127).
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

const PRECEDENT = euros(180);
const FENETRE = 90;
const ECART_ABERRANT = 0.5; // ±50 % de l'indice précédent : de 90 à 270 €
const indice = (transactions: Transaction[], jour = 400, precedent = PRECEDENT) =>
  Marche.indice(transactions, 'chene_Q2_50', 'loire', jour, FENETRE, precedent, ECART_ABERRANT);

describe('indice des prix [D-0182, D-0142, D-0207]', () => {
  it('sans transaction dans la fenêtre, l\'indice garde sa dernière valeur [D-0207 M4]', () => {
    expect(indice([])).toBe(PRECEDENT);
    expect(indice([], 400, euros(205))).toBe(euros(205));
  });

  it('c\'est la moyenne des transactions pondérée par le volume [D-0207 M2]', () => {
    // (200 € × 100 m³ + 240 € × 300 m³) / 400 m³ = 230 €
    const i = indice([transaction(1, 380, 200, { volumeM3: 100 }), transaction(2, 390, 240, { volumeM3: 300 })]);
    expect(i).toBe(euros(230));
  });

  it('un achat du dehors compte dans l’indice comme toute vente du bassin [D-0371]', () => {
    const i = indice([transaction(1, 380, 200, { volumeM3: 100 }), transaction(2, 390, 240, { volumeM3: 300, acheteurDuDehors: true })]);
    expect(i).toBe(euros(230));
  });

  it('une vente à soi-même ne compte pas [D-0207 M3]', () => {
    expect(indice([transaction(1, 380, 210), transaction(2, 385, 260, { vendeur: 300, acheteur: 300 })])).toBe(euros(210));
  });

  it('une vente aberrante, trop loin des autres ventes du mois, ne compte pas [D-0207 M3, D-0337 P3]', () => {
    expect(indice([transaction(1, 380, 210), transaction(2, 380, 220), transaction(3, 380, 500)])).toBe(euros(215));
  });

  it('deux ventes du mois trop éloignées s\'écartent l\'une l\'autre : l\'indice ne bouge pas [D-0337 précision]', () => {
    expect(indice([transaction(1, 380, 210), transaction(2, 380, 500)])).toBe(PRECEDENT);
  });

  it('seule dans son mois, une vente trop loin de l\'indice précédent ne compte pas [D-0337 P3]', () => {
    expect(indice([transaction(1, 380, 500)])).toBe(PRECEDENT);
  });

  it('des ventes qui s\'accordent entre elles font bouger l\'indice, même loin de l\'indice précédent [D-0337 P3]', () => {
    expect(indice([transaction(1, 380, 300), transaction(2, 380, 310), transaction(3, 380, 320)])).toBe(euros(310));
  });

  it('le gré à gré compte comme les séances [D-0207 M3]', () => {
    expect(indice([transaction(1, 380, 220, { canal: 'gre_a_gre' })])).toBe(euros(220));
  });

  it('une transaction pile au bord de la fenêtre est comptée [D-0207 M7]', () => {
    expect(indice([transaction(1, 400 - FENETRE, 220)])).toBe(euros(220));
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
    expect(indice([transaction(1, 200, 250), transaction(2, 380, 210)])).toBe(euros(210));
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
