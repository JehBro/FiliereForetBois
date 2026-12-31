// Le certificat de l'entreprise du joueur et les sciages certifiés (U-0137, U-0138, D-0365). Tests du
// développeur, sur un petit bassin.

import { beforeAll, describe, expect, it } from 'vitest';
import { avancer, type CommandeDatee, type EtatPartie } from '../../../noyau/src/ordonnanceur/ordonnanceur';
import { creerBoisCertifie } from '../../../noyau/src/partie-assemblee/bois-certifie';
import { ajouter, mettreDeCote, CARNET_VIDE, type CommandeDeSciages } from '../../../noyau/src/partie-assemblee/carnet-de-commandes';
import { creerCertifications } from '../../../noyau/src/partie-assemblee/certifications-des-forets';
import { lireCommandeDeCertificat, type EtatDuCertificat } from '../../../noyau/src/partie-assemblee/chaine-de-controle';
import { AUCUN_SCIAGE, creerMarcheDesSciages, type EtatDesSciages } from '../../../noyau/src/partie-assemblee/marche-des-sciages';
import type { EtatDeLEconomie } from '../../../noyau/src/partie-assemblee/ordres';
import { assemblerLaPartie } from '../../../noyau/src/partie-assemblee/partie-assemblee';
import type { EtatDesForets } from '../../../noyau/src/partie-assemblee/proprietes';
import type { EtatDesScieries } from '../../../noyau/src/partie-assemblee/sciage';
import type { EtatDesStocks, LotDeBois } from '../../../noyau/src/partie-assemblee/stocks-et-transport';
import { PARAMETRES_DU_JEU } from '../../../tests/commun/parametres-du-jeu';
import { bassinDEssai, parametresComplets } from './bassin-d-essai';

const p = parametresComplets(PARAMETRES_DU_JEU);
const bassin = bassinDEssai(PARAMETRES_DU_JEU, 'nouvelle_aquitaine', 25_000);
const partie = assemblerLaPartie(() => bassin, p);
const RICHE = 10_000_000_000;
const AUDIT = 150_000;
const economie = (etat: EtatPartie) => etat.modules.economie as EtatDeLEconomie;
const noms = (etat: EtatPartie) => (etat.modules.forets as EtatDesForets).nouvelles.map((n) => n.nom);
const certificat = (etat: EtatPartie) => (etat.modules.chaine_de_controle as EtatDuCertificat).certificat;
const attendre = (etat: EtatPartie, jours: number) => avancer(partie.modules(), etat, [], etat.jourCourant + jours, p).etat;
const demander = (etat: EtatPartie, module: string, commande: object) =>
  avancer(partie.modules(), etat, [{ ...commande, module, id: 1, acteur: 'joueur', jourDeJeu: etat.jourCourant } as unknown as CommandeDatee], etat.jourCourant + 1, p).etat;
const contexte = (etat: EtatPartie) => ({ lire: <T>(module: string) => etat.modules[module] as T, jourDeJeu: etat.jourCourant, graine: etat.graine });
const paye = (etat: EtatPartie) => -economie(etat).mouvements.parMois.filter((m) => m.poste === 'chaine_de_controle').reduce((s, m) => s + m.montant, 0);
const { sciagesCertifies, accepte, exigeDuCertifie } = creerBoisCertifie(partie.monde, p);

let riche: EtatPartie;
let certifie: EtatPartie;
beforeAll(() => {
  // Une partie où des scieries bots exigent du certifié.
  const neuve = [1, 2, 3, 4, 5, 6].map((g) => partie.nouvellePartie(g)).find((e) => partie.monde().scieries.some((s) => exigeDuCertifie(s, contexte(e))))!;
  const rang = partie.monde().rangsDesComptes.get('joueur')!;
  const { soldes, ...reste } = economie(neuve);
  const modules = { ...neuve.modules, aleas: { ...(neuve.modules.aleas as object), tempeteLe: null }, economie: { ...reste, fluxExterieurs: reste.fluxExterieurs + RICHE - soldes[rang], soldes: soldes.map((x, r) => (r === rang ? RICHE : x)) } };
  riche = attendre({ ...neuve, modules }, 1);
  certifie = demander(riche, 'chaine_de_controle', { type: 'certifier_l_entreprise' });
}, 120_000);

describe('le certificat de l’entreprise', () => {
  it('se paie à la signature : sans vente, la cotisation la plus basse et l’audit', () => {
    expect(partie.vueDuCertificat(riche)).toEqual({ jusquAu: null, arrete: false, chiffreDAffairesBoisCentimes: 0, cotisationCentimes: 20_000, auditCentimes: AUDIT });
    expect(paye(certifie)).toBe(20_000 + AUDIT);
    expect(partie.refusDeCertificat(certifie, { type: 'certifier_l_entreprise' })).toBe('entreprise_deja_certifiee');
    expect(partie.refusDeCertificat(riche, { type: 'arreter_le_certificat' })).toBe('entreprise_pas_certifiee');
    expect(partie.refusDeCertificat(partie.nouvellePartie(3), { type: 'certifier_l_entreprise' })).toBe(partie.situationDuJoueur(partie.nouvellePartie(3)).disponibleCentimes < 20_000 + AUDIT ? 'tresorerie_insuffisante' : null);
    expect(lireCommandeDeCertificat({ type: 'certifier_la_foret' })).toBeNull();
  });

  it('repart chaque année, jusqu’à ce que le joueur l’arrête', () => {
    const deux = attendre(certifie, 366);
    expect(certificat(deux)!.echeanceLe).toBe(certificat(certifie)!.echeanceLe + 365);
    const arrete = demander(certifie, 'chaine_de_controle', { type: 'arreter_le_certificat' });
    expect(certificat(arrete)).not.toBeNull();
    const fini = attendre(arrete, 366);
    expect(certificat(fini)).toBeNull();
    expect(noms(fini)).toContain('certificat_termine');
  }, 60_000);

  it('garde la mention du bois acheté, scié ou revendu ; sans lui, elle se perd', () => {
    const [scierie] = partie.monde().scieries;
    const aMoi = (etat: EtatPartie): EtatPartie => ({ ...etat, modules: { ...etat.modules, scierie_du_joueur: { ...(etat.modules.scierie_du_joueur as object), possedees: [{ scierie: scierie.id, acheteeLe: 0, prix: 1 }] } } });
    const publique = partie.monde().unites.findIndex((u) => u.proprietaire.archetype === 'publique');
    const lot = { unite: publique, proprietaire: 'joueur', certifie: true } as const;
    expect(sciagesCertifies(scierie, lot, contexte(aMoi(certifie)))).toBe(true);
    expect(sciagesCertifies(scierie, lot, contexte(aMoi(riche)))).toBe(false);
    expect(sciagesCertifies(scierie, { unite: publique, proprietaire: 'joueur' }, contexte(aMoi(certifie)))).toBe(false);
    expect(sciagesCertifies(scierie, null, contexte(aMoi(certifie)))).toBe(false);
    const etat = [1, 2, 3, 4, 5, 6].map((g) => partie.nouvellePartie(g)).find((e) => partie.monde().scieries.some((s) => exigeDuCertifie(s, contexte(e))))!;
    const exigeante = partie.monde().scieries.find((s) => exigeDuCertifie(s, contexte(etat)))!;
    const avecCertificat = { ...etat, modules: { ...etat.modules, chaine_de_controle: { certificat: { echeanceLe: 365, arrete: false } } } };
    expect(accepte(exigeante, lot, contexte(etat))).toBe(false);
    expect(accepte(exigeante, lot, contexte(avecCertificat))).toBe(true);
  });

  it('le bois coupé dans une forêt certifiée porte la mention, l’autre non', () => {
    const { estCertifiee } = creerCertifications(partie.monde, p);
    const vus = new Map<number, LotDeBois>();
    let etat = riche;
    for (let mois = 0; mois < 10; mois++) {
      etat = attendre(etat, 30);
      for (const l of (etat.modules.stocks as EtatDesStocks).lots) if (l.jourAbattage > riche.jourCourant && !l.venuDehors) vus.set(l.id, l);
    }
    const deLaForet = ({ unite }: LotDeBois) => estCertifiee(unite, partie.monde().unites[unite].proprietaire, contexte(riche));
    const coupes = [...vus.values()];
    expect(coupes.some((l) => l.certifie)).toBe(true);
    expect(coupes.some((l) => !l.certifie)).toBe(true);
    expect(coupes.filter((l) => l.certifie).every(deLaForet)).toBe(true);
  }, 60_000);
});

describe('la demande de sciages certifiés', () => {
  const marche = creerMarcheDesSciages(partie.monde, p);
  const mois = (produit: number, certifies: number): EtatDesSciages =>
    marche.cloreLeMois({ ...AUCUN_SCIAGE, demandeDuMois: { construction: 1_000 }, produitCeMois: { construction: produit }, certifieCeMois: { construction: certifies } }, 731);

  it('trop peu de certifié : son prix monte, sans prime fixée ; assez : le même prix pour tous', () => {
    const rare = mois(1_000, 100);
    expect(rare.indicesCertifies.construction!).toBeGreaterThan(rare.indices.construction!);
    const assez = mois(1_000, 900);
    expect(assez.indicesCertifies.construction).toBe(assez.indices.construction);
  });

  it('un client qui exige du certifié n’accepte que lui ; du certifié sert aussi les autres', () => {
    const commande = (id: number, certifie: boolean): CommandeDeSciages => ({ id, famille: 'construction', essence: 'sapin_pectine', certifie, volumeM3: 30, prixM3: 100, proposeeLe: 0, echeance: id, pretM3: 0 });
    const carnet = { ...CARNET_VIDE, acceptees: [commande(1, false), commande(2, true)] };
    const servir = (certifie: boolean, volumeM3: number) => mettreDeCote(carnet, 'construction', { essence: 'sapin_pectine', qualite: 'Q1', certifie, volumeM3 }).carnet.acceptees.map((c) => c.pretM3);
    expect(servir(false, 50)).toEqual([30, 0]);
    expect(servir(true, 40)).toEqual([10, 30]);
    expect(ajouter(ajouter([], { essence: 'a', qualite: 'Q1', certifie: true, volumeM3: 1 }), { essence: 'a', qualite: 'Q1', certifie: false, volumeM3: 2 })).toHaveLength(2);
  });

  it('dans la partie, les scieries exigeantes fournissent du certifié', () => {
    // Avant la fin de la première année, qui remet les compteurs à zéro.
    const { sciages } = attendre(riche, 340).modules.scierie as EtatDesScieries;
    expect(Object.values(sciages.certifieCeMois).reduce((s, m3) => s + m3, 0)).toBeGreaterThan(0);
  }, 60_000);
});
