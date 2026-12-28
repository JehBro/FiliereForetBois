// Le joueur revend une forêt (U-0045, D-0353 P1) ou la certifie (U-0136, D-0353 P2). Tests du
// développeur, sur un petit bassin.

import { beforeAll, describe, expect, it } from 'vitest';
import type { EtatDeLaForet } from '../../../noyau/src/foret/module-croissance';
import { avancer, type CommandeDatee, type EtatPartie } from '../../../noyau/src/ordonnanceur/ordonnanceur';
import { lireCommandeDeForet, type CommandeDeForet } from '../../../noyau/src/partie-assemblee/commandes-de-foret';
import type { EtatDesEmprunts, Pret } from '../../../noyau/src/partie-assemblee/emprunts';
import type { EtatDuMarche } from '../../../noyau/src/partie-assemblee/marche-du-bois';
import { creerValeurDesForets } from '../../../noyau/src/partie-assemblee/valeur-des-forets';
import type { EtatDeLEconomie } from '../../../noyau/src/partie-assemblee/ordres';
import { assemblerLaPartie } from '../../../noyau/src/partie-assemblee/partie-assemblee';
import type { EtatDesForets } from '../../../noyau/src/partie-assemblee/proprietes';
import { PARAMETRES_DU_JEU } from '../../../tests/commun/parametres-du-jeu';
import { bassinDEssai, parametresComplets } from './bassin-d-essai';

const sansAudit = parametresComplets(PARAMETRES_DU_JEU);
const bassin = bassinDEssai(PARAMETRES_DU_JEU, 'nouvelle_aquitaine', 25_000);
const partie = assemblerLaPartie(() => bassin, sansAudit);
const { unites } = partie.monde();
const forets = (etat: EtatPartie) => etat.modules.forets as EtatDesForets;
const attendre = (etat: EtatPartie, jours: number, p = partie) => avancer(p.modules(), etat, [], etat.jourCourant + jours, sansAudit).etat;
const demander = (etat: EtatPartie, commande: CommandeDeForet) =>
  avancer(partie.modules(), etat, [{ ...commande, module: 'forets', id: 1, acteur: 'joueur', jourDeJeu: etat.jourCourant } as unknown as CommandeDatee], etat.jourCourant + 1, sansAudit).etat;
const noms = (etat: EtatPartie, unite: number) => forets(etat).nouvelles.filter((n) => n.unite === unite).map((n) => n.nom);
const paye = (etat: EtatPartie, poste: string) => (etat.modules.economie as EtatDeLEconomie).mouvements.parMois.filter((m) => m.poste === poste).reduce((s, m) => s + m.montant, 0);
const comptesJustes = (etat: EtatPartie) => {
  const b = partie.bilanArgent(etat);
  const somme = (r: Record<string, number>) => Object.values(r).reduce((s, x) => s + x, 0);
  expect(somme(b.tresoreries) - somme(b.tresoreriesInitiales)).toBe(b.fluxExterieurs);
};
function donner(etat: EtatPartie, siennes: number[]): EtatPartie {
  const acquises = Object.fromEntries(siennes.map((u) => [u, 'joueur']));
  const achetees = Object.fromEntries(siennes.map((u) => [u, { jour: etat.jourCourant, prix: 1_000_000, erreur: 1 }]));
  return { ...etat, modules: { ...etat.modules, forets: { ...forets(etat), acquises, achetees } } };
}

const croissance = (etat: EtatPartie) => (etat.modules.croissance as EtatDeLaForet).unites;
const surfaceHa = (unite: number) => unites[unite].surfaceM2 / 10_000;
let depart: EtatPartie;
let unite: number;
let candidates: number[];
beforeAll(() => {
  const neuve = attendre(partie.nouvellePartie(3), 30);
  // Une forêt privée de plus de 5 ha : elle ne connaît pas de droit de priorité, et dépasse la limite de coupe.
  candidates = [...unites.keys()].filter((rang) => {
    const { exploitable, terrain, enMontagne, proprietaire } = unites[rang];
    return exploitable && terrain === 'mecanisable' && !enMontagne && proprietaire.archetype === 'A2' && surfaceHa(rang) > 5 && surfaceHa(rang) < 20 && ['1', '2'].includes(croissance(neuve)[rang].type) && !forets(neuve).annonces.some((a) => a.unite === rang);
  }).slice(0, 10);
  [unite] = candidates;
  depart = donner(neuve, [unite]);
}, 60_000);

describe('vendre une forêt (U-0045)', () => {
  const mettreEnVente = (etat: EtatPartie, prixMinimum: number) => demander(etat, { type: 'vendre_la_foret', unite, prixMinimum });
  // Sous sa valeur, un investisseur la prend vite, au prix qu'il croit juste.
  const aMoitiePrix = () => Math.round(creerValeurDesForets(partie.monde, sansAudit).valeurDeLaForet(croissance(depart)[unite], unite, (depart.modules.marche as EtatDuMarche).indices, 'joueur') / 2);
  const jusquALaPromesse = (etat: EtatPartie) => {
    let suivant = etat;
    for (let mois = 0; mois < 11 && forets(suivant).promesses.every((v) => v.unite !== unite); mois++) suivant = attendre(suivant, 31);
    return suivant;
  };

  it('la proposition part de l’expertise ; sans elle, le joueur choisit seul', () => {
    expect(partie.vueDeLaParcelle(depart, unite).venteDeMaForet).toMatchObject({ valeurCentimes: null, annonce: null, promesse: null, empechement: null });
    const vue = partie.vueDeLaParcelle(attendre(demander(depart, { type: 'commander_une_expertise', unite }), 20), unite);
    expect(vue.venteDeMaForet!.valeurCentimes).toBe(vue.expertise!.valeurDeLaForetCentimes);
  });

  it('en vente, on n’y coupe plus ; retirée, on y coupe à nouveau', () => {
    const enVente = mettreEnVente(depart, 5_000_000_000);
    expect(partie.vueDeLaParcelle(enVente, unite).venteDeMaForet!.annonce!.prixMinimumCentimes).toBe(5_000_000_000);
    expect(partie.refus(enVente, { type: 'vendre_une_coupe', unite, coupe: 'finale', enSeance: true, prixMinimum: 1 })).toBe('foret_en_vente');
    expect(partie.refus(enVente, { type: 'vendre_la_foret', unite, prixMinimum: 1 })).toBe('foret_en_vente');
    expect(partie.foretsAVendre(enVente).map((f) => f.unite)).not.toContain(unite);
    const gardee = demander(enVente, { type: 'garder_la_foret', unite });
    expect(partie.refus(gardee, { type: 'vendre_la_foret', unite, prixMinimum: 1 })).toBeNull();
    expect(partie.refus(gardee, { type: 'garder_la_foret', unite })).toBe('foret_pas_en_vente');
  });

  it('refuse la forêt des autres, une coupe en vente, et une demande sans prix', () => {
    expect(partie.refus(depart, { type: 'vendre_la_foret', unite: unite + 1, prixMinimum: 1 })).toBe('pas_a_vous');
    const coupe = demander(depart, { type: 'vendre_une_coupe', unite, coupe: 'finale', enSeance: true, prixMinimum: 1 });
    expect(partie.refus(coupe, { type: 'vendre_la_foret', unite, prixMinimum: 1 })).toBe('deja_en_vente');
    expect(lireCommandeDeForet({ type: 'vendre_la_foret', unite, prixMinimum: 0 })).toBeNull();
    expect(lireCommandeDeForet({ type: 'garder_la_foret', unite })).toEqual({ type: 'garder_la_foret', unite });
  });

  it('personne ne la prend au-dessus de sa valeur ; après un an, elle quitte le marché', () => {
    const plusTard = attendre(mettreEnVente(depart, 5_000_000_000), 400);
    expect(forets(plusTard).annonces.some((a) => a.unite === unite)).toBe(false);
    expect(noms(plusTard, unite)).toContain('foret_retiree_de_la_vente');
    expect(forets(plusTard).acquises[unite]).toBe('joueur');
  }, 60_000);

  it('un investisseur l’achète : le joueur touche le prix moins 5 %, et la forêt part', () => {
    const promise = jusquALaPromesse(mettreEnVente(depart, aMoitiePrix()));
    const { prix, signatureLe } = forets(promise).promesses.find((v) => v.unite === unite)!;
    expect(noms(promise, unite)).toContain('acheteur_de_foret_trouve');
    expect(partie.refus(promise, { type: 'garder_la_foret', unite })).toBe('vente_de_foret_promise');
    const vendue = attendre(promise, signatureLe - promise.jourCourant + 1);
    expect(forets(vendue).acquises[unite]).not.toBe('joueur');
    expect(paye(vendue, 'vente_de_foret')).toBe(prix);
    expect(Math.abs(paye(vendue, 'frais_de_vente') + prix * 0.05)).toBeLessThanOrEqual(1);
    expect(noms(vendue, unite)).toContain('foret_vendue');
    comptesJustes(vendue);
  }, 60_000);

  it('la vente rembourse le prêt qui a payé la forêt, et lui seul (D-0331 P8)', () => {
    const pret = (restantDu: number, gage?: Pret['gage']): Pret => ({ ...({} as Pret), nature: 'pret', restantDu, echeancesRestantes: 120, echeance: 0, ...(gage === undefined ? {} : { gage }) } as unknown as Pret);
    const promise = jusquALaPromesse(mettreEnVente(depart, aMoitiePrix()));
    const { signatureLe } = forets(promise).promesses.find((v) => v.unite === unite)!;
    const veille = attendre(promise, signatureLe - promise.jourCourant);
    const emprunts = veille.modules.emprunts as EtatDesEmprunts;
    const endette: EtatPartie = { ...veille, modules: { ...veille.modules, emprunts: { ...emprunts, prets: [pret(50_000, { bien: 'foret', numero: unite }), pret(70_000)] } } };
    const apres = (attendre(endette, 1).modules.emprunts as EtatDesEmprunts).prets;
    expect(apres.map((x) => x.restantDu)).toEqual([70_000]);
  }, 60_000);
});

describe('certifier une forêt (U-0136)', () => {
  const certifier = (etat: EtatPartie) => demander(etat, { type: 'certifier_la_foret', unite, referentiel: 'pefc' });
  const dansLAnnee = (etat: EtatPartie) => attendre(etat, 366);
  const enInfraction = (etat: EtatPartie): EtatPartie => ({ ...etat, modules: { ...etat.modules, forets: { ...forets(etat), certifications: forets(etat).certifications.map((c) => ({ ...c, enInfraction: true })) } } });
  // Le même bassin, avec un audit chaque année.
  const surveillee = assemblerLaPartie(() => bassin, { ...sansAudit, valeurs: { ...sansAudit.valeurs, probabilite_audit_certification: 1 } });

  it('le prix suit la surface, se paie tout de suite, et atteint l’objectif du propriétaire', () => {
    const { certification } = partie.vueDeLaParcelle(depart, unite);
    expect(certification).toMatchObject({ coutParAnCentimes: Math.round((2_000 + 65 * surfaceHa(unite)) / 5), limiteDeCoupeRaseHa: 5, engagement: null });
    const certifiee = certifier(depart);
    expect(paye(certifiee, 'certification')).toBe(-certification!.coutParAnCentimes);
    expect(partie.vueDeLaParcelle(certifiee, unite).certification!.engagement).toMatchObject({ referentiel: 'pefc', suspendueJusquAu: null });
    expect(partie.situationDuJoueur(certifiee).objectifsAtteints).toContain('obtenir_pefc');
    expect(partie.refus(certifiee, { type: 'certifier_la_foret', unite, referentiel: 'fsc' })).toBe('deja_certifiee');
    expect(lireCommandeDeForet({ type: 'certifier_la_foret', unite, referentiel: 'autre' })).toBeNull();
  });

  it('l’avertissement vient avec la certification, et rien n’est interdit', () => {
    const finale = (etat: EtatPartie) => partie.vueDeLaParcelle(etat, unite).coupes.find((c) => c.sorte === 'finale')!;
    expect(finale(depart).limiteDeCertificationHa).toBeNull();
    const certifiee = certifier(depart);
    expect(finale(certifiee).limiteDeCertificationHa).toBe(5);
    expect(partie.refus(certifiee, { type: 'vendre_une_coupe', unite, coupe: 'finale', enSeance: true, prixMinimum: 1 })).toBeNull();
  });

  it('une coupe finale trop grande met la forêt en infraction le jour où elle se vend', () => {
    // Plusieurs forêts : toutes ne trouvent pas d'acheteur.
    const commandes = (faire: (unite: number) => CommandeDeForet, jour: number) => candidates.map((u, id) => ({ ...faire(u), module: 'forets', id, acteur: 'joueur', jourDeJeu: jour }) as unknown as CommandeDatee);
    const siennes = donner(depart, candidates);
    const jour = siennes.jourCourant;
    let etat = avancer(partie.modules(), siennes, [
      ...commandes((u) => ({ type: 'certifier_la_foret', unite: u, referentiel: 'fsc' }), jour),
      ...commandes((u) => ({ type: 'vendre_une_coupe', unite: u, coupe: 'finale', enSeance: false, prixMinimum: 1 }), jour + 1),
    ], jour + 2, sansAudit).etat;
    const vues = () => forets(etat).certifications.filter((c) => c.enInfraction);
    for (let mois = 0; mois < 11 && vues().length === 0; mois++) etat = attendre(etat, 30);
    expect(vues().length).toBeGreaterThan(0);
    expect(noms(etat, vues()[0].unite)).toEqual(expect.arrayContaining(['coupe_vendue', 'coupe_hors_certification']));
  }, 60_000);

  it('l’audit suspend un an une forêt en infraction, et laisse les autres', () => {
    expect(forets(dansLAnnee(certifier(depart))).certifications[0].suspendueLe).toBeNull();
    const enRegle = attendre(certifier(depart), 366, surveillee);
    expect(forets(enRegle).certifications[0].suspendueLe).toBeNull();
    const trouvee = attendre(enInfraction(certifier(depart)), 366, surveillee);
    expect(noms(trouvee, unite)).toContain('certification_suspendue');
    const { suspendueJusquAu } = partie.vueDeLaParcelle(trouvee, unite).certification!.engagement!;
    expect(suspendueJusquAu).toBe(forets(trouvee).certifications[0].suspendueLe! + 365);
    expect(partie.vueDeLaParcelle(attendre(trouvee, 370, surveillee), unite).certification!.engagement!.suspendueJusquAu).toBeNull();
  }, 60_000);

  it('arrêtée, elle va jusqu’à l’échéance ; vendue, elle s’arrête tout de suite', () => {
    const arretee = demander(certifier(depart), { type: 'arreter_la_certification', unite });
    expect(partie.refus(arretee, { type: 'arreter_la_certification', unite })).toBe('pas_certifiee');
    const finie = dansLAnnee(arretee);
    expect(forets(finie).certifications).toEqual([]);
    expect(noms(finie, unite)).toContain('certification_terminee');
    expect(forets(attendre(donner(certifier(depart), []), 1)).certifications).toEqual([]);
  }, 60_000);
});
