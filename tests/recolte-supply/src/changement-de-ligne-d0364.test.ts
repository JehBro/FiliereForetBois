import { describe, it, expect } from 'vitest';
import { Transformation } from './branchement';

const euros = (e: number) => e * 100;

describe('Prix d’un changement de ligne [D-0364 P1, P2]', () => {
  const differences = { batiment: euros(200_000), parc: euros(50_000), terrain: euros(30_000) };

  it('même taille : le prix de la ligne seul, comme pour un bot', () => {
    expect(Transformation.prixDuChangementDeLigne(euros(1_000_000), true, differences)).toBe(euros(1_000_000));
  });

  it('autre taille : la ligne plus la différence de prix neuf du bâtiment, du parc et du terrain', () => {
    expect(Transformation.prixDuChangementDeLigne(euros(1_000_000), false, differences)).toBe(euros(1_280_000));
  });

  it('vers une ligne plus petite : la différence compte pour zéro (précision)', () => {
    const plusPetite = { batiment: -euros(200_000), parc: -euros(50_000), terrain: -euros(30_000) };
    expect(Transformation.prixDuChangementDeLigne(euros(600_000), false, plusPetite)).toBe(euros(600_000));
  });
});

describe('Arrêt pour le montage de la nouvelle ligne [D-0364 P3, P4]', () => {
  it('même taille : la nouvelle ligne tourne le jour même', () => {
    expect(Transformation.etatPendantLeChangementDeLigne(true, 100, 0, 6, 100)).toBe('nouvelle_ligne');
  });

  it('autre taille : ancienne ligne pendant le délai ICPE, arrêt de 6 semaines, puis nouvelle ligne', () => {
    expect(Transformation.etatPendantLeChangementDeLigne(false, 100, 150, 6, 200)).toBe('ancienne_ligne');
    expect(Transformation.etatPendantLeChangementDeLigne(false, 100, 150, 6, 260)).toBe('arret');
    expect(Transformation.etatPendantLeChangementDeLigne(false, 100, 150, 6, 300)).toBe('nouvelle_ligne');
  });

  it('ligne plus petite ou pas plus puissante : pas de dossier ICPE [D-0368 P5]', () => {
    expect(Transformation.dossierICPEPourLeChangement(500, 400)).toBe(false);
    expect(Transformation.dossierICPEPourLeChangement(500, 500)).toBe(false);
    expect(Transformation.dossierICPEPourLeChangement(500, 700)).toBe(true);
  });

  it('le dossier porte sur la ligne et les séchoirs réunis [D-0368 P5]', () => {
    expect(Transformation.puissancePourLeDossier(500, [80, 80])).toBe(660);
  });

  it('la grande ligne du joueur ne scie que des résineux [D-0368 P2]', () => {
    expect(Transformation.grandeLigneScie(true)).toBe(true);
    expect(Transformation.grandeLigneScie(false)).toBe(false);
  });

  it('pendant l’arrêt : pas de sciage, mais les salaires sont payés et le stock est livré', () => {
    expect(Transformation.activitesPendantLArret()).toEqual({ scie: false, paieSesSalaires: true, livreSonStock: true });
  });

  it('les salariés en plus n’arrivent qu’à la mise en service', () => {
    expect(Transformation.salariesPayes(10, 14, 'ancienne_ligne')).toBe(10);
    expect(Transformation.salariesPayes(10, 14, 'arret')).toBe(10);
    expect(Transformation.salariesPayes(10, 14, 'nouvelle_ligne')).toBe(14);
  });
});
