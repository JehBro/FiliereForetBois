/** Banc B6 « réglages et simulations » (D-0294). */
import { describe, expect, it } from 'vitest';
import { BancB6 } from './branchement';

describe('Paramètres que le banc fait varier [D-0294 P1]', () => {
  const catalogue = [
    { nom: 'taux_mortalite_fond', fiabilite: 'sourcée et calée sur données' as const, verification: 'calée sur des données' as const, min: null, max: null },
    { nom: 'cout_degagement_ha', fiabilite: 'sans source' as const, verification: 'à régler au banc B6' as const, min: null, max: null },
    { nom: 'prix_max_acheteurs_industrie', fiabilite: 'provisoire' as const, verification: 'à régler au banc B6' as const, min: null, max: null },
    { nom: 'prix_achat_neuf', fiabilite: 'sourcée' as const, verification: "reprise d'une source, non recalée sur le jeu" as const, min: null, max: null },
    { nom: 'melange_billons', fiabilite: "à dire d'expert" as const, verification: 'à régler au banc B6' as const, min: null, max: null },
  ];

  it('seuls varient les paramètres que le catalogue marque « à régler au banc B6 » (D-0295)', () => {
    expect([...BancB6.parametresAVarier(catalogue)].sort()).toEqual(['cout_degagement_ha', 'melange_billons', 'prix_max_acheteurs_industrie']);
  });

  it('chacun est essayé à −50 % puis à +50 %', () => {
    const [bas, haut] = BancB6.valeursEssayees(600, null);
    expect(bas).toBeCloseTo(300, 9);
    expect(haut).toBeCloseTo(900, 9);
  });

  it('un paramètre qui a des bornes est essayé à ses bornes', () => {
    expect(BancB6.valeursEssayees(10, { min: 4, max: 25 })).toEqual([4, 25]);
  });

  it('les plus influents passent en tête, quel que soit le sens de l’effet', () => {
    const classes = BancB6.classerParEffet([
      { nom: 'a', effet: 0.02 },
      { nom: 'b', effet: -0.3 },
      { nom: 'c', effet: 0.1 },
    ]);
    expect(classes.map((p) => p.nom)).toEqual(['b', 'c', 'a']);
  });
});

describe('Relevés et détecteurs de dérive [D-0294 P2]', () => {
  it('douze familles de relevés, chaque mois', () => {
    expect(BancB6.famillesDeReleves()).toHaveLength(12);
    expect(BancB6.famillesDeReleves()).toContain('argent_sans_transaction');
  });

  it('argent créé ou perdu sans transaction', () => {
    expect(BancB6.argentSansTransaction(1_000_000, 1_250_000, 200_000)).toBe(50_000);
    expect(BancB6.argentSansTransaction(1_000_000, 1_150_000, 200_000)).toBe(-50_000);
    expect(BancB6.argentSansTransaction(1_000_000, 1_200_000, 200_000)).toBe(0);
  });

  it('une alerte garde la date, la graine et les valeurs pour rejouer la partie', () => {
    const alerte = BancB6.alerteArgent(365, 42, 1_000_000, 1_250_000, 200_000);
    expect(alerte).not.toBeNull();
    expect(alerte!.famille).toBe('argent_sans_transaction');
    expect(alerte!.jour).toBe(365);
    expect(alerte!.graine).toBe(42);
    expect(Object.keys(alerte!.valeurs).length).toBeGreaterThan(0);
  });

  it('pas d’alerte quand les comptes tombent juste', () => {
    expect(BancB6.alerteArgent(365, 42, 1_000_000, 1_200_000, 200_000)).toBeNull();
  });
});

describe('Joueurs scriptés du banc [D-0294 P3]', () => {
  it('les cinq profils de D-0213 et les cinq ajoutés', () => {
    const profils = BancB6.profilsDuBanc();
    for (const p of ['prudent', 'speculateur', 'integre', 'capitaliseur']) expect(profils).toContain(p);
    expect(profils.some((p) => p.startsWith('tricheur'))).toBe(true);
    for (const p of ['humain_imparfait', 'testeur_de_limites', 'miroir_des_bots', 'destructeur_de_foret', 'destructeur_de_supply']) expect(profils).toContain(p);
  });
});

describe('Rapport de lancement [D-0294 P4]', () => {
  it('par profil : médiane, écart interquartile, plus bas et plus haut résultat', () => {
    expect(BancB6.resumeDUnProfil([5, 1, 4, 2, 3])).toEqual({ mediane: 3, ecartInterquartile: 2, plusBas: 1, plusHaut: 5 });
  });

  it('une partie extrême ne fausse pas l’écart interquartile, mais se voit au plus haut', () => {
    const resume = BancB6.resumeDUnProfil([1, 2, 3, 4, 500]);
    expect(resume.mediane).toBe(3);
    expect(resume.ecartInterquartile).toBe(2);
    expect(resume.plusHaut).toBe(500);
  });
});
