// Tests du développeur : journal et retour en jeu (V9, V10, D-0268, D-0269).

import { describe, expect, it } from 'vitest';
import { niveauDe, type Evenement } from './evenements';
import { choixPossibles, filtrer, phraseDuBilan, SANS_FILTRE, type Journal } from './journal';
import { ecart, ecartEnPourCent } from './montants';
import { ligneDUnEvenement, lienVersLeJournal, parcelleQuiPresse, resumeDuRetour, type Retour } from './retour';

const evenement = (annee: number, unite: number, nom: Evenement['nom'], montant?: number): Evenement => ({ jour: { annee, mois: 3, jourDuMois: 1 }, rang: 0, unite, nom, montant });
const EVENEMENTS = [
  evenement(2, 7, 'versement_recu', 100_000), evenement(2, 7, 'coupe_vendue', 400_000), evenement(2, 9, 'coupe_invendue'),
  evenement(1, 9, 'foret_achetee', 5_000_000), evenement(1, 9, 'offre_acceptee', 5_000_000), evenement(1, 7, 'expertise_rendue'),
];
const JOURNAL: Journal = { evenements: EVENEMENTS, bilans: [], absence: { depuis: { annee: 2, mois: 1, jourDuMois: 5 }, nombreDEvenements: 3 } };

describe('le journal', () => {
  it('se filtre par catégorie, par parcelle et par période', () => {
    const noms = (filtre: Partial<typeof SANS_FILTRE>) => filtrer(JOURNAL, { ...SANS_FILTRE, ...filtre }).map((e) => e.nom);
    expect(noms({})).toHaveLength(6);
    expect(noms({ categorie: 'argent' })).toEqual(['versement_recu']);
    expect(noms({ unite: 9, periode: 1 })).toEqual(['foret_achetee', 'offre_acceptee']);
    expect(noms({ periode: 'absence' })).toEqual(['versement_recu', 'coupe_vendue', 'coupe_invendue']);
    expect(choixPossibles(JOURNAL)).toEqual({ categories: ['argent', 'marche', 'foret'], unites: [7, 9], annees: [2, 1] });
  });

  it('une année ancienne tient en une phrase', () => {
    expect(phraseDuBilan({ annee: 3, entreesCentimes: 1_250_000, sortiesCentimes: 0, evenements: { coupe_vendue: 2, foret_achetee: 1, versement_recu: 8 } }).replace(/\s/g, ' '))
      .toBe('Année 3 : 1 forêt achetée, 2 coupes vendues, 12 500 € encaissés, 0 € dépensés.');
  });
});

it('une échéance impayée est urgente et ne désigne aucune parcelle', () => {
  const impayee = { ...evenement(2, 0, 'echeance_impayee', 90_000), unite: null };
  const evenements = [evenement(2, 9, 'coupe_invendue'), impayee, evenement(2, 7, 'foret_saisie')];
  expect(niveauDe('echeance_impayee')).toBe('urgent');
  expect(choixPossibles({ ...JOURNAL, evenements }).unites).toEqual([7, 9]);
  expect(ligneDUnEvenement(impayee).replace(/\s/g, ' ')).toContain('année 2 : échéance de prêt impayée, 900 €');
  // La carte va à la forêt saisie avant la coupe invendue (D-0253 P4).
  expect(parcelleQuiPresse({ evenements } as Retour)).toBe(7);
});

describe('le retour en jeu', () => {
  const RETOUR: Retour = {
    depuis: { annee: 1, mois: 1, jourDuMois: 1 }, moisRattrapes: 14, moisTotal: 14,
    avant: { tresorerieCentimes: 20_000_000, valeurNetteCentimes: 20_000_000 }, maintenant: { tresorerieCentimes: 15_000_000, valeurNetteCentimes: 20_000_000 }, evenements: EVENEMENTS,
  };

  it('le résumé tient en cinq lignes : l\'argent, puis ce qui attend une décision', () => {
    const lignes = resumeDuRetour(RETOUR).map((l) => l.texte.replace(/\s/g, ' '));
    expect(lignes).toHaveLength(5);
    expect(lignes[0]).toBe('Trésorerie : 150 000 € (−50 000 €, −25 %)');
    expect(lignes[1]).toBe('Valeur nette : 200 000 € (inchangée)');
    expect(lignes[2]).toBe('1er mars, année 2, parcelle 10 : coupe invendue, aucun acheteur ne l’a prise.');
    expect(parcelleQuiPresse(RETOUR)).toBe(9);
    expect(lienVersLeJournal(RETOUR)).toContain('6 événements');
  });

  it('une absence sans événement ne montre que l\'argent', () => {
    expect(resumeDuRetour({ ...RETOUR, evenements: [] })).toHaveLength(2);
    expect(parcelleQuiPresse({ ...RETOUR, evenements: [] })).toBeNull();
  });
});

it('un écart porte toujours son signe', () => {
  expect([ecart(150_000), ecart(-150_000), ecart(0)].map((t) => t.replace(/\s/g, ' '))).toEqual(['+1 500 €', '−1 500 €', '0 €']);
  expect([ecartEnPourCent(100, 150), ecartEnPourCent(200, 100), ecartEnPourCent(0, 5), ecartEnPourCent(5, 5)].map((t) => t?.replace(/\s/g, ' '))).toEqual(['+50 %', '−50 %', undefined, '0 %']);
});
