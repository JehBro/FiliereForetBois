/** Acheteurs d'industrie et d'énergie, prix extérieur (D-0290 P1, P2, D-0336). Paramètres 2026-12-28.5. */
import { describe, expect, it } from 'vitest';
import { DebouchesExterieurs } from './branchement';

describe('Acheteurs d’industrie et d’énergie [D-0290 P1]', () => {
  it('capacité : un tiers de la part non sciable de la récolte de référence, plus 10 %', () => {
    expect(DebouchesExterieurs.capaciteAcheteurIndustrie(300_000, 0.1)).toBeCloseTo(110_000, 6);
  });

  it('énergie : × 1,3 d’octobre à mars, × 0,7 d’avril à septembre', () => {
    for (const m of [10, 11, 12, 1, 2, 3]) expect(DebouchesExterieurs.facteurSaisonEnergie(m)).toBe(1.3);
    for (const m of [4, 5, 6, 7, 8, 9]) expect(DebouchesExterieurs.facteurSaisonEnergie(m)).toBe(0.7);
  });
});

describe('Prix extérieur et négociant [D-0290 P2]', () => {
  it('chêne C et D exporté : prix intérieur de référence × 1,02 ; les autres essences : prix de référence [D-0345 P3]', () => {
    expect(DebouchesExterieurs.prixExterieur(10_000, 'epicea', 'B', 1.02)).toBe(10_000);
    expect(DebouchesExterieurs.prixExterieur(10_000, 'chene', 'C', 1.02)).toBe(10_200);
    expect(DebouchesExterieurs.prixExterieur(5_000, 'chene', 'D', 1.02)).toBe(5_100);
  });

  it('chêne A et B exporté (acheté à un privé ou au joueur) : prix de référence de sa qualité [D-0336 précision]', () => {
    expect(DebouchesExterieurs.prixExterieur(20_000, 'chene', 'A', 1.02)).toBe(20_000);
    expect(DebouchesExterieurs.prixExterieur(16_000, 'chene', 'B', 1.02)).toBe(16_000);
  });

  it('le négociant achète quand le prix local tombe sous le prix extérieur moins le transport', () => {
    expect(DebouchesExterieurs.negociantAchete(9_000, 12_500, 3_000)).toBe(true);
    expect(DebouchesExterieurs.negociantAchete(10_000, 12_500, 3_000)).toBe(false);
  });
});

describe('Négociant et forêts publiques [D-0336 P1, P3]', () => {
  it('le chêne A et B des forêts publiques est réservé aux scieries', () => {
    expect(DebouchesExterieurs.negociantPeutAcheter('chene', 'A', 'publique')).toBe(false);
    expect(DebouchesExterieurs.negociantPeutAcheter('chene', 'B', 'publique')).toBe(false);
  });

  it('le négociant achète le chêne C et D public, et toutes les qualités aux privés et au joueur', () => {
    expect(DebouchesExterieurs.negociantPeutAcheter('chene', 'C', 'publique')).toBe(true);
    expect(DebouchesExterieurs.negociantPeutAcheter('chene', 'A', 'prive')).toBe(true);
    expect(DebouchesExterieurs.negociantPeutAcheter('chene', 'B', 'joueur')).toBe(true);
  });

  it('les forêts publiques vendent 47 % de leurs lots bord de route, les privés vendent sur pied', () => {
    expect(DebouchesExterieurs.partVenteFaconnee('publique', { publique: 0.47 })).toBe(0.47);
    expect(DebouchesExterieurs.partVenteFaconnee('prive', { publique: 0.47 })).toBe(0);
  });
});

describe('Acheteur d’industrie sur les lots sur pied [D-0359 P1, D-0360 P3]', () => {
  const couts = { abattageM3: 1_000, debardageM3: 800 };

  it('lot surtout d’industrie : offre = prix du bois d’industrie bord de route − abattage − débardage, sans le transport', () => {
    expect(DebouchesExterieurs.offreIndustrielleSurPied(0.2, 0.5, 4_500, couts)).toBe(2_700);
  });

  it('moitié de bois d’œuvre pile : il offre encore', () => {
    expect(DebouchesExterieurs.offreIndustrielleSurPied(0.5, 0.5, 4_500, couts)).toBe(2_700);
  });

  it('plus de la moitié de bois d’œuvre : pas d’offre', () => {
    expect(DebouchesExterieurs.offreIndustrielleSurPied(0.6, 0.5, 4_500, couts)).toBeNull();
  });
});

describe('Vente du joueur hors du bassin [D-0382 P3]', () => {
  it('prix au port − transport + aide ouverte : 60 − 20 + 15 = 55 €', () => {
    expect(DebouchesExterieurs.recetteDeVenteHorsDuBassin(6_000, 2_000, true, 1_500)).toBe(5_500);
  });

  it('aide fermée : 60 − 20 = 40 €', () => {
    expect(DebouchesExterieurs.recetteDeVenteHorsDuBassin(6_000, 2_000, false, 1_500)).toBe(4_000);
  });
});

describe('Vente hors du bassin, lectures confirmées [D-0386]', () => {
  it('ouverte au joueur qui a une scierie', () => {
    expect(DebouchesExterieurs.venteHorsDuBassinOuverte(true)).toBe(true);
  });

  it('le bois part le jour même, sauf sur une piste humide', () => {
    expect(DebouchesExterieurs.partLeJourMeme(false)).toBe(true);
    expect(DebouchesExterieurs.partLeJourMeme(true)).toBe(false);
  });
});
