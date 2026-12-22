/**
 * Feedback localisé (D-0209, D-0210, I-0071) : un bouton « Feedback » dans chaque vue, ouvert par
 * l'administrateur à des joueurs ou des groupes et pour des vues précises ; localisation et instantané
 * enregistrés automatiquement ; base du serveur et export ; pseudonyme seulement ; effacement.
 */
import { describe, expect, it } from 'vitest';
import type { Depot, EtatRetours, ParametresRetours } from './contrat';
import { Instantanes, Partie, Retours } from './branchement';
import { commande, fauxNoyau, JOUR, nouvellePartie, T0, VERITE, verifierRefus } from './fixtures';

const P: ParametresRetours = {
  tailleMaxCaptureOctets: 300_000, // 300 Ko (D-0209 R2)
  retoursMaxParJour: 3, // valeur de test
  dureeConservationRetoursMs: 365 * JOUR, // 12 mois (D-0209 R9)
};

const depot = (autres: Partial<Depot> = {}): Depot => ({
  compte: 'c1',
  pseudonyme: 'Alice',
  groupes: [],
  localisation: {
    vue: 'parcelle',
    objetSelectionne: 'parcelle-42',
    dateDeJeu: 412,
    versionRegles: '1.3.0',
    zoom: 2,
    positionCarte: { x: 1_200, y: 830 },
  },
  categorie: 'realisme_metier',
  texte: 'Le volume affiché me paraît fort pour ce peuplement.',
  image: null,
  instantane: { reference: { jourCalcule: 412, jourPhoto: 390, positionJournal: 7 }, extrait: { vue: 'parcelle', volume: 310 } },
  ...autres,
});

/** Alice (c1) peut faire un feedback dans la vue « parcelle ». */
const ouvert = (): EtatRetours => Retours.autoriser(Retours.etatVide(), 'administrateur', { compte: 'c1' }, ['parcelle']);

describe('qui peut faire un feedback, et où [D-0209 R5 remplacée]', () => {
  it('par défaut, personne n\'y a accès', () => {
    expect(Retours.peutFaireUnFeedback(Retours.etatVide(), 'c1', [], 'parcelle')).toBe(false);
  });

  it('l\'administrateur ouvre le bouton à un joueur, pour les vues qu\'il choisit', () => {
    const e = ouvert();
    expect(Retours.peutFaireUnFeedback(e, 'c1', [], 'parcelle')).toBe(true);
    expect(Retours.peutFaireUnFeedback(e, 'c1', [], 'marche')).toBe(false);
    expect(Retours.peutFaireUnFeedback(e, 'c2', [], 'parcelle')).toBe(false);
  });

  it('il peut l\'ouvrir à un groupe de joueurs', () => {
    const e = Retours.autoriser(Retours.etatVide(), 'administrateur', { groupe: 'testeurs-janvier' }, ['marche', 'scierie']);
    expect(Retours.peutFaireUnFeedback(e, 'c7', ['testeurs-janvier'], 'scierie')).toBe(true);
    expect(Retours.peutFaireUnFeedback(e, 'c7', [], 'scierie')).toBe(false);
  });

  it('seul un administrateur règle l\'accès', () => {
    verifierRefus(() => Retours.autoriser(Retours.etatVide(), 'joueur', { compte: 'c1' }, ['parcelle']));
  });

  it('un feedback hors accès est refusé', () => {
    verifierRefus(() => Retours.deposer(Retours.etatVide(), depot(), T0, P));
    const ailleurs = depot({ localisation: { ...depot().localisation, vue: 'marche' } });
    verifierRefus(() => Retours.deposer(ouvert(), ailleurs, T0, P));
  });
});

describe('déposer un feedback [D-0209 R1, R2, R5]', () => {
  it('le feedback garde la localisation, la catégorie, le texte et l\'extrait', () => {
    const { etat, id } = Retours.deposer(ouvert(), depot(), T0, P);
    const [r] = Retours.exporter(etat, 'administrateur');
    expect(r).toEqual({
      id,
      pseudonyme: 'Alice',
      categorie: 'realisme_metier',
      texte: depot().texte,
      localisation: depot().localisation,
      extrait: { vue: 'parcelle', volume: 310 },
      avecImage: false,
    });
  });

  it('une capture de la fenêtre ou une image téléversée peut être jointe', () => {
    const capture = { source: 'capture_fenetre' as const, octets: 150_000, donnees: 'image-a' };
    const televersee = { source: 'televersement' as const, octets: 280_000, donnees: 'image-b' };
    let e = Retours.deposer(ouvert(), depot({ image: capture }), T0, P).etat;
    e = Retours.deposer(e, depot({ image: televersee }), T0 + 1, P).etat;
    expect(Retours.exporter(e, 'administrateur').map((r) => r.avecImage)).toEqual([true, true]);
  });

  it('une image au-delà de `taille_max_capture` est refusée', () => {
    const lourde = { source: 'televersement' as const, octets: 300_001, donnees: 'image-c' };
    verifierRefus(() => Retours.deposer(ouvert(), depot({ image: lourde }), T0, P));
  });

  it('au-delà de `retours_max_par_jour`, le feedback est refusé ; le lendemain, il repasse', () => {
    let e = ouvert();
    for (let i = 0; i < 3; i++) e = Retours.deposer(e, depot(), T0 + i, P).etat;
    verifierRefus(() => Retours.deposer(e, depot(), T0 + 10, P));
    expect(() => Retours.deposer(e, depot(), T0 + 2 * JOUR, P)).not.toThrow();
  });
});

describe('export et données personnelles [D-0209 R3, R8, R9]', () => {
  it('seul un administrateur exporte', () => {
    const { etat } = Retours.deposer(ouvert(), depot(), T0, P);
    verifierRefus(() => Retours.exporter(etat, 'joueur'));
  });

  it('le feedback est lié au pseudonyme ; l\'export ne porte aucune adresse e-mail', () => {
    const { etat } = Retours.deposer(ouvert(), depot(), T0, P);
    const texte = JSON.stringify(Retours.exporter(etat, 'administrateur'));
    expect(texte).toContain('Alice');
    expect(texte).not.toMatch(/@/);
  });

  it('la suppression du compte supprime ses feedbacks et leurs images', () => {
    const image = { source: 'capture_fenetre' as const, octets: 100_000, donnees: 'image-de-alice' };
    let e = Retours.autoriser(ouvert(), 'administrateur', { compte: 'c2' }, ['parcelle']);
    e = Retours.deposer(e, depot({ image }), T0, P).etat;
    e = Retours.deposer(e, depot({ compte: 'c2', pseudonyme: 'Bob' }), T0, P).etat;
    const apres = Retours.supprimerCeuxDuCompte(e, 'c1');
    expect(Retours.exporter(apres, 'administrateur').map((r) => r.pseudonyme)).toEqual(['Bob']);
    expect(JSON.stringify(apres)).not.toContain('image-de-alice');
  });

  it('un feedback traité est effacé au bout de `duree_conservation_retours`', () => {
    const { etat, id } = Retours.deposer(ouvert(), depot(), T0, P);
    const traite = Retours.marquerTraite(etat, id, T0 + JOUR);
    expect(Retours.exporter(Retours.purger(traite, T0 + 100 * JOUR, P), 'administrateur')).toHaveLength(1);
    expect(Retours.exporter(Retours.purger(traite, T0 + 400 * JOUR, P), 'administrateur')).toHaveLength(0);
  });
});

describe('instantané de l\'état du jeu [D-0209 R1, D-0210]', () => {
  const PHOTO = 30;

  function partieAuJour50() {
    const noyau = fauxNoyau();
    let p = Partie.recevoirCommande(nouvellePartie(), commande(1, 12));
    p = Partie.recevoirCommande(p, commande(2, 47, 333));
    p = Partie.rattraper(p, 50, 1_000, noyau, PHOTO);
    return { noyau, p };
  }

  it('l\'extrait lisible est la vue du joueur : rien de ce qu\'il n\'a pas le droit de voir [S2]', () => {
    const { noyau, p } = partieAuJour50();
    const i = Instantanes.prendre(p, 'joueur-1', noyau);
    expect(i.extrait).toEqual(noyau.vue('joueur-1', p.etat));
    expect(JSON.stringify(i)).not.toContain(VERITE);
  });

  it('la référence désigne le jour, la photo qui précède et la position dans le journal [S1]', () => {
    const { noyau, p } = partieAuJour50();
    const { reference } = Instantanes.prendre(p, 'joueur-1', noyau);
    expect(reference).toEqual({ jourCalcule: 50, jourPhoto: 30, positionJournal: 2 });
  });

  it('l\'état complet de ce moment se recalcule à l\'identique, même après que la partie a avancé [S1, S3]', () => {
    const { noyau, p } = partieAuJour50();
    const auMoment = noyau.empreinte(p.etat);
    const { reference } = Instantanes.prendre(p, 'joueur-1', noyau);
    let suite = Partie.recevoirCommande(p, commande(3, 60, 5));
    suite = Partie.rattraper(suite, 120, 1_000, noyau, PHOTO);
    expect(noyau.empreinte(Instantanes.recalculer(suite, reference, noyau))).toBe(auMoment);
  });

  it('tant que le feedback n\'est pas traité, sa photo n\'est pas purgée [S1]', () => {
    const { noyau, p } = partieAuJour50();
    const auMoment = noyau.empreinte(p.etat);
    const { reference } = Instantanes.prendre(p, 'joueur-1', noyau);
    const suite = Partie.rattraper(p, 200, 1_000, noyau, PHOTO);
    const purgee = Instantanes.purgerPhotos(suite, 2, [reference]);
    expect(purgee.photos.map((ph) => ph.jour)).toContain(30);
    expect(purgee.photos.map((ph) => ph.jour)).not.toContain(60);
    expect(noyau.empreinte(Instantanes.recalculer(purgee, reference, noyau))).toBe(auMoment);
  });

  it('les références des feedbacks non traités sont connues, celles des feedbacks traités non', () => {
    let e = Retours.deposer(ouvert(), depot(), T0, P).etat;
    const second = Retours.deposer(e, depot({ instantane: { reference: { jourCalcule: 500, jourPhoto: 480, positionJournal: 9 }, extrait: {} } }), T0 + 1, P);
    e = Retours.marquerTraite(second.etat, second.id, T0 + JOUR);
    expect(Retours.referencesNonTraitees(e)).toEqual([{ jourCalcule: 412, jourPhoto: 390, positionJournal: 7 }]);
  });
});
