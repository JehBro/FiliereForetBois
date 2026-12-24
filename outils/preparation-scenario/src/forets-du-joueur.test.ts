// Le joueur fait expertiser une forêt, l'achète, puis y vend une coupe (U-0036, U-0018,
// D-0163, D-0224, D-0273, D-0302). Tests du développeur, sur un petit bassin.

import { beforeAll, describe, expect, it } from 'vitest';
import { avancer, type CommandeDatee, type EtatPartie } from '../../../noyau/src/ordonnanceur/ordonnanceur';
import type { EtatDeLaForet } from '../../../noyau/src/foret/module-croissance';
import { lireCommandeDeForet, type CommandeDeForet } from '../../../noyau/src/partie-assemblee/commandes-de-foret';
import type { EtatDuMarche } from '../../../noyau/src/partie-assemblee/marche-du-bois';
import { assemblerLaPartie } from '../../../noyau/src/partie-assemblee/partie-assemblee';
import { proprietesActuelles, type EtatDesForets } from '../../../noyau/src/partie-assemblee/proprietes';
import { creerValeurDesForets } from '../../../noyau/src/partie-assemblee/valeur-des-forets';
import { PARAMETRES_DU_JEU } from '../../../tests/commun/parametres-du-jeu';
import { bassinDEssai, parametresComplets } from './bassin-d-essai';

const ARRIVEE = 365;
const P = parametresComplets(PARAMETRES_DU_JEU);
const bassin = bassinDEssai(PARAMETRES_DU_JEU, 'nouvelle_aquitaine', 10_000);
const partie = assemblerLaPartie(() => bassin, P);
const forets = (etat: EtatPartie) => etat.modules.forets as EtatDesForets;

const attendre = (etat: EtatPartie, jours: number) => avancer(partie.modules(), etat, [], etat.jourCourant + jours, P).etat;
function demander(etat: EtatPartie, commande: CommandeDeForet): EtatPartie {
  const datee: CommandeDatee = { ...commande, module: 'forets', id: 1, jourDeJeu: etat.jourCourant };
  return avancer(partie.modules(), etat, [datee], etat.jourCourant + 1, P).etat;
}
const comptesJustes = (etat: EtatPartie) => {
  const b = partie.bilanArgent(etat);
  const somme = (r: Record<string, number>) => Object.values(r).reduce((s, x) => s + x, 0);
  expect(somme(b.tresoreries) - somme(b.tresoreriesInitiales)).toBe(b.fluxExterieurs);
};

let arrivee: EtatPartie;
beforeAll(() => {
  arrivee = avancer(partie.modules(), partie.nouvellePartie(42), [], ARRIVEE, P).etat;
}, 120_000);

// La plus grande forêt à vendre que le joueur puisse payer, avec une coupe à y faire.
function choisir(etat: EtatPartie) {
  return partie.foretsAVendre(etat)
    .filter((f) => f.surfaceHa >= 4 && f.prixDemandeCentimes < 10_000_000 && f.exploitabilite !== 'tres_difficile' && f.classe.min >= 20)
    .sort((a, b) => b.surfaceHa - a.surfaceHa)[0];
}

// Achète au prix demandé, qu'un vendeur accepte toujours, et attend la signature.
function acheter(etat: EtatPartie) {
  const { unite, prixDemandeCentimes: prix } = choisir(etat);
  const promis = demander(etat, { type: 'faire_une_offre', unite, prix });
  const { signatureLe } = partie.vueDeLaParcelle(promis, unite).achat!;
  return { unite, prix, promis, signatureLe, signe: attendre(promis, signatureLe - promis.jourCourant + 1) };
}

describe('sans expertise (D-0302)', () => {
  it('on ne sait que ce qui se voit du chemin', () => {
    const { unite } = choisir(arrivee);
    const vue = partie.vueDeLaParcelle(arrivee, unite);
    expect(vue.expertise).toBeNull();
    expect(JSON.stringify(vue)).not.toMatch(/volume|diametre|valeurDuBois/i);
    expect(vue.classe.max! - vue.classe.min).toBeGreaterThan(0);
  });

  it('une expertise se paie, arrive après son délai, puis reste figée à sa date', () => {
    const { unite, surfaceHa } = choisir(arrivee);
    const avant = partie.situationDuJoueur(arrivee).tresorerieCentimes;
    const commandee = demander(arrivee, { type: 'commander_une_expertise', unite });
    expect(avant - partie.situationDuJoueur(commandee).tresorerieCentimes).toBe(40_000 + Math.round(4_000 * surfaceHa));
    expect(partie.refus(commandee, { type: 'commander_une_expertise', unite })).toBe('expertise_en_cours');
    const rendue = attendre(commandee, 15);
    const { expertise, prixDUneExpertiseCentimes } = partie.vueDeLaParcelle(rendue, unite);
    expect(expertise!.volumeM3).toBeGreaterThan(0);
    expect(expertise!.projection.map((x) => x.dansAns)).toEqual([0, 5, 10, 15, 20, 25]);
    expect(prixDUneExpertiseCentimes).toBe(40_000 + Math.round(1_500 * surfaceHa));
    const plusTard = partie.vueDeLaParcelle(attendre(rendue, 200), unite).expertise!;
    expect(plusTard.volumeM3).toBe(expertise!.volumeM3);
    expect(plusTard.ageJours).toBe(expertise!.ageJours + 200);
  });
});

it('l\'expert se trompe de 10 % en moyenne, autant en plus qu\'en moins (D-0205)', () => {
  const vus = Array.from({ length: 150 }, (_, k) => k * 7);
  const vrai = (etat: EtatPartie, rang: number) => (etat.modules.croissance as EtatDeLaForet).unites[rang].peuplement.volumeParClasse.reduce((s, v) => s + v, 0) / 10_000;
  const commandes = vus.map((unite, k): CommandeDatee => ({ type: 'commander_une_expertise', module: 'forets', unite, id: k + 1, jourDeJeu: ARRIVEE }));
  const rendues = avancer(partie.modules(), arrivee, commandes, ARRIVEE + 16, P).etat;
  const rapports = vus.flatMap((rang) => {
    const { expertise } = partie.vueDeLaParcelle(rendues, rang);
    return expertise === null || vrai(rendues, rang) < 10 ? [] : [expertise.volumeM3Ha / vrai(rendues, rang)];
  });
  expect(rapports.length).toBeGreaterThan(50);
  expect(rapports.reduce((s, r) => s + r, 0) / rapports.length).toBeCloseTo(1, 1);
  expect(Math.max(...rapports) - Math.min(...rapports)).toBeGreaterThan(0.2);
});

describe('le marché des forêts', () => {
  it('des propriétaires A1 et A2 mettent en vente ; leur forêt ne se coupe plus', () => {
    const { annonces } = forets(arrivee);
    expect(annonces.length).toBeGreaterThan(0);
    for (const a of annonces) expect(['A1', 'A2']).toContain(partie.monde().unites[a.unite].proprietaire.archetype);
    const enVente = new Set((arrivee.modules.marche as EtatDuMarche).lots.map((l) => l.unite));
    expect(annonces.some((a) => enVente.has(a.unite))).toBe(false);
  });

  it('une offre trop basse est refusée, une offre honnête reçoit une réponse chiffrée ou un accord', () => {
    const { unite, prixDemandeCentimes } = choisir(arrivee);
    const refusee = demander(arrivee, { type: 'faire_une_offre', unite, prix: Math.round(prixDemandeCentimes / 3) });
    expect(partie.vueDeLaParcelle(refusee, unite).negociation).toMatchObject({ contrePropositionCentimes: null });
    expect(partie.refus(refusee, { type: 'faire_une_offre', unite, prix: prixDemandeCentimes })).toBe('vendeur_a_relancer');
    expect(partie.refus(attendre(refusee, 7), { type: 'faire_une_offre', unite, prix: prixDemandeCentimes })).toBeNull();
    const discutee = partie.vueDeLaParcelle(demander(arrivee, { type: 'faire_une_offre', unite, prix: Math.round(prixDemandeCentimes * 0.85) }), unite);
    if (discutee.negociation === null) expect(discutee.achat).not.toBeNull();
    else expect(discutee.negociation.contrePropositionCentimes ?? 0).toBeLessThan(prixDemandeCentimes);
  });

  it('on ne dépense pas plus que sa trésorerie, achats promis compris (U-0036)', () => {
    const { unite } = choisir(arrivee);
    const { disponibleCentimes } = partie.situationDuJoueur(arrivee);
    for (const prix of [disponibleCentimes, Number.MAX_SAFE_INTEGER]) expect(partie.refus(arrivee, { type: 'faire_une_offre', unite, prix })).toBe('tresorerie_insuffisante');
    const { promis, prix } = acheter(arrivee);
    const apres = partie.situationDuJoueur(promis);
    expect(apres.tresorerieCentimes).toBe(disponibleCentimes);
    expect(apres.tresorerieCentimes - apres.disponibleCentimes).toBe(prix + Math.round(prix * 0.058) + Math.round(prix * 0.01));
  });

  it('la forêt change de main à la signature, avec ses frais et son impôt', () => {
    const { unite, prix, promis, signatureLe, signe } = acheter(arrivee);
    expect(signatureLe - promis.jourCourant).toBeGreaterThanOrEqual(59);
    expect(partie.situationDuJoueur(promis).miennes).toEqual([]);
    expect(partie.situationDuJoueur(signe).miennes).toEqual([unite]);
    expect(partie.situationDuJoueur(signe).objectifsAtteints).toEqual(['acheter_foret']);
    expect(partie.situationDuJoueur(promis).tresorerieCentimes - partie.situationDuJoueur(signe).tresorerieCentimes).toBe(prix + Math.round(prix * 0.058) + Math.round(prix * 0.01));
    const actuelles = proprietesActuelles(partie.monde(), forets(signe));
    expect(actuelles.de(unite).id).toBe('joueur');
    expect(actuelles.proprietaires.reduce((s, pr) => s + pr.unites.length, 0)).toBe(partie.monde().unites.length);
    expect(partie.vueDeLaParcelle(signe, unite)).toMatchObject({ proprietaire: 'moi', aVendre: null });
    const unMoisPlusTard = attendre(signe, 31);
    expect(partie.situationDuJoueur(unMoisPlusTard).tresorerieCentimes).toBeLessThan(partie.situationDuJoueur(signe).tresorerieCentimes);
    comptesJustes(unMoisPlusTard);
  });

  it('sous 4 ha, des titulaires d\'un droit de priorité prennent une partie des ventes (D-0163 J1)', () => {
    const { disponibleCentimes } = partie.situationDuJoueur(arrivee);
    // Plusieurs dates : un petit bassin n'a que quelques petites forêts à vendre à la fois.
    const petites = [0, 31, 62, 93, 124].flatMap((attente) => {
      const etat = attendre(arrivee, attente);
      return partie.foretsAVendre(etat).filter((f) => f.surfaceHa < 4 && f.prixDemandeCentimes < disponibleCentimes * 0.9).map((f) => ({ etat, ...f }));
    });
    const preemptees = petites.flatMap(({ etat, unite, prixDemandeCentimes: prix }) => {
      const promis = demander(etat, { type: 'faire_une_offre', unite, prix });
      return forets(promis).promesses.find((v) => v.acheteur === 'joueur')!.priorite === null ? [] : [{ promis, unite }];
    });
    expect(preemptees.length).toBeGreaterThan(0);
    expect(preemptees.length).toBeLessThan(petites.length / 2);
    const { promis, unite } = preemptees[0];
    const apres = attendre(promis, 100);
    expect(partie.situationDuJoueur(apres)).toMatchObject({ miennes: [], disponibleCentimes: partie.situationDuJoueur(arrivee).tresorerieCentimes });
    expect(partie.vueDeLaParcelle(apres, unite).nouvelles.at(-1)?.nom).toBe('priorite_exercee');
    comptesJustes(apres);
  }, 60_000);
});

describe('vendre une coupe chez soi (U-0018)', () => {
  it('chez un autre, c\'est refusé ; chez soi, la coupe se vend à une scierie et se paie en quatre fois', () => {
    const { unite, signe } = acheter(arrivee);
    const vente: CommandeDeForet = { type: 'vendre_une_coupe', unite, coupe: 'finale', enSeance: true, prixMinimum: 100_000 };
    expect(partie.refus(arrivee, vente)).toBe('pas_a_vous');
    expect(partie.refus(signe, vente)).toBeNull();
    const { coupes } = partie.vueDeLaParcelle(signe, unite);
    expect(coupes.find((c) => c.sorte === 'finale')).toMatchObject({ volumeM3: null, valeurCentimes: null, autorisationMois: 4 });

    const enVente = demander(signe, vente);
    expect(partie.vueDeLaParcelle(enVente, unite).enVente).toMatchObject({ enSeance: true, autorisee: false });
    expect(partie.refus(enVente, vente)).toBe('deja_en_vente');
    const vendue = attendre(enVente, 300);
    const noms = partie.vueDeLaParcelle(vendue, unite).nouvelles.map((n) => n.nom);
    expect(noms).toContain('coupe_vendue');
    const ventes = (vendue.modules.marche as EtatDuMarche).ventes.filter((v) => v.vendeur === 'joueur');
    expect(ventes.reduce((s, v) => s + v.prix, 0)).toBeGreaterThanOrEqual(100_000);
    expect(partie.situationDuJoueur(vendue).objectifsAtteints).toEqual(['acheter_foret', 'vendre_premiere_coupe']);
    comptesJustes(vendue);
  }, 60_000);

  it('un prix minimum trop haut laisse la coupe invendue ; elle peut aussi se retirer', () => {
    const { unite, signe } = acheter(arrivee);
    const enVente = demander(signe, { type: 'vendre_une_coupe', unite, coupe: 'finale', enSeance: false, prixMinimum: 10_000_000_000 });
    const retiree = demander(enVente, { type: 'retirer_la_coupe', unite });
    expect(partie.vueDeLaParcelle(retiree, unite).enVente).toBeNull();
    // La réponse à la demande d'autorisation arrive après le retrait : elle ne gêne rien.
    expect(() => attendre(retiree, 130)).not.toThrow();
    expect(partie.vueDeLaParcelle(attendre(enVente, 300), unite).nouvelles.some((n) => n.nom === 'coupe_vendue')).toBe(false);
  }, 60_000);
});

it('des bots achètent des forêts ; une annonce part au bout de douze mois (D-0304 P7)', () => {
  const plusTard = attendre(arrivee, 365);
  const { ventes, annonces, acquises } = forets(plusTard);
  const investisseurs = ventes.filter((v) => partie.monde().proprietaires.find((pr) => pr.id === v.acheteur)?.archetype === 'A4');
  expect(investisseurs.length).toBeGreaterThan(0);
  for (const { unite, acheteur } of investisseurs) expect(acquises[unite]).toBe(acheteur);
  expect(annonces.every((a) => plusTard.jourCourant - a.depuis <= 365 + 31)).toBe(true);
  expect(partie.situationDuJoueur(plusTard)).toMatchObject({ miennes: [], achats: [] });
  comptesJustes(plusTard);
}, 60_000);

it('une forêt se paie au moins son bois et son sol, à l\'erreur du vendeur près (D-0303)', () => {
  const { unites } = arrivee.modules.croissance as EtatDeLaForet;
  const valeurs = creerValeurDesForets(partie.monde, P);
  const { indices } = arrivee.modules.marche as EtatDuMarche;
  const rapports = forets(arrivee).annonces.map((a) => a.estimation / (valeurs.valeurDuBois(unites[a.unite], a.unite, indices) + (unites[a.unite].surfaceM2 / 10_000) * 100_000));
  expect(rapports.reduce((s, r) => s + r, 0) / rapports.length).toBeGreaterThanOrEqual(1);
  // Une jeune plantation vaut plus que son sol (D-0304 P6).
  const jeune = unites.findIndex((u) => u.peuplement.traitement === 'regulier' && u.peuplement.ageJours < 5 * 365);
  const nue = unites[jeune];
  expect(valeurs.valeurDeLaForet(nue, jeune, indices, 'A4')).toBeGreaterThan((nue.surfaceM2 / 10_000) * 100_000 * 1.2);
});

describe('le journal et les finances du joueur (D-0268 à D-0270)', () => {
  const total = (m: { mouvements: { montantCentimes: number }[] }[]) => m.flatMap((x) => x.mouvements).reduce((s, x) => s + x.montantCentimes, 0);

  it('un achat se lit dans les paiements à venir, puis dans le mois, le patrimoine et le journal', () => {
    const { unite, prix, promis, signe, signatureLe } = acheter(arrivee);
    const promise = partie.finances(promis);
    if (signatureLe <= promis.jourCourant + 60) expect(promise.aVenir.map((a) => a.poste)).toEqual(['achat_de_foret', 'frais_d_achat']);
    expect(promise.patrimoine).toEqual([]);

    const apres = partie.finances(signe);
    expect(total(apres.mois)).toBe(apres.tresorerieCentimes - partie.situationDuJoueur(arrivee).tresorerieCentimes);
    expect(apres.patrimoine).toMatchObject([{ unite, prixDAchatCentimes: prix, valeurComptableCentimes: prix }]);
    expect(apres.valeurNetteCentimes).toBe(apres.tresorerieCentimes + apres.patrimoine[0].valeurDeMarcheCentimes);
    // D-0131 point 5 : la moyenne ne compte que les forêts de la même catégorie, dont celle-ci.
    const pareilles = forets(signe).ventes.filter((v) => v.categorie === forets(signe).ventes.find((x) => x.unite === unite)!.categorie);
    const surface = (u: number) => partie.monde().unites[u].surfaceM2;
    const moyenneParM2 = pareilles.reduce((s, v) => s + v.prix / surface(v.unite), 0) / pareilles.length;
    expect(apres.patrimoine[0].valeurDeMarcheCentimes / (moyenneParM2 * surface(unite))).toBeCloseTo(1, 4);
    expect(apres.emprunts.plafondCentimes).toBe(Math.round(apres.patrimoine[0].valeurDeMarcheCentimes * 0.6));
    expect(partie.journalDuJoueur(signe).evenements.map((e) => e.nom)).toEqual(['foret_achetee', 'offre_acceptee']);
  });

  it('la courbe garde douze premiers du mois et finit aujourd\'hui', () => {
    const { courbe } = partie.finances(arrivee);
    expect(courbe).toHaveLength(13);
    expect(courbe.at(-1)!.jour).toBe(arrivee.jourCourant);
    expect(courbe.every((point) => point.tresorerieCentimes === courbe[0].tresorerieCentimes)).toBe(true);
  });

  it('un prêt se simule dans les durées permises seulement', () => {
    const pret = partie.simulerUnPret(5_000_000, 10)!;
    expect(pret.coutCentimes).toBe(pret.mensualiteCentimes * 120 - 5_000_000);
    expect(partie.simulerUnPret(5_000_000, 1)).toBeNull();
    expect(partie.simulerUnPret(-1, 10)).toBeNull();
  });
});

it('une demande illisible n\'atteint jamais la partie', () => {
  for (const recu of [null, {}, { type: 'faire_une_offre', unite: 1 }, { type: 'faire_une_offre', unite: 1, prix: 1.5 }, { type: 'faire_une_offre', unite: -1, prix: 10 }, { type: 'vendre_une_coupe', unite: 1, coupe: 'tout', enSeance: true, prixMinimum: 1 }]) {
    expect(lireCommandeDeForet(recu)).toBeNull();
  }
});
