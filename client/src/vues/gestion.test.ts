import { describe, expect, it } from 'vitest';
import { avertissementDeVolume, lignesDuGestionnaire, lireVolume, lesPlusProductivesDAbord, ligneDeLaForet, lignesDeLOffre, lignesDuContrat, type ForetAGerer, type VueDeGestion } from './gestion';

const espacesSimples = (texte: string) => texte.replace(/\s/g, ' ');
const date = (mois: number) => ({ annee: 2, mois, jourDuMois: 3 });
const offre: VueDeGestion = { unites: [4, 7], surfaceHa: 12, volumeMaxM3: 60, tauxDeRemuneration: 0.08, dureeAns: 5, preavisMois: 6, contrat: null };
const contrat = { debutLe: date(1), finLe: null, venduM3: 20, enVenteM3: 0 };

describe('gérer la forêt d’un autre (U-0110)', () => {
  it('l’offre dit tout ce qui engage : volume, part, durée, préavis', () => {
    const lignes = Object.fromEntries(lignesDeLOffre(offre).map(([nom, valeur]) => [nom, espacesSimples(valeur)]));
    expect(lignes).toMatchObject({ 'Forêt confiée': expect.stringContaining('2 parcelles'), 'Votre part des ventes': '8 %', Durée: '5 ans, puis d’année en année', 'Pour partir': '6 mois de préavis' });
    expect(espacesSimples(avertissementDeVolume(offre))).toContain('60 m³');
  });

  it('le contrat montre où en est le volume, et sa fin une fois le préavis donné', () => {
    const noms = (c: typeof contrat | (Omit<typeof contrat, 'finLe'> & { finLe: ReturnType<typeof date> })) => lignesDuContrat(offre, c).map(([nom]) => nom);
    expect(noms(contrat)).not.toContain('Fin du contrat');
    expect(noms({ ...contrat, finLe: date(7), enVenteM3: 5 })).toEqual(expect.arrayContaining(['En vente', 'Fin du contrat']));
  });

  it('la liste commence par les forêts qui permettent le plus de ventes', () => {
    const foret = (unite: number, volumeMaxM3: number): ForetAGerer => ({ unite, unites: [unite], surfaceHa: 2, type: '4', essencePrincipale: 'douglas', volumeMaxM3, depuis: date(1) });
    expect(lesPlusProductivesDAbord([foret(1, 5), foret(2, 50)]).map((f) => f.unite)).toEqual([2, 1]);
    expect(ligneDeLaForet(foret(2, 50), 'Douglas')[2]).toBe('Douglas');
  });
});

describe('confier ses forêts (U-0111)', () => {
  it('le joueur lit ce que son gestionnaire a vendu, sur ce qu’il a permis', () => {
    const contratDuGestionnaire = { taux: 0.1, volumeMaxM3: 500, venduM3: 0, enVenteM3: 0, debutLe: date(1), finLe: null };
    const lignes = Object.fromEntries(lignesDuGestionnaire({ nombreDeParcelles: 2, surfaceHa: 9, tauxMinimum: 0.08, dureeAns: 5, preavisMois: 6, contrat: contratDuGestionnaire }, contratDuGestionnaire).map(([nom, valeur]) => [nom, espacesSimples(valeur)]));
    expect(lignes).toMatchObject({ 'Vendu par lui': 'rien sur 500 m³', 'Sa part des ventes': '10 %' });
  });

  it('un volume se lit avec ou sans espaces ; un nombre nul ou un mot est refusé', () => {
    expect(lireVolume('1 500 m³')).toBe(1500);
    expect(lireVolume('0')).toBeNull();
    expect(lireVolume('beaucoup')).toBeNull();
  });
});
