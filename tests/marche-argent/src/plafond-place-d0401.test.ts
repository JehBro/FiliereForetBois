/** Plafond en place au dépouillement et automatique des coupes (D-0401, R-113). */
import { describe, expect, it } from 'vitest';
import { Forets, Marche } from './branchement';
import type { LotEnSeance, OffreSousPli } from './contrat';
import { euros, tirageDeTest } from './fixtures';

describe('Plafond en place du parc au dépouillement [D-0401 P1, D-0207 M5]', () => {
  // L'acheteur 1 offre le plus sur les deux lots de 400 m³, mais son parc n'a que 600 m³ de libre.
  const lots: LotEnSeance[] = [
    { id: 1, vendeur: 100, prixRetraitCentimes: euros(1_000), volumeM3: 400 },
    { id: 2, vendeur: 100, prixRetraitCentimes: euros(1_000), volumeM3: 400 },
  ];
  const offres: OffreSousPli[] = [
    { acheteur: 1, lot: 1, montantCentimes: euros(8_000) },
    { acheteur: 1, lot: 2, montantCentimes: euros(7_000) },
    { acheteur: 2, lot: 1, montantCentimes: euros(6_000) },
    { acheteur: 2, lot: 2, montantCentimes: euros(6_000) },
  ];
  const plafond = [{ acheteur: 1, montantCentimes: euros(1_000_000), placeLibreM3: 600 }];

  it('dans l\'ordre du catalogue, il garde le lot 1 et perd le lot 2, qui va à l\'offre suivante', () => {
    const r = Marche.depouiller(lots, offres, plafond, tirageDeTest(1));
    expect(r.attributions.find((a) => a.lot === 1)!.acheteur).toBe(1);
    expect(r.attributions.find((a) => a.lot === 2)!.acheteur).toBe(2);
  });

  it('catalogue inversé : il garde le lot 2 et perd le lot 1', () => {
    const r = Marche.depouiller([lots[1], lots[0]], offres, plafond, tirageDeTest(1));
    expect(r.attributions.find((a) => a.lot === 2)!.acheteur).toBe(1);
    expect(r.attributions.find((a) => a.lot === 1)!.acheteur).toBe(2);
  });

  it('assez de place pour les deux : il remporte les deux', () => {
    const large = [{ acheteur: 1, montantCentimes: euros(1_000_000), placeLibreM3: 800 }];
    expect(Marche.depouiller(lots, offres, large, tirageDeTest(1)).attributions.map((a) => a.acheteur)).toEqual([1, 1]);
  });
});

describe('Automatique des coupes [D-0401 P3]', () => {
  const coupe = (id: string, autre: Partial<Parameters<typeof Forets.coupesInscritesParLAutomatique>[0]['coupes'][number]> = {}) => ({
    id,
    anneePrevue: 2027,
    duPlanAgree: true,
    retireeParLeJoueur: false,
    foretAvecExpertise: true,
    foretConfieeAUnGestionnaire: false,
    ...autre,
  });
  const inscrire = (jour: 'activation' | 'premier_du_mois' | 'autre', coupes: ReturnType<typeof coupe>[]) =>
    Forets.coupesInscritesParLAutomatique({ actif: true, jour, annee: 2027, coupes });

  it('il lit le plan à l\'activation et le premier du mois, pas les autres jours', () => {
    expect(inscrire('activation', [coupe('a')]).inscrites).toEqual(['a']);
    expect(inscrire('premier_du_mois', [coupe('a')]).inscrites).toEqual(['a']);
    expect(inscrire('autre', [coupe('a')]).inscrites).toEqual([]);
  });

  it('seulement les coupes de l\'année prévue : pas de rattrapage des années passées', () => {
    expect(inscrire('premier_du_mois', [coupe('a'), coupe('b', { anneePrevue: 2026 })]).inscrites).toEqual(['a']);
  });

  it('une coupe retirée par le joueur n\'est pas réinscrite', () => {
    expect(inscrire('premier_du_mois', [coupe('a', { retireeParLeJoueur: true })]).inscrites).toEqual([]);
  });

  it('une forêt sans expertise attend que le joueur fixe son prix', () => {
    const r = inscrire('premier_du_mois', [coupe('a', { foretAvecExpertise: false })]);
    expect(r.inscrites).toEqual([]);
    expect(r.enAttenteDUnPrix).toEqual(['a']);
  });

  it('rien pour une forêt confiée à un gestionnaire', () => {
    const r = inscrire('premier_du_mois', [coupe('a', { foretConfieeAUnGestionnaire: true })]);
    expect(r.inscrites).toEqual([]);
    expect(r.enAttenteDUnPrix).toEqual([]);
  });
});
