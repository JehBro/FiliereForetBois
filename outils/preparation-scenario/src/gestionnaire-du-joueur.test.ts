// Le joueur confie ses forêts à un gestionnaire (U-0111, D-0361 P4). Tests du développeur, sur un petit bassin.

import { beforeAll, describe, expect, it } from 'vitest';
import { versM3 } from '../../../noyau/src/foret/grandeurs';
import { avancer, type CommandeDatee, type EtatPartie } from '../../../noyau/src/ordonnanceur/ordonnanceur';
import { lireCommandeDeForet, type CommandeDeForet } from '../../../noyau/src/partie-assemblee/commandes-de-foret';
import { volumeTotal } from '../../../noyau/src/partie-assemblee/coupes';
import { gerantDuJoueur } from '../../../noyau/src/partie-assemblee/gestion-pour-autrui';
import type { EtatDuMarche } from '../../../noyau/src/partie-assemblee/marche-du-bois';
import type { EtatDesContrats } from '../../../noyau/src/partie-assemblee/ordres';
import { assemblerLaPartie } from '../../../noyau/src/partie-assemblee/partie-assemblee';
import type { EtatDesForets } from '../../../noyau/src/partie-assemblee/proprietes';
import { PARAMETRES_DU_JEU } from '../../../tests/commun/parametres-du-jeu';
import { bassinDEssai, parametresComplets } from './bassin-d-essai';

const p = parametresComplets(PARAMETRES_DU_JEU);
const bassin = bassinDEssai(PARAMETRES_DU_JEU, 'nouvelle_aquitaine', 25_000);
const partie = assemblerLaPartie(() => bassin, p);
const forets = (etat: EtatPartie) => etat.modules.forets as EtatDesForets;
const marche = (etat: EtatPartie) => etat.modules.marche as EtatDuMarche;
const attendre = (etat: EtatPartie, jours: number) => avancer(partie.modules(), etat, [], etat.jourCourant + jours, p).etat;
const demander = (etat: EtatPartie, commande: CommandeDeForet) =>
  avancer(partie.modules(), etat, [{ ...commande, module: 'forets', id: 1, acteur: 'joueur', jourDeJeu: etat.jourCourant } as unknown as CommandeDatee], etat.jourCourant + 1, p).etat;
const noms = (etat: EtatPartie) => forets(etat).nouvelles.map((n) => n.nom);

let aMoi: EtatPartie; // le joueur possède les forêts d'un grand propriétaire
let unite: number;
const confier = (volumeMaxM3: number, taux = 0.08) => ({ type: 'confier_la_gestion', unite, volumeMaxM3, taux }) as const;

beforeAll(() => {
  const neuve = partie.nouvellePartie(3);
  const grands = partie.monde().proprietaires.filter((pr) => pr.archetype === 'A3' || pr.archetype === 'A4').sort((a, b) => b.surfaceHa - a.surfaceHa);
  const { unites } = grands[0];
  [unite] = unites;
  const acquises = Object.fromEntries(unites.map((u) => [u, 'joueur']));
  const achetees = Object.fromEntries(unites.map((u) => [u, { jour: 0, prix: 100_000, erreur: 1 }]));
  const modules = { ...neuve.modules, aleas: { ...(neuve.modules.aleas as object), tempeteLe: null }, forets: { ...forets(neuve), acquises, achetees } };
  aMoi = attendre({ ...neuve, modules }, 1);
}, 120_000);

describe('trouver un gestionnaire', () => {
  it('il accepte 8 % des ventes, pas moins', () => {
    expect(partie.refus(aMoi, confier(500, 0.07))).toBe('gestionnaire_introuvable');
    expect(partie.refus(aMoi, confier(500))).toBeNull();
    expect(partie.vueDeLaParcelle(aMoi, unite).gestionnaire).toMatchObject({ tauxMinimum: 0.08, dureeAns: 5, contrat: null });
  });

  it('seulement pour ses forêts, et une seule fois', () => {
    const autre = [...partie.monde().unites.keys()].find((u) => partie.vueDeLaParcelle(aMoi, u).proprietaire === 'prive')!;
    expect(partie.refus(aMoi, { ...confier(500), unite: autre })).toBe('pas_a_vous');
    expect(partie.refus(aMoi, { type: 'reprendre_la_gestion', unite })).toBe('pas_confiee');
    expect(partie.refus(demander(aMoi, confier(500)), confier(500))).toBe('deja_confiee');
  });

  it('le mandat est exclusif : le joueur n’y vend plus lui-même, et y revient en reprenant ses forêts (D-0366 P2)', () => {
    const mure = Object.keys(forets(aMoi).acquises).map(Number).find((u) => partie.vueDeLaParcelle(aMoi, u).coupes.length > 0 && partie.vueDeLaParcelle(aMoi, u).empechement === null)!;
    const { sorte } = partie.vueDeLaParcelle(aMoi, mure).coupes[0];
    const vendre = { type: 'vendre_une_coupe', unite: mure, coupe: sorte, enSeance: false, prixMinimum: 100 } as const;
    expect(partie.refus(aMoi, vendre)).toBeNull();
    const confiees = demander(aMoi, confier(500));
    expect(partie.refus(confiees, vendre)).toBe('foret_confiee');
    expect(partie.refus(confiees, { type: 'livrer_une_coupe', unite: mure, coupe: sorte, scierie: 0 })).toBe('foret_confiee');
    expect(partie.vueDeLaParcelle(confiees, mure).empechement).toBe('foret_confiee');
    const repris = attendre(demander(confiees, { type: 'reprendre_la_gestion', unite }), 200);
    expect(partie.refus(repris, vendre)).not.toBe('foret_confiee');
  }, 60_000);

  it('une demande sans volume lisible est refusée', () => {
    expect(lireCommandeDeForet(confier(500))).toEqual(confier(500));
    expect(lireCommandeDeForet(confier(0))).toBeNull();
    expect(lireCommandeDeForet({ ...confier(500), taux: '8 %' })).toBeNull();
  });
});

describe('ce que fait le gestionnaire', () => {
  it('sans lui, personne ne coupe chez le joueur ; avec lui, il coupe comme un propriétaire de même taille', () => {
    expect(marche(attendre(aMoi, 366)).lots.filter((l) => l.vendeur === 'joueur')).toEqual([]);
    const etat = demander(aMoi, confier(100_000));
    expect(['A3', 'A4']).toContain(gerantDuJoueur(partie.monde(), forets(etat))!.archetype);
    expect(noms(attendre(etat, 366))).toContain('coupe_du_gestionnaire');
  }, 60_000);

  it('il touche sa part à chaque versement, et les comptes restent justes', () => {
    let etat = demander(aMoi, confier(100_000, 0.1));
    // À un euro, ses coupes trouvent preneur tout de suite.
    const brader = (e: EtatPartie): EtatPartie => ({ ...e, modules: { ...e.modules, marche: { ...marche(e), lots: marche(e).lots.map((l) => (l.parLeGestionnaire ? { ...l, prixMinimum: 100 } : l)) } } });
    for (let mois = 0; mois < 24 && !noms(etat).includes('coupe_vendue'); mois++) etat = attendre(brader(etat), 31);
    expect(noms(etat)).toContain('coupe_vendue');
    const { echeances } = etat.modules.contrats as EtatDesContrats;
    const de = (poste: string) => echeances.filter((e) => e.motif?.poste === poste).reduce((s, e) => s + e.montant, 0);
    const vendu = echeances.filter((e) => e.vers === 'joueur' && e.motif?.poste === 'vente_de_bois').reduce((s, e) => s + e.montant, 0);
    expect(Math.abs(de('remuneration_du_gestionnaire') - vendu * 0.1)).toBeLessThan(10);
    expect(partie.vueDeLaParcelle(etat, unite).gestionnaire!.contrat!.venduM3).toBeGreaterThan(0);
    const b = partie.bilanArgent(attendre(etat, 60));
    const somme = (r: Record<string, number>) => Object.values(r).reduce((s, x) => s + x, 0);
    expect(somme(b.tresoreries) - somme(b.tresoreriesInitiales)).toBe(b.fluxExterieurs);
  }, 60_000);

  it('il ne dépasse jamais le volume fixé par le joueur', () => {
    let etat = demander(aMoi, confier(400));
    for (let mois = 0; mois < 24; mois++) {
      etat = attendre(etat, 31);
      const { venduM3 } = forets(etat).gestion.confiee!;
      const enVente = marche(etat).lots.filter((l) => l.parLeGestionnaire).reduce((s, l) => s + versM3(volumeTotal(l.composants)), 0);
      expect(venduM3 + enVente).toBeLessThanOrEqual(400);
    }
  }, 60_000);

  it('le joueur reprend ses forêts après six mois de préavis', () => {
    const quitte = demander(demander(aMoi, confier(500)), { type: 'reprendre_la_gestion', unite });
    expect(partie.refus(quitte, { type: 'reprendre_la_gestion', unite })).toBe('preavis_deja_donne');
    expect(forets(attendre(quitte, 150)).gestion.confiee).not.toBeNull();
    const repris = attendre(quitte, 200);
    expect(forets(repris).gestion.confiee).toBeNull();
    expect(noms(repris)).toContain('gestion_reprise');
  });
});
