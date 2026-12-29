import { describe, expect, it } from 'vitest';
import { coutDuProjet, emplacementLePlusProche, ligneDeLaReservation, lignesDeMonDepot, lignesDuProjet, lireLaSurface, nomDuJour, nomDuTransport, phraseDesAnnulations, prixDeLaReservation, phraseDeLAutorisation, phraseDesCamions, phraseDuBoisSurPiste, reglageDesCamions, type MonDepot } from './depot';

const BOIS = { entree: 200, garde: 50, sortie: 200 };
const RIEN = { entree: 0, garde: 0, sortie: 0 };
const prix = {
  terrainM2: { parcelle_du_joueur: 0, agricole: 64, zone_activite: 1500 }, empierrementCentimesM2: 1000, m3ParM2: 2,
  sec: { arrosageCentimesM2: 0, horsForet: BOIS, enForet: RIEN }, arrose: { arrosageCentimesM2: 1000, horsForet: BOIS, enForet: RIEN },
};
const lisible = (texte: string) => texte.replace(/[\u202f\u00a0]/g, ' ');

describe('les dépôts (V5, D-0330, D-0333)', () => {
  it('le prix suit la surface, le terrain et l\'arrosage', () => {
    const projet = { sorte: 'arrose' as const, terrain: 'agricole' as const, surfaceM2: 500, terrainM2: 800 };
    expect(coutDuProjet(projet, { prix, aideCentimesM2: 0 })).toEqual({ terrain: 51_200, empierrement: 500_000, arrosage: 500_000, aide: 0 });
    const lues = Object.fromEntries(lignesDuProjet(projet, { prix, aideCentimesM2: 0 }).map(([k, v]) => [k, lisible(v)]));
    expect(lues).toMatchObject({ 'Place pour le bois': '1 000 m³', 'Terrain agricole': '512 €', Total: '10 512 €', 'Garder le bois': '0,50 € par m³ et par an' });
    expect(Object.fromEntries(lignesDuProjet({ ...projet, terrain: 'parcelle_du_joueur', sorte: 'sec' }, { prix, aideCentimesM2: 0 }))).toMatchObject({ 'Garder le bois': 'Rien' });
    expect(coutDuProjet({ ...projet, terrain: null }, { prix, aideCentimesM2: 0 })).toBeNull();
  });

  it('après une tempête de scénario, l\'aide de l\'État se lit sur un dépôt arrosé seulement (D-0370 P2)', () => {
    const projet = { sorte: 'arrose' as const, terrain: 'agricole' as const, surfaceM2: 500, terrainM2: 800 };
    const noms = (sorte: 'arrose' | 'sec', aideCentimesM2: number) => lignesDuProjet({ ...projet, sorte }, { prix, aideCentimesM2 }).map(([nom]) => nom);
    expect(coutDuProjet(projet, { prix, aideCentimesM2: 900 })!.aide).toBe(450_000);
    expect(noms('arrose', 900)).toContain('Rendu par l’État après la tempête');
    expect(noms('arrose', 0)).not.toContain('Rendu par l’État après la tempête');
    expect(noms('sec', 900)).not.toContain('Rendu par l’État après la tempête');
  });

  it('une surface illisible ou trop grande se refuse', () => {
    expect(lireLaSurface('1 000 m²', 10_000)).toBe(1000);
    for (const refusee of ['', '0', '-5', '10001', '12,5', 'mille']) expect(lireLaSurface(refusee, 10_000)).toBeNull();
  });

  it('au-delà du seuil, l\'attente est annoncée', () => {
    const autorisation = { auDelaDeM3: 1000, mois: 9 };
    expect(lisible(phraseDeLAutorisation(autorisation, 1000))).toContain('ouvre tout de suite');
    expect(phraseDeLAutorisation(autorisation, 1001)).toContain('ouvrira dans 9 mois');
  });

  it('dit où vont les camions, selon la consigne et la scierie', () => {
    expect(phraseDesCamions({ enlevements: { priorite: 'plus_anciens', destination: 'scierie' }, aUneScierie: false })).toContain('attend au bord de la route');
    expect(phraseDesCamions({ enlevements: { priorite: 'plus_anciens', destination: 'depot' }, aUneScierie: true })).toContain('se sert dans vos dépôts');
    expect(reglageDesCamions('plus_proches', 'depot').consigne.parametres).toEqual({ priorite: 'plus_proches', destination: 'depot' });
  });

  it('la fiche dit le remplissage et ce qui attend son autorisation', () => {
    const depot: MonDepot = {
      id: 1, sorte: 'sec', terrain: 'agricole', unite: null, lieu: { x: 0, y: 0 }, capaciteM3: 1000, volumeM3: 250.4, aOuvrir: [{ capaciteM3: 400, le: { annee: 2, mois: 3, jourDuMois: 4 } }], valeurCentimes: 1_500_000,
      reventeCentimes: 800_000, refusDeRevente: 'depot_pas_vide', reserveM2: 0, kmDeMaScierie: null,
    };
    const fiche = Object.fromEntries(lignesDeMonDepot(depot).map(([k, v]) => [k, lisible(v)]));
    expect(fiche).toMatchObject({ 'Bois stocké': '250 m³ sur 1 000 m³', 'En attente d’autorisation': '400 m³, le 4 mars, année 2', 'Encore de quoi agrandir': 'Non', 'Prix de revente': '8 000 €' });
  });

  it('le bois sur les pistes se montre, et se dit bloqué quand elles sont fermées (D-0332 P2)', () => {
    expect(phraseDuBoisSurPiste({ surPiste: { volumeM3: 0, unites: [], pistesFermees: true } })).toBeNull();
    expect(phraseDuBoisSurPiste({ surPiste: { volumeM3: 120, unites: [4], pistesFermees: true } })).toContain('bloqués sur des pistes (Parcelle 5)');
    expect(phraseDuBoisSurPiste({ surPiste: { volumeM3: 120, unites: [1, 2, 3, 4], pistesFermees: false } })).toContain('(4 parcelles)');
  });

  it('réserver des camions : le bois, le jour, le prix et la mémoire du transporteur (D-0326 P6)', () => {
    const jour = { annee: 2, mois: 3, jourDuMois: 4 };
    expect(nomDuTransport({ unite: 4, volumeM3: 80, voyages: 3, tarifCentimes: 12_000, surPiste: true })).toBe('Parcelle 5 : 80 m³, sur piste, 3 camions');
    expect(nomDuJour({ numero: 428, jour, places: 1 })).toBe('4 mars, année 2 (1 camion au plus)');
    expect(lisible(prixDeLaReservation(12_000, 3))).toContain('360 €');
    expect(prixDeLaReservation(null, 3)).toContain('nulle part où aller');
    expect(phraseDesAnnulations({ annulations: 0, memoireSemaines: 12 })).toBeNull();
    expect(phraseDesAnnulations({ annulations: 2, memoireSemaines: 12 })).toContain('12 semaines');
    expect(ligneDeLaReservation({ id: 1, unite: 4, jour, voyages: 1, coutCentimes: 12_000, annulable: true }).map(lisible)).toEqual(['4 mars, année 2', 'Parcelle 5', '1 camion', '120 €']);
  });

  it('un clic choisit l\'emplacement le plus proche', () => {
    expect(emplacementLePlusProche([{ x: 0, y: 0 }, { x: 100, y: 0 }], { x: 70, y: 10 })).toBe(1);
    expect(emplacementLePlusProche([], { x: 0, y: 0 })).toBeNull();
  });
});
