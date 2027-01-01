/** Forêt confiée et livraison à sa scierie (D-0366, R-78 et R-79). */
import { describe, expect, it } from 'vitest';
import { Forets } from './branchement';

const euros = (e: number) => e * 100;

describe('Forêt confiée à un gestionnaire [D-0366 P1, P2]', () => {
  it('après cinq ans, chaque année de renouvellement ajoute un cinquième du volume : 320 m³/an → 1 600, puis 1 920 la 6e année', () => {
    expect(Forets.volumeCumuleDuContratDeGestion(320, 5, 3)).toBe(1_600);
    expect(Forets.volumeCumuleDuContratDeGestion(320, 5, 6)).toBe(1_920);
  });

  it('volume encore permis = cumul − déjà coupé depuis le début du contrat (précision)', () => {
    expect(Forets.volumeEncorePermis(1_920, 1_500)).toBe(420);
  });

  it('le contrat couvre aussi les forêts achetées ensuite', () => {
    expect(Forets.foretCouverteParLeContrat(true)).toBe(true);
    expect(Forets.foretCouverteParLeContrat(false)).toBe(true);
  });

  it('le gestionnaire vend une coupe entière ou rien', () => {
    expect(Forets.venteAdmiseParLeGestionnaire(1)).toBe(true);
    expect(Forets.venteAdmiseParLeGestionnaire(0.6)).toBe(false);
  });

  it('une coupe encore en vente à la reprise de gestion ne rapporte plus rien au gestionnaire', () => {
    expect(Forets.partDuGestionnaire(euros(10_000), 0.08, true, false)).toBe(euros(800));
    expect(Forets.partDuGestionnaire(euros(10_000), 0.08, true, true)).toBe(0);
  });

  it('le propriétaire bot de même taille est le propriétaire privé à la surface la plus proche', () => {
    expect(Forets.proprietaireBotDeMemeTaille(12, [{ surfaceHa: 4 }, { surfaceHa: 15 }, { surfaceHa: 30 }])).toBe(1);
  });

  it('mandat exclusif : pas de vente par le joueur d’une forêt confiée', () => {
    expect(Forets.joueurPeutVendreLuiMeme(true)).toBe(false);
    expect(Forets.joueurPeutVendreLuiMeme(false)).toBe(true);
  });
});

describe('Livraison d’une coupe à sa propre scierie [D-0366 P3, P4]', () => {
  it('le mandat exclusif interdit la livraison à sa scierie, aussi pendant le préavis [D-0368 P6]', () => {
    expect(Forets.joueurPeutLivrerSaScierie(true, false)).toBe(false);
    expect(Forets.joueurPeutLivrerSaScierie(true, true)).toBe(false);
    expect(Forets.joueurPeutLivrerSaScierie(false, false)).toBe(true);
  });

  it('admise avec autorisation, si la scierie sait scier toutes les essences du bois d’œuvre', () => {
    expect(Forets.livraisonASaScierieAdmise(['chene', 'hetre'], ['chene', 'hetre', 'frene'], true)).toBe(true);
    expect(Forets.livraisonASaScierieAdmise(['chene', 'hetre'], ['chene'], true)).toBe(false);
  });

  it('pas de livraison sans autorisation', () => {
    expect(Forets.livraisonASaScierieAdmise(['chene'], ['chene'], false)).toBe(false);
  });

  it('le bois d’industrie et d’énergie se vend à part, au bord de la route', () => {
    expect(Forets.partageDeLaCoupeLivree({ boisDOeuvreM3: 300, industrieEtEnergieM3: 120 })).toEqual({ versLaScierieM3: 300, auBordDeLaRouteM3: 120 });
  });
});

describe('Série d’unités [D-0384 P2]', () => {
  it('un même ordre donné à toutes les forêts de la série', () => {
    expect(Forets.ordreALaSerie([3, 7, 9], 'assurance')).toEqual([
      { foret: 3, ordre: 'assurance' },
      { foret: 7, ordre: 'assurance' },
      { foret: 9, ordre: 'assurance' },
    ]);
  });
});

describe('Séries, lectures confirmées [D-0386]', () => {
  it('une forêt n’est que dans une série', () => {
    expect(Forets.peutEntrerDansLaSerie(false)).toBe(true);
    expect(Forets.peutEntrerDansLaSerie(true)).toBe(false);
  });

  it('une coupe de série se vend forêt par forêt, au prix de l’expertise', () => {
    expect(Forets.lotsDUneCoupeDeSerie([{ foret: 3, prixDExpertise: 500_000 }, { foret: 7, prixDExpertise: 320_000 }])).toEqual([
      { foret: 3, prixDemande: 500_000 },
      { foret: 7, prixDemande: 320_000 },
    ]);
  });

  it('un ordre de série se paie en une fois ; rien n’est fait s’il manque de l’argent', () => {
    expect(Forets.executerLOrdreDeSerie([10_000, 20_000], 50_000)).toEqual({ fait: true, paye: 30_000 });
    expect(Forets.executerLOrdreDeSerie([10_000, 20_000], 25_000)).toEqual({ fait: false, paye: 0 });
  });
});
