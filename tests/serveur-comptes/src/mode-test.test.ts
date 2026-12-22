/**
 * Paramètres et mode test (D-0139) : un fichier sourcé et versionné ; des surcharges réservées aux
 * administrateurs, dans un monde d'essai seulement ; une partie publique ne lit jamais une surcharge.
 */
import { describe, expect, it } from 'vitest';
import type { EntreeParametre, MondeDeJeu } from './contrat';
import { ModeTest } from './branchement';
import { verifierRefus } from './fixtures';

const FICHIER: EntreeParametre[] = [
  { nom: 'ecart_vitesse_degradation', valeur: 0.25, unite: 'sans unité', source: 'D-0208, provisoire', version: '1' },
];
const PUBLIC: MondeDeJeu = { essai: false, surcharges: [] };

describe('paramètres et surcharges [D-0139]', () => {
  it('un monde public lit le fichier', () => {
    expect(ModeTest.valeur(FICHIER, PUBLIC, 'ecart_vitesse_degradation')).toBe(0.25);
  });

  it('dans un monde d\'essai, la surcharge d\'un administrateur prime', () => {
    const essai = ModeTest.surcharger(ModeTest.creerMondeDEssai('administrateur'), 'ecart_vitesse_degradation', 0.4, 'admin-1', 'administrateur');
    expect(ModeTest.valeur(FICHIER, essai, 'ecart_vitesse_degradation')).toBe(0.4);
  });

  it('la surcharge est enregistrée avec son auteur, pour rejouer l\'essai', () => {
    const essai = ModeTest.surcharger(ModeTest.creerMondeDEssai('administrateur'), 'ecart_vitesse_degradation', 0.4, 'admin-1', 'administrateur');
    expect(essai.surcharges).toContainEqual({ nom: 'ecart_vitesse_degradation', valeur: 0.4, auteur: 'admin-1' });
  });

  it('on ne surcharge pas un monde public', () => {
    verifierRefus(() => ModeTest.surcharger(PUBLIC, 'ecart_vitesse_degradation', 0.4, 'admin-1', 'administrateur'));
  });

  it('une partie publique ne lit jamais une surcharge, même présente par erreur', () => {
    const corrompu: MondeDeJeu = { essai: false, surcharges: [{ nom: 'ecart_vitesse_degradation', valeur: 9, auteur: 'x' }] };
    expect(ModeTest.valeur(FICHIER, corrompu, 'ecart_vitesse_degradation')).toBe(0.25);
  });

  it('le mode test est réservé aux administrateurs', () => {
    verifierRefus(() => ModeTest.creerMondeDEssai('joueur'));
    const essai = ModeTest.creerMondeDEssai('administrateur');
    verifierRefus(() => ModeTest.surcharger(essai, 'ecart_vitesse_degradation', 0.4, 'joueur-1', 'joueur'));
  });

  it('un monde d\'essai naît marqué « essai »', () => {
    expect(ModeTest.creerMondeDEssai('administrateur').essai).toBe(true);
  });
});
