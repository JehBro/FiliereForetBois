// Le joueur fait expertiser une forêt, l'achète, puis y vend une coupe (U-0036, U-0018,
// D-0163, D-0224, D-0273, D-0302). Tests du développeur, sur un petit bassin.

import { beforeAll, describe, expect, it } from 'vitest';
import { avancer, type CommandeDatee, type EtatPartie } from '../../../noyau/src/ordonnanceur/ordonnanceur';
import type { EtatDeLaForet } from '../../../noyau/src/foret/module-croissance';
import { lireCommandeDeForet, type CommandeDeForet } from '../../../noyau/src/partie-assemblee/commandes-de-foret';
import { lireCommandeDePret, type CommandeDePret, type EtatDesEmprunts } from '../../../noyau/src/partie-assemblee/emprunts';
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
function demanderALaBanque(etat: EtatPartie, commande: CommandeDePret): EtatPartie {
  const datee: CommandeDatee = { ...commande, module: 'emprunts', id: 1, jourDeJeu: etat.jourCourant };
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

// Une forêt mûre facile d'accès, hors chêne : sa coupe trouve preneur.
const boisMur = (etat: EtatPartie) => partie.foretsAVendre(etat).find((f) => !f.essencePrincipale.startsWith('chene') && f.classe.min >= 40 && !f.exploitabilite.endsWith('difficile') && f.prixDemandeCentimes < 10_000_000)!;

// Achète au prix demandé, qu'un vendeur accepte toujours, et attend la signature.
function acheter(etat: EtatPartie, choix = choisir) {
  const { unite, prixDemandeCentimes: prix } = choix(etat);
  const promis = demander(etat, { type: 'faire_une_offre', unite, prix, pret: null });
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
    const refusee = demander(arrivee, { type: 'faire_une_offre', unite, prix: Math.round(prixDemandeCentimes / 3), pret: null });
    expect(partie.vueDeLaParcelle(refusee, unite).negociation).toMatchObject({ contrePropositionCentimes: null });
    expect(partie.refus(refusee, { type: 'faire_une_offre', unite, prix: prixDemandeCentimes, pret: null })).toBe('vendeur_a_relancer');
    expect(partie.refus(attendre(refusee, 7), { type: 'faire_une_offre', unite, prix: prixDemandeCentimes, pret: null })).toBeNull();
    const discutee = partie.vueDeLaParcelle(demander(arrivee, { type: 'faire_une_offre', unite, prix: Math.round(prixDemandeCentimes * 0.85), pret: null }), unite);
    if (discutee.negociation === null) expect(discutee.achat).not.toBeNull();
    else expect(discutee.negociation.contrePropositionCentimes ?? 0).toBeLessThan(prixDemandeCentimes);
  });

  it('on ne dépense pas plus que sa trésorerie, achats promis compris (U-0036)', () => {
    const { unite } = choisir(arrivee);
    const { disponibleCentimes } = partie.situationDuJoueur(arrivee);
    for (const prix of [disponibleCentimes, Number.MAX_SAFE_INTEGER]) expect(partie.refus(arrivee, { type: 'faire_une_offre', unite, prix, pret: null })).toBe('tresorerie_insuffisante');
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
      const promis = demander(etat, { type: 'faire_une_offre', unite, prix, pret: null });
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
    const { unite, signe } = acheter(arrivee, boisMur);
    const vente: CommandeDeForet = { type: 'vendre_une_coupe', unite, coupe: 'finale', enSeance: true, prixMinimum: 100_000 };
    expect(partie.refus(arrivee, vente)).toBe('pas_a_vous');
    expect(partie.refus(signe, vente)).toBeNull();
    const enVente = demander(signe, vente);
    expect(partie.vueDeLaParcelle(enVente, unite).enVente).toMatchObject({ enSeance: true });
    expect(partie.refus(enVente, vente)).toBe('deja_en_vente');
    const vendue = attendre(enVente, 300);
    const noms = partie.vueDeLaParcelle(vendue, unite).nouvelles.map((n) => n.nom);
    expect(noms).toContain('coupe_vendue');
    const ventes = (vendue.modules.marche as EtatDuMarche).ventes.filter((v) => v.vendeur === 'joueur');
    expect(ventes.reduce((s, v) => s + v.prix, 0)).toBeGreaterThanOrEqual(100_000);
    expect(partie.situationDuJoueur(vendue).objectifsAtteints).toEqual(['acheter_foret', 'commander_coupe', 'vendre_premiere_coupe']);
    comptesJustes(vendue);
  }, 60_000);

  it('une coupe finale attend son autorisation, et se vend sans connaître son bois', () => {
    const { unite, signe } = acheter(arrivee);
    const { coupes } = partie.vueDeLaParcelle(signe, unite);
    expect(coupes.find((c) => c.sorte === 'finale')).toMatchObject({ volumeM3: null, valeurCentimes: null, autorisationMois: 4 });
    const enVente = demander(signe, { type: 'vendre_une_coupe', unite, coupe: 'finale', enSeance: true, prixMinimum: 100_000 });
    expect(partie.vueDeLaParcelle(enVente, unite).enVente).toMatchObject({ enSeance: true, autorisee: false });
  });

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
  // Chaque annonce se juge au prix du bois du jour où elle paraît : le cours change ensuite.
  let etat = partie.nouvellePartie(42);
  const rapports: number[] = [];
  while (etat.jourCourant < ARRIVEE) {
    const avant = etat.jourCourant;
    etat = attendre(etat, 1);
    const duJour = (etat.modules.croissance as EtatDeLaForet).unites;
    const cours = (etat.modules.marche as EtatDuMarche).indices;
    for (const a of forets(etat).annonces.filter(({ depuis }) => depuis === avant)) {
      rapports.push(a.estimation / (valeurs.valeurDuBois(duJour[a.unite], a.unite, cours) + (duJour[a.unite].surfaceM2 / 10_000) * 100_000));
    }
  }
  expect(rapports.reduce((s, r) => s + r, 0) / rapports.length).toBeGreaterThanOrEqual(1);
  // Une jeune plantation ne se vend pas au prix du sol nu (D-0304 P6). L'écart dépend de
  // l'essence et du prix du bois du moment : replantée à perte, une essence peu payée vaut son sol.
  const jeunes = unites.flatMap((u, rang) => (u.peuplement.traitement === 'regulier' && u.peuplement.ageJours < 5 * 365 ? [{ u, rang }] : []));
  expect(jeunes.length).toBeGreaterThan(0);
  const parRapportAuSol = jeunes.map(({ u, rang }) => valeurs.valeurDeLaForet(u, rang, indices, 'A4') / ((u.surfaceM2 / 10_000) * 100_000));
  // Une plantation sans valeur vaut son sol, à l'arrondi de la machine près.
  expect(Math.min(...parRapportAuSol)).toBeGreaterThan(1 - 1e-9);
  expect(parRapportAuSol.reduce((s, r) => s + r, 0) / jeunes.length).toBeGreaterThan(1.2);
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
    expect(apres.emprunts.capaciteCentimes).toBe(Math.round(apres.patrimoine[0].valeurDeMarcheCentimes * 0.6));
    expect(partie.journalDuJoueur(signe).evenements.map((e) => e.nom)).toEqual(['foret_achetee', 'offre_acceptee']);
  });

  it('la courbe garde douze premiers du mois et finit aujourd\'hui', () => {
    const { courbe } = partie.finances(arrivee);
    expect(courbe).toHaveLength(13);
    expect(courbe.at(-1)!.jour).toBe(arrivee.jourCourant);
    expect(courbe.every((point) => point.tresorerieCentimes === courbe[0].tresorerieCentimes)).toBe(true);
  });

  it('un prêt se simule dans les durées permises seulement', () => {
    const pret = partie.simulerUnPret(arrivee, 5_000_000, 10)!;
    expect(pret.coutCentimes).toBe(pret.mensualiteCentimes * 120 - 5_000_000);
    expect(partie.simulerUnPret(arrivee, 5_000_000, 1)).toBeNull();
    expect(partie.simulerUnPret(arrivee, -1, 10)).toBeNull();
  });
});

describe('emprunter (U-0049, D-0064, D-0256, D-0309 P10)', () => {
  const banque = (etat: EtatPartie) => etat.modules.emprunts as EtatDesEmprunts;
  const dette = (etat: EtatPartie) => banque(etat).prets.reduce((s, x) => s + x.restantDu, banque(etat).impayeCentimes);
  const ruiner = (etat: EtatPartie) => avecEnCaisse(etat, 0);
  function avecEnCaisse(etat: EtatPartie, montant: number): EtatPartie {
    const economie = etat.modules.economie as { soldes: number[] };
    const rang = partie.monde().rangsDesComptes.get('joueur')!;
    return { ...etat, modules: { ...etat.modules, economie: { ...economie, soldes: economie.soldes.map((x, r) => (r === rang ? montant : x)) } } };
  }

  it('sans bien à donner en gage, pas de prêt ; avec une forêt, jusqu\'à 60 % de sa valeur', () => {
    const demande = { type: 'signer_un_pret', montant: 100_000, dureeAnnees: 10 } as const;
    expect(partie.refusDuPret(arrivee, demande)).toBe('plafond_emprunt_depasse');
    const { signe } = acheter(arrivee);
    const { capaciteCentimes } = partie.finances(signe).emprunts;
    expect(partie.refusDuPret(signe, { ...demande, montant: capaciteCentimes })).toBeNull();
    expect(partie.refusDuPret(signe, { ...demande, montant: capaciteCentimes + 1 })).toBe('plafond_emprunt_depasse');
    expect(partie.refusDuPret(signe, { ...demande, dureeAnnees: 16 })).toBe('pret_hors_bornes');
  });

  it('le prêt arrive en caisse, ne change pas la valeur nette, puis se rembourse chaque mois jusqu\'au dernier centime', () => {
    const { signe } = acheter(arrivee);
    const avant = partie.finances(signe);
    const endette = demanderALaBanque(signe, { type: 'signer_un_pret', montant: 1_000_000, dureeAnnees: 2 });
    const apres = partie.finances(endette);
    expect(apres.tresorerieCentimes).toBe(avant.tresorerieCentimes + 1_000_000);
    expect(apres.valeurNetteCentimes - apres.patrimoine[0].valeurDeMarcheCentimes).toBe(avant.valeurNetteCentimes - avant.patrimoine[0].valeurDeMarcheCentimes);
    expect(apres.aVenir.filter((a) => a.poste === 'echeance_de_pret')).toHaveLength(2);
    expect(dette(attendre(endette, 365))).toBeLessThan(1_000_000 * 0.52);
    const fini = attendre(endette, 2 * 365 + 31);
    expect(dette(fini)).toBe(0);
    expect(partie.journalDuJoueur(fini).evenements.map((e) => e.nom)).toContain('pret_rembourse');
    comptesJustes(fini);
  }, 60_000);

  it('un prêt sert à acheter une forêt plus chère que la caisse, gagé sur elle ; il n\'est versé qu\'à la signature', () => {
    const { unite, prixDemandeCentimes: prix } = choisir(arrivee);
    const pauvre = avecEnCaisse(arrivee, Math.round(prix / 2));
    const { pretMaximumCentimes } = partie.vueDeLaParcelle(pauvre, unite).aVendre!;
    expect(pretMaximumCentimes).toBe(Math.round(prix * 0.6));
    const offre = { type: 'faire_une_offre', unite, prix, pret: { montant: pretMaximumCentimes, dureeAnnees: 15 } } as const;
    expect(partie.refus(pauvre, { ...offre, pret: null })).toBe('tresorerie_insuffisante');
    expect(partie.refus(pauvre, { ...offre, pret: { montant: pretMaximumCentimes + 1, dureeAnnees: 15 } })).toBe('plafond_emprunt_depasse');
    const promis = demander(pauvre, offre);
    expect(banque(promis).prets).toEqual([]);
    const signe = attendre(promis, partie.vueDeLaParcelle(promis, unite).achat!.signatureLe - promis.jourCourant + 1);
    expect(partie.situationDuJoueur(signe).miennes).toEqual([unite]);
    expect(banque(signe).prets[0].montant).toBe(pretMaximumCentimes);
  }, 60_000);

  it('une échéance impayée : trente jours pour payer, puis la banque saisit la forêt et la met aux enchères ; le surplus reste au joueur', () => {
    const { unite, signe } = acheter(arrivee);
    const ruine = ruiner(demanderALaBanque(signe, { type: 'signer_un_pret', montant: 2_000_000, dureeAnnees: 2 }));
    const enDefaut = attendre(ruine, 32);
    expect(banque(enDefaut).impayeCentimes).toBeGreaterThan(0);
    expect(partie.finances(enDefaut).emprunts.saisieLe).not.toBeNull();
    expect(partie.refusDuPret(enDefaut, { type: 'choisir_la_saisie', unite })).toBeNull();
    expect(partie.refusDuPret(enDefaut, { type: 'signer_un_pret', montant: 100, dureeAnnees: 5 })).toBe('echeance_impayee');
    const saisie = attendre(enDefaut, 31);
    expect(forets(saisie).saisies).toEqual([unite]);
    expect(partie.refus(saisie, { type: 'vendre_une_coupe', unite, coupe: 'finale', enSeance: true, prixMinimum: 1 })).toBe('foret_saisie');
    // D-0316 P2 : quatre semaines d'enchères ; sans offre, la forêt va au marché, le temps qu'il faut.
    const { clotureLe } = forets(saisie).encheres.find((e) => e.unite === unite)!;
    expect(clotureLe).toBeGreaterThan(saisie.jourCourant);
    expect(clotureLe).toBeLessThanOrEqual(saisie.jourCourant + 28);
    const apresEncheres = attendre(saisie, clotureLe - saisie.jourCourant + 1);
    expect(forets(apresEncheres).encheres).toEqual([]);
    expect(forets(apresEncheres).saisies.length + forets(apresEncheres).ventes.filter((v) => v.unite === unite && v.vendeur === 'joueur').length).toBe(1);
    expect(forets(apresEncheres).sansOffre).toEqual(forets(apresEncheres).saisies);
    let vendue = apresEncheres;
    for (let mois = 0; mois < 48 && forets(vendue).saisies.length > 0; mois++) vendue = attendre(vendue, 30);
    expect(partie.situationDuJoueur(vendue).miennes).toEqual([]);
    expect(forets(vendue).ventes.find((v) => v.unite === unite && v.vendeur === 'joueur')!.prix).toBeGreaterThan(0);
    expect(dette(vendue) === 0 || partie.situationDuJoueur(vendue).tresorerieCentimes <= 0).toBe(true);
    expect(partie.finances(vendue).valeurNetteCentimes).toBe(partie.situationDuJoueur(vendue).tresorerieCentimes - dette(vendue));
  }, 110_000);

  it('l\'argent qui rentre à temps évite la saisie', () => {
    const { signe } = acheter(arrivee);
    const emprunteur = demanderALaBanque(signe, { type: 'signer_un_pret', montant: 2_000_000, dureeAnnees: 2 });
    const enDefaut = attendre(ruiner(emprunteur), 32);
    const renfloue = { ...enDefaut, modules: { ...enDefaut.modules, economie: signe.modules.economie } };
    expect(banque(attendre(renfloue, 1))).toMatchObject({ impayeCentimes: 0, saisieLe: null });
    expect(forets(attendre(renfloue, 35)).saisies).toEqual([]);
  });

  it('une demande de prêt illisible n\'atteint jamais la partie', () => {
    for (const recu of [null, { type: 'signer_un_pret', montant: 1.5, dureeAnnees: 3 }, { type: 'signer_un_pret', montant: -5, dureeAnnees: 3 }, { type: 'choisir_la_saisie' }]) expect(lireCommandeDePret(recu)).toBeNull();
  });
});

describe('le patrimoine (D-0308 P7, D-0309)', () => {
  it('une coupe vendue compte dans la valeur nette avant d\'être payée', () => {
    const { unite, signe } = acheter(arrivee, boisMur);
    const vendue = attendre(demander(signe, { type: 'vendre_une_coupe', unite, coupe: 'finale', enSeance: true, prixMinimum: 100_000 }), 300);
    const vue = partie.finances(vendue);
    expect(vue.creancesCentimes).toBeGreaterThan(0);
    expect(vue.valeurNetteCentimes).toBe(vue.tresorerieCentimes + vue.creancesCentimes + vue.patrimoine[0].valeurDeMarcheCentimes);
  }, 60_000);

  it('le score carbone et l\'estimation suivent ce que le joueur sait, pas le bois vrai (D-0302)', () => {
    const { unite, signe } = acheter(arrivee);
    const expertisee = attendre(demander(signe, { type: 'commander_une_expertise', unite }), 15);
    expect(partie.finances(expertisee).carboneTonnes).toBe(Math.round(partie.vueDeLaParcelle(expertisee, unite).expertise!.volumeM3));
    const vrai = ((signe.modules.croissance as EtatDeLaForet).unites[unite].peuplement.volumeParClasse.reduce((s, v) => s + v, 0) / 10_000) * partie.monde().unites[unite].surfaceM2 / 10_000;
    const { erreur } = forets(signe).achetees[unite];
    expect(erreur).not.toBe(1);
    expect(partie.finances(signe).carboneTonnes / (vrai * erreur)).toBeCloseTo(1, 1);
  });

  it('le prix minimum proposé vaut 70 % de l\'estimation (D-0308 P9)', () => {
    const { unite, signe } = acheter(arrivee);
    const coupes = partie.vueDeLaParcelle(attendre(demander(signe, { type: 'commander_une_expertise', unite }), 15), unite).coupes;
    expect(coupes.length).toBeGreaterThan(0);
    for (const c of coupes) expect(c.prixMinimumCentimes).toBe(Math.round((Math.max(0, c.valeurCentimes!) * 7) / 10));
  });
});

it('une demande illisible n\'atteint jamais la partie', () => {
  for (const recu of [null, {}, { type: 'faire_une_offre', unite: 1 }, { type: 'faire_une_offre', unite: 1, prix: 1.5 }, { type: 'faire_une_offre', unite: -1, prix: 10 }, { type: 'vendre_une_coupe', unite: 1, coupe: 'tout', enSeance: true, prixMinimum: 1 }]) {
    expect(lireCommandeDeForet(recu)).toBeNull();
  }
});
