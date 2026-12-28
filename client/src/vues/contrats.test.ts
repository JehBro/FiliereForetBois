import { describe, expect, it } from 'vitest';
import { ceQueCouteLaRupture, ligneDuContrat, lireVolume, nomDuContratPossible, sensDuContrat, type Contrat } from './contrats';
import { MESSAGES_DE_REFUS } from './premier-lancement';

const prixParQualite = { Q1: 12_000, Q2: 9_000, Q3: 6_000 };
const CONTRAT: Contrat = {
  id: 4, scierie: 1, jeVends: false, essence: 'douglas', volumeTrimestreM3: 200, livreM3: 260, prixParQualite,
  finDuTrimestreLe: { annee: 2, mois: 4, jourDuMois: 2 }, finitLe: { annee: 3, mois: 1, jourDuMois: 1 }, penaliteDeRuptureCentimes: 450_000, penaliteDeRetardCentimes: 0,
};
const brut = (texte: string) => texte.replace(/[\u00a0\u202f]/g, ' ');

describe('les contrats d’approvisionnement (U-0122)', () => {
  it('dit qui livre, combien, et pour quand ; l’avance ne dépasse pas le trimestre', () => {
    expect(ligneDuContrat(CONTRAT).map(brut)).toEqual(['Une forêt publique livre votre scierie 2', '200 m³', '200 m³', '2 avril, année 2', '1er janvier, année 3']);
    expect(sensDuContrat({ jeVends: true, scierie: 0 })).toBe('Vous livrez la scierie 1');
    expect(brut(ceQueCouteLaRupture(CONTRAT))).toBe('Rompre vous coûterait 4 500 €.');
  });

  it('un contrat possible porte son essence, son partenaire et sa distance', () => {
    const possible = { scierie: 2, jeVends: true, vendeur: 'joueur', essence: 'douglas', maxTrimestreM3: 300, prixParQualite, distanceKm: 18.4 };
    expect(nomDuContratPossible(possible)).toBe('Douglas, pour la scierie 3 à 18 km');
    expect(nomDuContratPossible({ ...possible, jeVends: false })).toBe('Douglas, d’une forêt publique à 18 km');
  });

  it('le volume demandé reste dans ce que le partenaire accepte', () => {
    expect(lireVolume('1 200', 1_200)).toBe(1_200);
    for (const saisie of ['', '0', '-3', '12,5', '1201', 'dix']) expect(lireVolume(saisie, 1_200)).toBeNull();
  });

  it('chaque refus a sa phrase', () => {
    for (const code of ['contrat_inconnu', 'contrat_impossible', 'contrat_trop_gros']) expect(MESSAGES_DE_REFUS).toHaveProperty(code);
  });
});
