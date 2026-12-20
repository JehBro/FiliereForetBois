/**
 * Journal des événements — U-0055 (FOR-55). Banc B1.
 * Le contenu du résumé d'absence n'est pas décidé : on teste la période et le filtre.
 */
import { describe, expect, it } from 'vitest';
import { Journal, Ordonnanceur } from './branchement';
import { commandeVider, GRAINE_DE_TEST, modulesTemoins, parametresDeTest } from './fixtures';

const modules = modulesTemoins();
const parametres = parametresDeTest();

function evenementsDUneAnnee() {
  const depart = Ordonnanceur.etatInitial(modules, GRAINE_DE_TEST, 0);
  return Ordonnanceur.avancer(modules, depart, [commandeVider(1, 100), commandeVider(2, 200)], 365, parametres).evenements;
}

describe('journal [U-0055]', () => {
  it('chaque événement porte sa date de jeu et son type', () => {
    for (const evenement of evenementsDUneAnnee()) {
      expect(Number.isInteger(evenement.jourDeJeu)).toBe(true);
      expect(typeof evenement.type).toBe('string');
    }
  });

  it('les événements sont rangés par date', () => {
    const jours = evenementsDUneAnnee().map((e) => e.jourDeJeu);
    expect(jours).toEqual([...jours].sort((a, b) => a - b));
  });

  it('se filtre par type d\'événement', () => {
    const commandes = Journal.filtrerParType(evenementsDUneAnnee(), 'commande_appliquee');
    expect(commandes.map((e) => e.jourDeJeu)).toEqual([100, 200]);
  });

  it('rend les événements d\'une période, bornes comprises (base du résumé d\'absence)', () => {
    const periode = Journal.periode(evenementsDUneAnnee(), 100, 199);
    expect(periode.length).toBeGreaterThan(0);
    for (const e of periode) {
      expect(e.jourDeJeu).toBeGreaterThanOrEqual(100);
      expect(e.jourDeJeu).toBeLessThanOrEqual(199);
    }
    expect(Journal.filtrerParType(periode, 'commande_appliquee')).toHaveLength(1);
  });
});
