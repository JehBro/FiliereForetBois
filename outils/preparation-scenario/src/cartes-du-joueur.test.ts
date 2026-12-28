// Les cartes à collectionner dans la partie (D-0117, D-0237, D-0329 P3). Tests du développeur.

import { describe, expect, it } from 'vitest';
import type { Niveau, Notion } from '../../../noyau/src/encyclopedie/encyclopedie';
import { avancer, type CommandeDatee, type EtatPartie } from '../../../noyau/src/ordonnanceur/ordonnanceur';
import { lireCommandeDeCarte, type EtatDesCartes } from '../../../noyau/src/partie-assemblee/cartes-du-joueur';
import { assemblerLaPartie } from '../../../noyau/src/partie-assemblee/partie-assemblee';
import type { EtatDesForets } from '../../../noyau/src/partie-assemblee/proprietes';
import { PARAMETRES_DU_JEU } from '../../../tests/commun/parametres-du-jeu';
import { bassinDEssai, parametresComplets } from './bassin-d-essai';

const P = parametresComplets(PARAMETRES_DU_JEU);
const bassin = bassinDEssai(PARAMETRES_DU_JEU, 'grand_est', 10_000);
const fiche = (id: string, domaine: number, niveaux: Niveau[], change: Partial<Notion> = {}): Notion =>
  ({ id, titre: id, domaine, disciplines: ['techniques'], textes: Object.fromEntries(niveaux.map((n) => [n, 'texte'])), sources: ['s'], statut: 'publiee', ...change });
const NOTIONS = [
  fiche('abattage', 6, ['sensibilisation', 'college'], { action: 'commander_coupe' }),
  fiche('cable', 6, ['sensibilisation', 'college', 'bts']),
  fiche('sol', 2, ['sensibilisation', 'college', 'bts', 'master']),
  fiche('brouillon', 2, ['sensibilisation'], { statut: 'brouillon' }),
];
const partie = assemblerLaPartie(() => bassin, P, () => NOTIONS);
const debut = partie.nouvellePartie(5);

const demander = (etat: EtatPartie, commande: object) =>
  avancer(partie.modules(), etat, [{ ...commande, module: 'cartes', id: 1, acteur: 'joueur', jourDeJeu: etat.jourCourant } as unknown as CommandeDatee], etat.jourCourant + 1, P).etat;
const cartes = (etat: EtatPartie) => etat.modules.cartes as EtatDesCartes;
const caisse = (etat: EtatPartie) => partie.situationDuJoueur(etat).tresorerieCentimes;
const lire = (id: string) => ({ type: 'fiche_lue', fiche: id });

describe('les cartes du joueur (D-0329 P3)', () => {
  it('une carte par fiche publiée, une collection par thème, la rareté selon le niveau', () => {
    const { collections } = partie.vueDesCartes(debut);
    expect(collections.map((c) => [c.nom, c.cartes.map((x) => x.rarete)])).toEqual([['Exploitation et logistique', ['commune', 'rare']], ['Station et phytoécologie', ['tres_rare']]]);
    expect(collections.map((c) => c.creditCentimes)).toEqual([110_000, 1_000_000]);
  });

  it('une fiche lue donne sa carte, une seule fois', () => {
    const lue = demander(debut, lire('cable'));
    expect(cartes(lue).gagnees).toEqual(['cable']);
    expect(partie.refusDeCarte(lue, { type: 'fiche_lue', fiche: 'cable' })).toBe('carte_deja_gagnee');
    expect(cartes(demander(lue, lire('cable'))).gagnees).toEqual(['cable']);
    expect(partie.refusDeCarte(debut, { type: 'fiche_lue', fiche: 'brouillon' })).toBe('carte_inconnue');
  });

  it('faire pour la première fois ce dont parle la fiche la donne aussi', () => {
    const forets = debut.modules.forets as EtatDesForets;
    const reussi = { ...debut, modules: { ...debut.modules, forets: { ...forets, reussites: ['coupe_mise_en_vente' as const] } } };
    expect(cartes(avancer(partie.modules(), reussi, [], debut.jourCourant + 1, P).etat).gagnees).toEqual(['abattage']);
  });

  it('une carte au hasard par jour réel, sans rattrapage ni doublon (D-0117, D-0237 K1)', () => {
    let etat = debut;
    for (const jourReel of [100, 100, 107]) etat = demander(etat, { type: 'carte_du_jour', jourReel });
    expect(new Set(cartes(etat).gagnees).size).toBe(2);
    for (const jourReel of [108, 109, 110]) etat = demander(etat, { type: 'carte_du_jour', jourReel });
    expect(cartes(etat).gagnees).toHaveLength(3);
  });

  it('l’achat coûte son prix ; la collection complète le rembourse, une seule fois (D-0237 K2 et K3)', () => {
    const achetee = demander(debut, { type: 'acheter_une_carte', fiche: 'cable' });
    expect(caisse(debut) - caisse(achetee)).toBe(100_000);
    const complete = demander(achetee, lire('abattage'));
    expect(caisse(complete) - caisse(achetee)).toBe(110_000);
    expect(caisse(demander(complete, lire('abattage')))).toBe(caisse(complete));
    expect(partie.journalDuJoueur(complete).evenements.map((e) => e.nom)).toEqual(expect.arrayContaining(['carte_gagnee', 'collection_complete']));
  });

  it('le navigateur ne peut pas réclamer la carte du jour', () => {
    expect(lireCommandeDeCarte({ type: 'carte_du_jour', jourReel: 3 })).toBeNull();
    expect(lireCommandeDeCarte({ type: 'fiche_lue', fiche: 'sol', prix: 1 })).toEqual({ type: 'fiche_lue', fiche: 'sol' });
    expect(lireCommandeDeCarte({ type: 'fiche_lue' })).toBeNull();
  });
});
