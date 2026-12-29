// Les scieries qui n'achètent que du bois certifié (U-0138, D-0158 C3). Tests du développeur, sur un
// petit bassin.

import { beforeAll, describe, expect, it } from 'vitest';
import { avancer, type EtatPartie } from '../../../noyau/src/ordonnanceur/ordonnanceur';
import { creerBoisCertifie } from '../../../noyau/src/partie-assemblee/bois-certifie';
import type { EtatDuMarche, Vente } from '../../../noyau/src/partie-assemblee/marche-du-bois';
import { assemblerLaPartie } from '../../../noyau/src/partie-assemblee/partie-assemblee';
import type { EtatDesForets } from '../../../noyau/src/partie-assemblee/proprietes';
import { PARAMETRES_DU_JEU } from '../../../tests/commun/parametres-du-jeu';
import { bassinDEssai, parametresComplets } from './bassin-d-essai';

const p = parametresComplets(PARAMETRES_DU_JEU);
const bassin = bassinDEssai(PARAMETRES_DU_JEU, 'nouvelle_aquitaine', 25_000);
const partie = assemblerLaPartie(() => bassin, p);
const { exigeDuCertifie, accepte } = creerBoisCertifie(partie.monde, p);
const contexte = (etat: EtatPartie) => ({ lire: <T>(module: string) => etat.modules[module] as T, jourDeJeu: etat.jourCourant, graine: etat.graine });
const exigeantes = (etat: EtatPartie) => partie.monde().scieries.filter((s) => exigeDuCertifie(s, contexte(etat)));

let etat: EtatPartie;
let depart: EtatPartie;
beforeAll(() => {
  // Une partie où une partie des scieries, et pas toutes, exigent du certifié.
  depart = [1, 2, 3, 4, 5, 6].map((graine) => partie.nouvellePartie(graine)).find((e) => { // constante d'essai : graines
    const n = exigeantes(e).length;
    return n > 0 && n < partie.monde().scieries.length;
  })!;
  etat = avancer(partie.modules(), depart, [], 300, p).etat;
}, 120_000);

describe('une scierie qui exige du certifié', () => {
  it('n’achète que des coupes certifiées ; les autres achètent aussi le reste', () => {
    const siennes = new Set(exigeantes(etat).map((s) => s.id));
    const scieries = new Set(partie.monde().scieries.map((s) => s.id));
    const achats = (etat.modules.marche as EtatDuMarche).ventes.filter((v) => scieries.has(v.acheteur));
    const vendeur = ({ unite }: Vente) => partie.monde().unites[unite].proprietaire.id;
    const [exigeante] = exigeantes(etat);
    const certifiee = (v: Vente) => accepte(exigeante, { unite: v.unite, vendeur: vendeur(v) }, contexte(etat));
    const aElles = achats.filter((v) => siennes.has(v.acheteur));
    expect(aElles.length).toBeGreaterThan(0);
    expect(aElles.every(certifiee)).toBe(true);
    expect(achats.some((v) => !certifiee(v))).toBe(true);
  });

  it('prend le bois de la forêt que le joueur certifie, pas celui qu’il a acheté pour le revendre', () => {
    const [exigeante] = exigeantes(depart);
    const forets = depart.modules.forets as EtatDesForets;
    const avec = (certifiee: boolean): EtatPartie => ({
      ...depart,
      modules: { ...depart.modules, forets: { ...forets, acquises: { 0: 'joueur' }, certifications: certifiee ? [{ unite: 0, referentiel: 'pefc', echeanceLe: 365, arretee: false, enInfraction: false, suspendueLe: null }] : [] } },
    });
    const sonBois = { unite: 0, vendeur: 'joueur' };
    expect(accepte(exigeante, sonBois, contexte(avec(false)))).toBe(false);
    expect(accepte(exigeante, sonBois, contexte(avec(true)))).toBe(true);
    const publique = partie.monde().unites.findIndex((u) => u.proprietaire.archetype === 'publique');
    expect(accepte(exigeante, { unite: publique, vendeur: partie.monde().unites[publique].proprietaire.id }, contexte(depart))).toBe(true);
    expect(accepte(exigeante, { unite: publique, vendeur: 'joueur' }, contexte(depart))).toBe(false);
  });

  it('se voit dans la liste des scieries, et sur la fiche des forêts du joueur', () => {
    const vues = partie.scieriesDuBassin(depart);
    expect(vues.filter((s) => s.exigeDuCertifie).map((s) => s.rang)).toEqual(exigeantes(depart).map((s) => s.rang));
    const proprietaire = { ...depart, modules: { ...depart.modules, forets: { ...(depart.modules.forets as EtatDesForets), acquises: { 0: 'joueur' }, achetees: { 0: { jour: 0, prix: 100_000, erreur: 1 } } } } };
    expect(partie.vueDeLaParcelle(proprietaire, 0).certification?.scieries).toEqual({ ouvertes: vues.length, exigeantes: exigeantes(depart).length });
  });
});
