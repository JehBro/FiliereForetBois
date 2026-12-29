import { describe, expect, it } from 'vitest';
import * as v from './premier-lancement';

const achat = { prix: 22_000_000, apport: 8_800_000, emprunt: 13_200_000, reste: 11_200_000 };
const proposition: v.PropositionDeDepart = { creditInitial: 20_000_000, camion: achat, petiteScierie: achat, regions: [], scenarios: [] };
// Les nombres s'écrivent avec des espaces insécables.
const simple = (texte: string) => texte.replace(/\s/g, ' ');

describe('V16 : étapes', () => {
  it('le pseudonyme vient d\'abord, la région en dernier', () => {
    const p = v.pseudonymeValide(v.debutDuParcours());
    expect(v.debutDuParcours().etape).toBe('pseudonyme');
    expect(v.choisirEntree(p, 'metier').etape).toBe('metier');
    expect(v.choisirMetier(v.choisirEntree(p, 'metier'), 'scieur')).toEqual({ etape: 'region', entree: 'metier', metier: 'scieur' });
    expect(v.choisirEntree(p, 'carte_libre').etape).toBe('region');
  });

  it('« Retour » passe par le métier seulement s\'il a été choisi', () => {
    const p = v.pseudonymeValide(v.debutDuParcours());
    expect(v.revenir(v.choisirMetier(v.choisirEntree(p, 'metier'), 'scieur')).etape).toBe('metier');
    expect(v.revenir(v.choisirEntree(p, 'carte_libre')).etape).toBe('entree');
    expect(v.revenir(p).etape).toBe('pseudonyme');
  });

  it('le tutoriel ne mène ni au métier ni à la région (D-0286)', () => {
    const p = v.pseudonymeValide(v.debutDuParcours());
    expect(v.choisirEntree(p, 'tutoriel')).toEqual({ etape: 'entree', entree: 'tutoriel', metier: null });
  });

  it('changer d\'entrée oublie le métier', () => {
    const p = v.choisirMetier(v.choisirEntree(v.debutDuParcours(), 'metier'), 'scieur');
    expect(v.choisirEntree(p, 'carte_libre').metier).toBeNull();
  });
});

describe('V16 : textes', () => {
  it('trois entrées, « Choisir un métier » en avant (D-0263)', () => {
    expect(v.cartesDEntree(proposition).map((c) => c.titre)).toEqual(['Choisir un métier', 'Apprendre pas à pas', 'Carte libre']);
    expect(v.cartesDEntree(proposition).filter((c) => c.miseEnAvant).map((c) => c.entree)).toEqual(['metier']);
  });

  it('un scénario a sa carte quand le serveur le propose, et commence sans autre choix (U-0088)', () => {
    const cartes = v.cartesDEntree({ scenarios: ['klaus'] });
    expect(cartes.at(-1)).toMatchObject({ entree: 'scenario', scenario: 'klaus', titre: 'Après Klaus' });
    expect(v.choisirEntree(v.pseudonymeValide(v.debutDuParcours()), 'scenario').etape).toBe('entree');
  });

  it('cinq métiers, chacun avec sa situation de départ et son premier objectif', () => {
    const cartes = v.cartesDeMetier(proposition);
    expect(cartes.map((c) => c.metier)).toEqual(['proprietaire', 'exploitant', 'transporteur', 'scieur', 'negociant']);
    for (const c of cartes) expect(simple(c.situation)).toContain('200 000 € en caisse');
    expect(cartes[2].premierObjectif).toBe('Acheter un camion grumier');
    expect(simple(cartes[2].situation)).toContain('coûte 220 000 € : si vous empruntez 132 000 €, il vous reste 112 000 €');
  });

  it('un refus inconnu donne quand même une phrase lisible', () => {
    expect(v.messageDeRefus('pseudonyme_pris')).toContain('déjà pris');
    expect(v.messageDeRefus('inconnu')).toContain('Réessayez');
  });
});
