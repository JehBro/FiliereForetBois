/**
 * Séances sous pli vues du bot (D-0184, I-0061 §5, précise P5 de D-0144) et choix des clients
 * (I-0061 §4, D-0181 : le vendeur choisit qui il sert, jamais de prorata).
 */
import { describe, expect, it } from 'vitest';
import type { Demande } from './contrat';
import { Clients, SeanceBot } from './branchement';
import { euros, tirageDeTest } from './fixtures';

describe('offre sous pli d\'un bot [D-0184, S-0239]', () => {
  it('offre = P0 + (L − P0)(n − 1)/n', () => {
    // 120 + 80 × 4/5 = 184 €
    expect(SeanceBot.offreSousPli(euros(200), euros(120), 5)).toBe(euros(184));
  });

  it('avec 4,18 concurrents attendus au départ (S-0174)', () => {
    // 100 + 100 × 3,18 / 4,18 = 176,0766… € → 17 608 centimes
    expect(SeanceBot.offreSousPli(euros(200), euros(100), 4.18)).toBe(17_608);
  });

  it('sous le plancher observé, il offre quand même L × (n − 1)/n [D-0343 P1]', () => {
    expect(SeanceBot.offreSousPli(euros(100), euros(120), 5)).toBe(euros(80));
  });

  it('en séance, une offre ne dépasse jamais la limite du bot [D-0184, précise P5]', () => {
    for (const n of [1, 2, 4.18, 10, 1_000]) {
      const o = SeanceBot.offreSousPli(euros(200), euros(120), n);
      expect(o).toBeLessThanOrEqual(euros(200));
    }
  });

  it('moins il attend de concurrents, moins il offre', () => {
    const peu = SeanceBot.offreSousPli(euros(200), euros(120), 2);
    const beaucoup = SeanceBot.offreSousPli(euros(200), euros(120), 8);
    expect(peu).toBeLessThan(beaucoup);
  });

  it('il choisit ses lots par marge espérée décroissante', () => {
    const lots = SeanceBot.choisirLots(
      [
        { lot: 1, limite: euros(1_000), offre: euros(950) },
        { lot: 2, limite: euros(1_000), offre: euros(700) },
        { lot: 3, limite: euros(1_000), offre: euros(800) },
      ],
      euros(1_600),
    );
    expect(lots[0]).toBe(2);
    expect(lots).not.toContain(1);
  });

  it('le total de ses offres ne dépasse jamais sa trésorerie disponible [I-0061 §11]', () => {
    const candidats = [1, 2, 3, 4, 5].map((lot) => ({ lot, limite: euros(1_000), offre: euros(500 + lot * 50) }));
    const choisis = SeanceBot.choisirLots(candidats, euros(1_500));
    const total = choisis.reduce((s, l) => s + candidats.find((c) => c.lot === l)!.offre, 0);
    expect(total).toBeLessThanOrEqual(euros(1_500));
    expect(choisis.length).toBeGreaterThan(0);
  });

  it('le vendeur fixe son prix de retrait caché égal à sa limite', () => {
    expect(SeanceBot.prixDeRetrait(euros(8_500))).toBe(euros(8_500));
  });
});

const demande = (acheteur: number, autres: Partial<Demande> = {}): Demande => ({
  acheteur,
  volumeM3: 100,
  prixUnitaire: euros(100),
  coutDuDelaiDePaiement: 0,
  risqueAcheteur: 0,
  bonusRelation: 0,
  sousContrat: false,
  ancienneteRelationJours: 0,
  ...autres,
});

describe('choisir à qui vendre [D-0184, D-0181]', () => {
  it('intérêt = prix − coût du délai − risque + bonus de relation', () => {
    const d = demande(1, { prixUnitaire: euros(100), coutDuDelaiDePaiement: euros(3), risqueAcheteur: euros(5), bonusRelation: euros(2) });
    expect(Clients.interet(d)).toBe(euros(94));
  });

  it('il sert d\'abord l\'acheteur le plus intéressant, pas le prix le plus haut', () => {
    const r = Clients.servir(100, [
      demande(1, { prixUnitaire: euros(105), risqueAcheteur: euros(10) }),
      demande(2, { prixUnitaire: euros(100) }),
    ], tirageDeTest(1));
    expect(r.servies.map((s) => s.acheteur)).toEqual([2]);
    expect(r.nonServies).toContain(1);
  });

  it('les contrats en cours passent avant tout le reste', () => {
    const r = Clients.servir(100, [
      demande(1, { prixUnitaire: euros(130) }),
      demande(2, { prixUnitaire: euros(90), sousContrat: true }),
    ], tirageDeTest(1));
    expect(r.servies.map((s) => s.acheteur)).toEqual([2]);
  });

  it('il sert dans l\'ordre du classement tant qu\'il a du stock', () => {
    const r = Clients.servir(200, [
      demande(1, { prixUnitaire: euros(90) }),
      demande(2, { prixUnitaire: euros(110) }),
      demande(3, { prixUnitaire: euros(100) }),
    ], tirageDeTest(1));
    expect(r.servies.map((s) => s.acheteur)).toEqual([2, 3]);
    expect(r.servies.every((s) => s.volumeM3 === 100)).toBe(true);
  });

  it('volume insuffisant : contre-proposition sur ce qui reste, jamais de partage automatique', () => {
    const r = Clients.servir(150, [demande(1, { prixUnitaire: euros(110) }), demande(2)], tirageDeTest(1));
    expect(r.servies).toEqual([{ acheteur: 1, volumeM3: 100 }]);
    expect(r.contrePropositions).toEqual([{ acheteur: 2, volumeM3: 50 }]);
  });

  it('jamais de prorata : aucune demande n\'est servie en partie sans contre-proposition', () => {
    const r = Clients.servir(150, [demande(1), demande(2), demande(3)], tirageDeTest(4));
    const servi = r.servies.reduce((s, x) => s + x.volumeM3, 0);
    expect(servi).toBe(100);
    expect(r.servies.every((s) => s.volumeM3 === 100)).toBe(true);
  });

  it('égalité parfaite : la relation la plus ancienne passe d\'abord', () => {
    const r = Clients.servir(100, [demande(1, { ancienneteRelationJours: 30 }), demande(2, { ancienneteRelationJours: 400 })], tirageDeTest(1));
    expect(r.servies.map((s) => s.acheteur)).toEqual([2]);
  });

  it('égalité complète : tirage déterministe, même graine, même choix [D-0136]', () => {
    const a = Clients.servir(100, [demande(1), demande(2), demande(3)], tirageDeTest(9));
    const b = Clients.servir(100, [demande(1), demande(2), demande(3)], tirageDeTest(9));
    expect(a).toEqual(b);
  });

  it('l\'acheteur classe les offres par coût rendu chez lui', () => {
    const ordre = Clients.classerOffres([
      { vendeur: 1, prixUnitaire: euros(90), transportM3: euros(25), risque: 0, bonusRelation: 0 },
      { vendeur: 2, prixUnitaire: euros(100), transportM3: euros(5), risque: 0, bonusRelation: 0 },
      { vendeur: 3, prixUnitaire: euros(100), transportM3: euros(5), risque: 0, bonusRelation: euros(3) },
    ]);
    expect(ordre).toEqual([3, 2, 1]);
  });
});
