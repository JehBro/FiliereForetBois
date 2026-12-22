import { describe, expect, it } from 'vitest';
import * as retours from './retours';

const P = { tailleMaxCaptureOctets: 300_000, retoursMaxParJour: 3, dureeConservationRetoursMs: 1_000 };
const depot = (texte: string): retours.Depot => ({
  compte: 'c1',
  pseudonyme: 'Alice',
  groupes: [],
  localisation: { vue: 'parcelle', objetSelectionne: null, dateDeJeu: 1, versionRegles: 'v', zoom: 1, positionCarte: { x: 0, y: 0 } },
  categorie: 'bug',
  texte,
  image: null,
  instantane: { reference: { jourCalcule: 1, jourPhoto: 0, positionJournal: 0 }, extrait: null },
});

describe('feedback : cas limites', () => {
  const ouvert = retours.autoriser(retours.etatVide(), 'administrateur', { compte: 'c1' }, ['parcelle']);

  it('un feedback sans texte est refusé', () => {
    expect(() => retours.deposer(ouvert, depot('  '), 0, P)).toThrow(/vide/);
  });

  it('marquer traité un feedback inconnu est signalé', () => {
    expect(() => retours.marquerTraite(ouvert, 'retour-9', 0)).toThrow(/inconnu/);
  });

  it('un feedback non traité ne s\'efface jamais', () => {
    const { etat } = retours.deposer(ouvert, depot('texte'), 0, P);
    expect(retours.exporter(retours.purger(etat, 1_000_000, P), 'administrateur')).toHaveLength(1);
  });
});

describe('taille d\'une image en base64', () => {
  it('mesure les octets réels', () => {
    expect(retours.octetsDuBase64('QUJD')).toBe(3); // « ABC »
    expect(retours.octetsDuBase64('QUI=')).toBe(2); // « AB »
    expect(retours.octetsDuBase64('')).toBe(0);
  });
});
