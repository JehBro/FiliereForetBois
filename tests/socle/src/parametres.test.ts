/**
 * Paramètres : fichier sourcé et versionné, surcharges en monde d'essai seulement.
 * D-0139, R00-05, R11 (D-0134) ; métrique M00-1. Banc B1.
 */
import { describe, expect, it } from 'vitest';
import { Parametres } from './branchement';
import type { FichierParametres } from './contrat';
import { FICHIER_DE_TEST, verifierRefus } from './fixtures';

function fichierAvec(modification: (fichier: FichierParametres) => void): FichierParametres {
  const copie = JSON.parse(JSON.stringify(FICHIER_DE_TEST)) as FichierParametres;
  modification(copie);
  return copie;
}

describe('fichier de paramètres : chaque valeur a sa source [D-0139, M00-1]', () => {
  it('le fichier de test est valide', () => {
    expect(Parametres.validerFichier(FICHIER_DE_TEST)).toEqual([]);
  });

  it('accepte une source citée (S-xxxx) ou la mention « sans source »', () => {
    const fichier = fichierAvec((f) => {
      f.entrees[0].source = 'S-0151';
      f.entrees[1].source = 'sans source';
    });
    expect(Parametres.validerFichier(fichier)).toEqual([]);
  });

  it('refuse une entrée sans source, et nomme le paramètre fautif', () => {
    const fichier = fichierAvec((f) => {
      f.entrees[0].source = '';
    });
    const erreurs = Parametres.validerFichier(fichier);
    expect(erreurs).toHaveLength(1);
    expect(erreurs[0]).toContain('annees_de_jeu_par_jour_reel');
  });

  for (const champ of ['nom', 'unite', 'version'] as const) {
    it(`refuse une entrée sans ${champ}`, () => {
      const fichier = fichierAvec((f) => {
        (f.entrees[2] as unknown as Record<string, unknown>)[champ] = '';
      });
      expect(Parametres.validerFichier(fichier).length).toBeGreaterThan(0);
    });
  }

  // Point ouvert O10 (doubles noms de paramètres) : un nom ne doit exister qu'une fois.
  it('refuse deux entrées de même nom [CONTRAT PROPOSÉ]', () => {
    const fichier = fichierAvec((f) => {
      f.entrees.push({ ...f.entrees[0] });
    });
    expect(Parametres.validerFichier(fichier).length).toBeGreaterThan(0);
  });
});

describe('surcharges : seulement dans un monde d\'essai [D-0139, R01-04]', () => {
  const surcharges = [{ nom: 'vitesse_max', valeur: 50 }];

  it('une partie publique ignore toute surcharge', () => {
    const effectifs = Parametres.parametresEffectifs(FICHIER_DE_TEST, 'publique', surcharges);
    expect(effectifs.valeurs.vitesse_max).toBe(10);
  });

  it('une partie d\'essai applique la surcharge', () => {
    const effectifs = Parametres.parametresEffectifs(FICHIER_DE_TEST, 'essai', surcharges);
    expect(effectifs.valeurs.vitesse_max).toBe(50);
  });

  it('les valeurs non surchargées restent celles du fichier', () => {
    const effectifs = Parametres.parametresEffectifs(FICHIER_DE_TEST, 'essai', surcharges);
    expect(effectifs.valeurs.delai_absence).toBe(30);
  });

  // R11 (D-0134) : une partie enregistre la version des paramètres qu'elle utilise.
  it('les paramètres effectifs portent la version du fichier', () => {
    expect(Parametres.parametresEffectifs(FICHIER_DE_TEST, 'publique', []).version).toBe('test-1');
  });

  it('une surcharge d\'un paramètre inconnu est refusée, même en essai [CONTRAT PROPOSÉ]', () => {
    verifierRefus(() => Parametres.parametresEffectifs(FICHIER_DE_TEST, 'essai', [{ nom: 'parametre_qui_n_existe_pas', valeur: 1 }]));
  });
});

describe('valeurs propres à un scénario [D-0183, ARCHITECTURE §8.4]', () => {
  it('un scénario daté fixe son année de départ, même dans une partie publique', () => {
    const effectifs = Parametres.parametresEffectifs(FICHIER_DE_TEST, 'publique', [], [{ nom: 'annee_affichee_depart', valeur: 1999 }]);
    expect(effectifs.valeurs.annee_affichee_depart).toBe(1999);
  });

  it('sans valeur de scénario, la valeur du fichier s\'applique', () => {
    expect(Parametres.parametresEffectifs(FICHIER_DE_TEST, 'publique', [], []).valeurs.annee_affichee_depart).toBe(1);
  });

  it('un scénario ne peut pas changer un paramètre de portée globale [CONTRAT PROPOSÉ]', () => {
    verifierRefus(() => Parametres.parametresEffectifs(FICHIER_DE_TEST, 'publique', [], [{ nom: 'vitesse_max', valeur: 99 }]));
  });
});
