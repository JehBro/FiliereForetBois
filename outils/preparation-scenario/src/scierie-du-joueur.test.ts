// Le joueur achète une petite scierie avec un prêt et la fait tourner (U-0036, U-0099, D-0256,
// D-0257, D-0271), et le filet de relance (U-0041). Tests du développeur, sur un petit bassin.

import { beforeAll, describe, expect, it } from 'vitest';
import { avancer, type CommandeDatee, type EtatPartie } from '../../../noyau/src/ordonnanceur/ordonnanceur';
import type { EtatDesEmprunts } from '../../../noyau/src/partie-assemblee/emprunts';
import type { EtatDeLaScierieDuJoueur, EtatDuParc } from '../../../noyau/src/partie-assemblee/exploitants';
import { creerExterieurDuBassin } from '../../../noyau/src/partie-assemblee/exterieur-du-bassin';
import { versM3 } from '../../../noyau/src/foret/grandeurs';
import { assemblerLaPartie } from '../../../noyau/src/partie-assemblee/partie-assemblee';
import { lireCommandeDeScierie, type CommandeDeScierie } from '../../../noyau/src/partie-assemblee/scierie-du-joueur';
import type { EtatDesBots } from '../../../noyau/src/partie-assemblee/bots';
import type { EtatDesScieries } from '../../../noyau/src/partie-assemblee/sciage';
import type { EtatDeLExploitation } from '../../../noyau/src/partie-assemblee/chantiers';
import type { EtatDuMarche } from '../../../noyau/src/partie-assemblee/marche-du-bois';
import type { EtatDesStocks } from '../../../noyau/src/partie-assemblee/stocks-et-transport';
import { PARAMETRES_DU_JEU } from '../../../tests/commun/parametres-du-jeu';
import { bassinDEssai, parametresComplets } from './bassin-d-essai';

const ARRIVEE = 365;
// Un million d'euros : avec le vrai crédit de départ, bien des scieries sont hors de portée (R-39).
const CREDIT_INITIAL = 100_000_000;
const complets = parametresComplets(PARAMETRES_DU_JEU);
const P = { ...complets, valeurs: { ...complets.valeurs, credit_initial: CREDIT_INITIAL / 100 } };
const bassin = bassinDEssai(PARAMETRES_DU_JEU, 'nouvelle_aquitaine', 25_000);
const partie = assemblerLaPartie(() => bassin, P);

const attendre = (etat: EtatPartie, jours: number) => avancer(partie.modules(), etat, [], etat.jourCourant + jours, P).etat;
const demander = (etat: EtatPartie, module: string, commande: Record<string, unknown> & { type: string }) =>
  avancer(partie.modules(), etat, [{ ...commande, module, id: 1, acteur: 'joueur', jourDeJeu: etat.jourCourant } as CommandeDatee], etat.jourCourant + 1, P).etat;
const caisse = (etat: EtatPartie) => partie.situationDuJoueur(etat).tresorerieCentimes;
const mouvement = (etat: EtatPartie, poste: string) => partie.finances(etat).mois[0].mouvements.find((m) => m.poste === poste)?.montantCentimes;
const suivi = (etat: EtatPartie) => etat.modules.scierie_du_joueur as EtatDeLaScierieDuJoueur;
const noms = (etat: EtatPartie) => partie.journalDuJoueur(etat).evenements.map((e) => e.nom);
const enCaisse = (etat: EtatPartie, montant: number, acteur = 'joueur'): EtatPartie => {
  const economie = etat.modules.economie as { soldes: number[] };
  const rang = partie.monde().rangsDesComptes.get(acteur)!;
  return { ...etat, modules: { ...etat.modules, economie: { ...economie, soldes: economie.soldes.map((x, r) => (r === rang ? montant : x)) } } };
};
function aucunBoisPerdu(etat: EtatPartie) {
  const b = partie.bilanMatiere(etat);
  expect(b.stockInitial + b.abattu + b.entre).toBe(b.enStock + b.consomme + b.sorti + b.perdu);
}
function ecartDesComptes(etat: EtatPartie): number {
  const a = partie.bilanArgent(etat);
  const somme = (r: Record<string, number>) => Object.values(r).reduce((s, x) => s + x, 0);
  return somme(a.tresoreries) - somme(a.tresoreriesInitiales) - a.fluxExterieurs;
}
function rienNeSePerd(etat: EtatPartie) {
  aucunBoisPerdu(etat);
  expect(ecartDesComptes(etat)).toBe(0);
}

// Avec cette graine, la première scierie a une ligne de moins de dix ans ; la seconde est amortie.
const [JEUNE, VIEILLE] = [0, 1];
const LIGNE_DE_LA_VIEILLE = partie.monde().scieries[VIEILLE].ligne;
function offre(etat: EtatPartie, scieurDeDepart = true, choisie = JEUNE): CommandeDeScierie {
  const { rang, aVendre } = partie.scieriesDuBassin(etat)[choisie];
  const { prixDemandeCentimes: prix, pretMaximumCentimes: montant } = aVendre!;
  return { type: 'offrir_pour_une_scierie', scierie: rang, prix, pret: montant === 0 ? null : { montant, dureeAnnees: 15 }, credit: false, scieurDeDepart };
}
const acheter = (etat: EtatPartie, scieurDeDepart = true) => demander(etat, 'scierie_du_joueur', { ...offre(etat, scieurDeDepart) });

let arrivee: EtatPartie;
let scieur: EtatPartie;
let unAnPlusTard: EtatPartie;
beforeAll(() => {
  arrivee = avancer(partie.modules(), partie.nouvellePartie(2), [], ARRIVEE, P).etat;
  scieur = acheter(arrivee);
  unAnPlusTard = attendre(scieur, 365);
}, 120_000);

describe('acheter une petite scierie (D-0256)', () => {
  it('la banque prête 60 % du prix, gagés sur elle ; sans argent ni prêt, l\'offre est refusée', () => {
    const demande = offre(arrivee);
    const sansArgent = enCaisse(arrivee, demande.prix - 100);
    expect(partie.refusDeScierie(sansArgent, { ...demande, pret: null })).toBe('tresorerie_insuffisante');
    expect(partie.refusDeScierie(sansArgent, demande)).toBeNull();
    expect(demande.pret!.montant).toBe(Math.floor((demande.prix * 0.6) / 100) * 100);
    expect(partie.refusDeScierie(arrivee, demande)).toBeNull();
    expect(partie.refusDeScierie(arrivee, { ...demande, pret: { montant: demande.pret!.montant + 100, dureeAnnees: 15 } })).toBe('plafond_emprunt_depasse');
    expect(partie.refusDeScierie(arrivee, { ...demande, scierie: 99 })).toBe('scierie_inconnue');
  });

  it('le prix demandé le premier jour : lignes, séchoirs, bâtiments et terrain, rien de plus (D-0320 P5, D-0352 P1)', () => {
    const [jeune, vieille] = partie.scieriesDuBassin(arrivee);
    const neuf = 40_000_000;
    expect(jeune.ageDeLaLigneAnnees).toBeLessThan(10);
    const attendue = (age: number, ageDuSite: number) => neuf * (0.6 * Math.max(0, 1 - age / 10) + 0.3 * Math.max(0, 1 - ageDuSite / 30) + 0.1);
    const { sitesBatisLe } = arrivee.modules.parc_des_scieries as EtatDuParc;
    const sechoir = 30_000_000; // il s'amortit sur dix ans, comme la ligne
    for (const { rang, ageDeLaLigneAnnees, cellulesDeSechoir, aVendre } of [jeune, vieille]) {
      const { valeurComptableCentimes: comptable, prixDemandeCentimes: prix } = aVendre!;
      const ageDuSite = (ARRIVEE - sitesBatisLe[rang]) / 365;
      expect(ageDuSite).toBeGreaterThanOrEqual(ageDeLaLigneAnnees);
      expect(Math.abs(comptable - attendue(ageDeLaLigneAnnees, ageDuSite) - cellulesDeSechoir * sechoir * Math.max(0, 1 - ageDeLaLigneAnnees / 10))).toBeLessThanOrEqual(1);
      expect(prix - comptable).toBeGreaterThanOrEqual(0);
      expect(prix - comptable).toBeLessThanOrEqual(100);
    }
    expect(vieille.ageDeLaLigneAnnees).toBeGreaterThan(10);
    expect(vieille.capaciteM3ParJour).toBeLessThan(jeune.capaciteM3ParJour);
  });

  it('le vendeur refuse moins que son estimation, et demande plus entre les deux', () => {
    const demande = offre(arrivee);
    const refusee = demander(arrivee, 'scierie_du_joueur', { ...demande, prix: Math.round(demande.prix * 0.7), pret: null });
    expect(noms(refusee)[0]).toBe('offre_refusee');
    expect(partie.refusDeScierie(refusee, demande)).toBe('vendeur_a_relancer');
    const discutee = demander(arrivee, 'scierie_du_joueur', { ...demande, prix: Math.round(demande.prix * 0.94), pret: null });
    expect(noms(discutee)[0]).toBe('contre_proposition');
    expect(suivi(discutee).possedees).toEqual([]);
    expect(caisse(discutee)).toBe(caisse(arrivee));
  });

  it('le joueur paie, doit son prêt, et le scieur du départ reçoit deux mois d\'achats de bois', () => {
    const { prix, pret, scierie } = offre(arrivee);
    const sansAide = acheter(arrivee, false);
    // Le jour de l'arrivée est un premier du mois : l'entretien et les salaires sont dus aussitôt.
    const { mouvements } = partie.finances(sansAide).mois[0];
    expect(mouvements).toEqual(expect.arrayContaining([
      { poste: 'achat_de_scierie', montantCentimes: -prix },
      { poste: 'pret_recu', montantCentimes: pret!.montant },
      { poste: 'entretien', montantCentimes: -partie.mesScieries(sansAide)[0].reglages.entretienMensuelCentimes },
      { poste: 'salaires', montantCentimes: -partie.mesScieries(sansAide)[0].reglages.salairesMensuelsCentimes },
    ]));
    expect(mouvements.map((m) => m.poste)).not.toContain('aide_au_depart');
    expect(caisse(sansAide)).toBe(CREDIT_INITIAL + mouvements.reduce((s, m) => s + m.montantCentimes, 0));
    const { ventes } = arrivee.modules.marche as EtatDuMarche;
    const achats = ventes.filter((v) => v.acheteur === `scierie-${scierie + 1}`).reduce((s, v) => s + v.prix, 0);
    expect(mouvement(scieur, 'aide_au_depart')).toBeCloseTo(achats / 6, -1);
    expect(partie.refusDeScierie(scieur, offre(arrivee))).toBe('deja_la_votre');
    expect(partie.mesScieries(scieur)[0]).toMatchObject({ rang: scierie });
    // Le vendeur est parti avec son bois : tout ce que le joueur a, il l'a acheté depuis.
    const auJoueur = (scieur.modules.stocks as EtatDesStocks).lots.filter((l) => l.proprietaire === 'joueur');
    expect(auJoueur.every((l) => l.jourAbattage >= ARRIVEE)).toBe(true);
  });
});

describe('la faire tourner (D-0271)', () => {
  it('sans rien régler, elle achète, scie et vend ; le vendeur est parti avec son bois', () => {
    const { mois, flux } = partie.mesScieries(unAnPlusTard)[0];
    expect((unAnPlusTard.modules.stocks as EtatDesStocks).sorti).toBeGreaterThan(0);
    expect((unAnPlusTard.modules.marche as EtatDuMarche).ventes.some((v) => v.acheteur === 'joueur')).toBe(true);
    const scie = mois.reduce((s, m) => s + m.scieM3, 0);
    expect(scie).toBeGreaterThan(0);
    expect(flux.sciage!.scieM3).toBeLessThanOrEqual(flux.sciage!.prevuM3);
    rienNeSePerd(unAnPlusTard);
  });

  it('le coût de revient additionne bois, sciage, salaires et entretien, connexes déduits', () => {
    const plein = partie.mesScieries(unAnPlusTard)[0].mois.find((m) => m.sciagesM3 > 50)!;
    const { bois, transformation, salaires, entretien, connexes, total } = plein.coutM3Centimes!;
    expect(Math.min(bois, transformation, salaires, entretien, connexes)).toBeGreaterThan(0);
    expect(total).toBe(bois + transformation + salaires + entretien - connexes);
    expect(plein.prixDeVenteM3Centimes).toBeGreaterThan(0);
  });

  it('acheter du bois ne change pas la valeur nette ce jour-là', () => {
    let etat = scieur;
    for (let jour = 0; jour < 180; jour++) {
      const suivant = attendre(etat, 1);
      const nouvelles = (nom: string) => noms(suivant).filter((n) => n === nom).length - noms(etat).filter((n) => n === nom).length;
      // La pénalité d'un contrat mal livré, elle, enrichit vraiment la scierie.
      if (nouvelles('bois_achete') > 0 && nouvelles('contrat_mal_livre') === 0) {
        // Le sciage du jour, lui, rapporte jusqu'à quelques milliers d'euros ; les achats en valent bien plus.
        expect(Math.abs(partie.valeurNette(suivant) - partie.valeurNette(etat))).toBeLessThan(1_500_000);
        return;
      }
      etat = suivant;
    }
    throw new Error('aucun achat en six mois');
  }, 60_000);

  it('même avec peu d\'argent, elle n\'achète pas plus de bois qu\'elle ne peut en payer', () => {
    const { prix, pret } = offre(arrivee, false);
    let etat = acheter(enCaisse(arrivee, prix - pret!.montant + 10_000_000), false);
    const achats = () => (etat.modules.marche as EtatDuMarche).ventes.filter((v) => v.acheteur === 'joueur').length;
    for (let jour = 0; jour < 180; jour++) {
      const avant = achats();
      etat = attendre(etat, 1);
      if (achats() === avant) continue;
      const { tresorerieCentimes, creancesCentimes, boisAPayerCentimes } = partie.finances(etat);
      expect(boisAPayerCentimes).toBeLessThanOrEqual(tresorerieCentimes + creancesCentimes);
    }
    expect(achats()).toBeGreaterThan(0);
  });

  it('la consigne C2 n\'achète que le bois demandé, et bien moins si le prix fixé est dérisoire', () => {
    const regler = (prixMaximalCentimesM3: number) => demander(scieur, 'consignes', {
      type: 'regler_consigne',
      consigne: { code: 'C2', active: true, parametres: { lignes: ['30', '35', '40', '45', '50'].map((classe) => ({ essence: 'pin_maritime', classe, volumeM3ParSemaine: 40, prixMaximalCentimesM3 })) } },
    });
    const achats = (etat: EtatPartie) => (etat.modules.marche as EtatDuMarche).ventes.filter((v) => v.acheteur === 'joueur' && v.jour > ARRIVEE);
    const servi = attendre(regler(12_000), 200);
    // À un euro le m³, seuls passent des lots faits surtout de bois d'industrie, payé son prix.
    expect(achats(attendre(regler(100), 200)).length).toBeLessThan(achats(servi).length / 2);
    const croissance = arrivee.modules.croissance as { unites: { essences: { essence: string }[] }[] };
    for (const { unite } of achats(servi)) expect(croissance.unites[unite].essences.map((e) => e.essence)).toContain('pin_maritime');
    rienNeSePerd(servi);
  }, 60_000);

  it('en défaut de paiement, la banque prend la scierie, l\'enchère dure quatre semaines, puis elle se rembourse (D-0315)', () => {
    let etat = attendre(enCaisse(scieur, -50_000_000), 32);
    while (!noms(etat).includes('scierie_saisie')) etat = attendre(etat, 1);
    expect(suivi(etat).possedees).toHaveLength(1);
    expect(partie.mesScieries(etat)[0].saisieVendueLe).toBe(etat.jourCourant - 1 + 28);
    const achats = (e: EtatPartie) => (e.modules.marche as EtatDuMarche).ventes.filter((v) => v.acheteur === 'joueur').length;
    const vendue = attendre(etat, 28);
    expect(achats(vendue)).toBe(achats(etat));
    expect(suivi(vendue).possedees).toEqual([]);
    expect(noms(vendue)).toContain('scierie_saisie_vendue');
    expect(partie.mesScieries(vendue)).toEqual([]);
    aucunBoisPerdu(vendue);
    // Son ancien exploitant la fait tourner de nouveau.
    expect(partie.scieriesDuBassin(attendre(vendue, 200))[JEUNE].fermee).toBe(false);
  }, 60_000);

  it('une offre illisible n\'atteint jamais la partie', () => {
    for (const recu of [null, {}, { type: 'offrir_pour_une_scierie', scierie: 0 }, { type: 'offrir_pour_une_scierie', scierie: 0, prix: -1 }, { type: 'encherir_pour_une_scierie', scierie: 0, prix: 0 }, { type: 'offrir_pour_une_scierie', scierie: 0, prix: 5, pret: {} }]) expect(lireCommandeDeScierie(recu, false)).toBeNull();
    expect(lireCommandeDeScierie({ type: 'offrir_pour_une_scierie', scierie: 0, prix: 5, scieurDeDepart: true }, false)).toMatchObject({ scieurDeDepart: false, credit: false });
  });
});

describe('le crédit de trésorerie (D-0314 P1)', () => {
  it('deux mois d\'achats de bois de cette scierie, en plus du prêt, rendus en douze échéances', () => {
    const demande = offre(arrivee, false);
    const { achatsDeBoisMensuelsCentimes, creditDeTresorerie } = partie.scieriesDuBassin(arrivee)[JEUNE].aVendre!;
    expect(creditDeTresorerie).toEqual({ montantCentimes: achatsDeBoisMensuelsCentimes * 2, mois: 12 });
    const avec = demander(arrivee, 'scierie_du_joueur', { ...demande, credit: true });
    expect(mouvement(avec, 'pret_recu')).toBe(demande.pret!.montant + creditDeTresorerie.montantCentimes);
    expect(partie.finances(avec).emprunts.prets.map((x) => x.nature)).toEqual(['pret', 'credit_de_tresorerie']);
    const natures = (etat: EtatPartie) => partie.finances(etat).emprunts.prets.map((x) => x.nature);
    expect(natures(attendre(enCaisse(avec, 100_000_000), 330))).toContain('credit_de_tresorerie');
    expect(natures(attendre(enCaisse(avec, 100_000_000), 396))).toEqual(['pret']);
  }, 60_000);
});

describe('remplacer la ligne de sa scierie (U-0070)', () => {
  const RICHE = 10_000_000_000;
  let ancienne: EtatPartie;
  let neuve: EtatPartie;
  beforeAll(() => {
    ancienne = demander(enCaisse(arrivee, RICHE), 'scierie_du_joueur', { ...offre(arrivee, false, VIEILLE), pret: null });
    neuve = demander(ancienne, 'parc_des_scieries', { type: 'remplacer_la_ligne', scierie: VIEILLE, ligne: LIGNE_DE_LA_VIEILLE, pret: null });
  }, 60_000);

  it('une ligne de la même taille, payée au prix neuf ; elle scie plus et coûte moins d’entretien', () => {
    const [avant] = partie.mesScieries(ancienne);
    const [apres] = partie.mesScieries(neuve);
    expect(mouvement(neuve, 'achat_de_ligne')).toBe(-avant.lignesNeuves[0].prixCentimes);
    expect(noms(neuve)).toContain('ligne_remplacee');
    expect(apres.ageDeLaLigneAnnees).toBeLessThan(0.01);
    expect(apres.ligne).toBe(avant.ligne);
    expect(apres.reglages.capaciteM3ParJour).toBeGreaterThan(avant.reglages.capaciteM3ParJour);
    expect(apres.reglages.capaciteM3ParJour).toBeCloseTo(avant.lignesNeuves[0].capaciteM3ParJour, 0);
    expect(apres.reglages.entretienMensuelCentimes).toBe(avant.lignesNeuves[0].entretienMensuelCentimes);
    // La vieille ligne était amortie : la scierie vaut une ligne neuve de plus dans les comptes.
    expect(Math.abs(apres.valeurComptableCentimes - avant.valeurComptableCentimes - avant.lignesNeuves[0].prixCentimes)).toBeLessThan(avant.lignesNeuves[0].prixCentimes / 100); // constante d'essai : un jour d'usure
    // L'argent donné pour l'essai reste le seul écart.
    const plusTard = attendre(neuve, 200);
    aucunBoisPerdu(plusTard);
    expect(ecartDesComptes(plusTard)).toBe(ecartDesComptes(ancienne));
  }, 60_000);

  it('seulement chez lui, et s’il peut la payer ; la banque prête une part du prix', () => {
    const demande = { type: 'remplacer_la_ligne', scierie: VIEILLE, ligne: LIGNE_DE_LA_VIEILLE, pret: null } as const;
    expect(partie.refusDeScierie(ancienne, { ...demande, scierie: JEUNE })).toBe('pas_votre_scierie');
    const { prixCentimes, pretMaximumCentimes: montant } = partie.mesScieries(enCaisse(ancienne, 0))[0].lignesNeuves[0];
    expect(partie.refusDeScierie(enCaisse(ancienne, 0), demande)).toBe('tresorerie_insuffisante');
    expect(montant).toBeGreaterThan(0);
    const aCredit = { ...demande, pret: { montant, dureeAnnees: 10 } };
    expect(partie.refusDeScierie(enCaisse(ancienne, 2 * prixCentimes), aCredit)).toBeNull();
    const signee = demander(enCaisse(ancienne, 2 * prixCentimes), 'parc_des_scieries', aCredit);
    expect(partie.finances(signee).emprunts.prets.map((x) => x.montantCentimes ?? montant)).toContain(montant);
  });

  it('se lit dans la commande reçue', () => {
    expect(lireCommandeDeScierie({ type: 'remplacer_la_ligne', scierie: 1, ligne: 'moyenne', prix: 3 }, false)).toEqual({ type: 'remplacer_la_ligne', scierie: 1, ligne: 'moyenne', pret: null });
    expect(lireCommandeDeScierie({ type: 'remplacer_la_ligne', scierie: 1, ligne: 'geante' }, false)).toBeNull();
    expect(lireCommandeDeScierie({ type: 'remplacer_la_ligne', scierie: 'x', ligne: 'moyenne' }, false)).toBeNull();
  });
});

describe('les scieries qui changent de main ou ferment (D-0316 P3)', () => {
  const auxEncheres = (etat: EtatPartie, rang: number): EtatPartie => {
    const parc = etat.modules.parc_des_scieries as EtatDuParc;
    const enchere = { scierie: `scierie-${rang + 1}`, motif: 'depart_sans_repreneur' as const, clotureLe: etat.jourCourant + 28, offreDuJoueur: null };
    return { ...etat, modules: { ...etat.modules, parc_des_scieries: { ...parc, encheres: [enchere] } } };
  };
  const encherir = (etat: EtatPartie, prix: number) => demander(etat, 'parc_des_scieries', { ...offre(arrivee, false, VIEILLE), type: 'encherir_pour_une_scierie', prix, pret: null });

  it('sans offre, elle ferme : ni sciage, ni achat, ni vente', () => {
    const fermee = attendre(auxEncheres(arrivee, VIEILLE), 29);
    expect(partie.scieriesDuBassin(fermee)[VIEILLE]).toMatchObject({ fermee: true, encheres: null, aVendre: null });
    expect(partie.refusDeScierie(fermee, offre(arrivee, false, VIEILLE))).toBe('scierie_fermee');
    const plusTard = attendre(fermee, 90);
    const ventes = (plusTard.modules.marche as EtatDuMarche).ventes.filter((v) => v.acheteur === `scierie-${VIEILLE + 1}` && v.jour >= fermee.jourCourant);
    expect(ventes).toEqual([]);
    rienNeSePerd(plusTard);
  });

  it('avec une offre du joueur, elle est à lui à la clôture, bois du parc compris', () => {
    const ouverte = auxEncheres(attendre(arrivee, 60), VIEILLE);
    expect(partie.refusDeScierie(ouverte, offre(arrivee, false, VIEILLE))).toBe('aux_encheres');
    expect(partie.refusDeScierie(arrivee, { ...offre(arrivee, false, VIEILLE), type: 'encherir_pour_une_scierie' })).toBe('pas_aux_encheres');
    const encheri = encherir(encherir(ouverte, 10_000), 20_000);
    expect(partie.scieriesDuBassin(encheri)[VIEILLE].encheres!.offreCentimes).toBe(20_000);
    expect(caisse(encheri)).toBe(CREDIT_INITIAL);
    const gagnee = attendre(encheri, 27);
    expect(suivi(gagnee).possedees[0]).toMatchObject({ scierie: `scierie-${VIEILLE + 1}`, prix: 20_000 });
    expect(partie.mesScieries(gagnee)[0].flux.auParcM3).toBeGreaterThan(0);
    rienNeSePerd(gagnee);
  });

  it('une offre que le joueur ne peut plus payer ne vaut rien', () => {
    const ruine = enCaisse(encherir(auxEncheres(arrivee, VIEILLE), 20_000), 0);
    const close = attendre(ruine, 28);
    expect(noms(close)).toContain('signature_impossible');
    expect(partie.scieriesDuBassin(close)[VIEILLE].fermee).toBe(true);
  });

  it('en dix ans, des lignes vieillissent, sont remplacées ou ferment, sans rien perdre', () => {
    const etat = attendre(arrivee, 3_650);
    const { lignes, fermees } = etat.modules.parc_des_scieries as EtatDuParc;
    expect(fermees.length + lignes.filter((l) => l.rachat !== null).length).toBeGreaterThan(0);
    rienNeSePerd(etat);
  }, 110_000);
});

describe('stocks, prix et débouchés des scieries bots (D-0317, D-0319)', () => {
  const jouer = (valeurs: Record<string, unknown>, jours: number, depart?: EtatPartie) => {
    const p = { ...P, valeurs: { ...P.valeurs, ...valeurs } };
    const essai = assemblerLaPartie(() => bassin, p);
    const etat = depart ?? essai.nouvellePartie(2);
    return { essai, etat: avancer(essai.modules(), etat, [], etat.jourCourant + jours, p).etat };
  };
  const equilibre = (essai: typeof partie, etat: EtatPartie) => {
    const b = essai.bilanMatiere(etat);
    const a = essai.bilanArgent(etat);
    const somme = (r: Record<string, number>) => Object.values(r).reduce((s, x) => s + x, 0);
    expect(b.stockInitial + b.abattu + b.entre).toBe(b.enStock + b.consomme + b.sorti + b.perdu);
    expect(somme(a.tresoreries) - somme(a.tresoreriesInitiales)).toBe(a.fluxExterieurs);
  };

  it('avec bien trop de bois, une scierie revend des coupes intactes, et le chantier change de main', () => {
    // Une scierie riche achète des coupes en séance, reçoit tout le bois du bassin, coupé ou en
    // chantier, et ne vise presque plus de stock.
    let riche = attendre(enCaisse(arrivee, 2_000_000_000, 'scierie-1'), 1);
    const aScier = (e: EtatDeLExploitation) => e.bois.filter((b) => b.composants.some((c) => c.usage === 'sciage')).length;
    let chantiers = riche.modules.exploitation as EtatDeLExploitation;
    for (let jour = 0; jour < 89; jour++) {
      riche = attendre(riche, 1);
      const duJour = riche.modules.exploitation as EtatDeLExploitation;
      if (aScier(duJour) > aScier(chantiers)) chantiers = duJour;
    }
    // Elle trie ses coupes le premier du mois : le jour le plus chargé attend cette date, comme si
    // aucune équipe n'y était encore passée.
    const stocks = riche.modules.stocks as EtatDesStocks;
    const exploitation = {
      ...(riche.modules.exploitation as EtatDeLExploitation),
      bois: chantiers.bois.map(({ entame: _, ...b }) => ({ ...b, acheteur: 'scierie-1' })),
      chantiers: { ...chantiers.chantiers, chantiers: chantiers.chantiers.chantiers.map(({ equipe: _, ...c }) => c) },
    };
    const pleine = { ...riche, modules: { ...riche.modules, exploitation, stocks: { ...stocks, lots: stocks.lots.map((l) => ({ ...l, proprietaire: 'scierie-1' })) } } };
    const { etat: proposee } = jouer({ jours_stock_cible: { scierie: 0.5 } }, 1, pleine);
    const marche = proposee.modules.marche as EtatDuMarche;
    const reventes = marche.lots.filter((l) => l.revente !== undefined);
    expect(reventes.length).toBeGreaterThan(0);
    // Un chantier n'attend que tant que son bois est en vente.
    const enAttente = (etat: EtatPartie) => (etat.modules.exploitation as EtatDeLExploitation).bois.filter((b) => b.enVente).map((b) => b.id).sort();
    expect(enAttente(proposee)).toEqual(reventes.map((l) => l.revente!.chantier).sort());

    // Seules en vente, annoncées tout en bois de sciage et sans frais de travaux, face à une autre scierie riche, les
    // coupes trouvent preneur.
    const tentante = (l: EtatDuMarche['lots'][number]) => ({ ...l, exploitationM3: 0, composants: l.composants.map((c) => (partie.monde().essences[c.essence].scie === undefined ? c : { ...c, usage: 'sciage' as const })) });
    const facile = { ...proposee, modules: { ...proposee.modules, marche: { ...marche, lots: reventes.map(tentante) } } };
    const { etat } = jouer({}, 60, enCaisse(facile, 2_000_000_000, 'scierie-2'));
    const vendues = (etat.modules.marche as EtatDuMarche).ventes.filter((v) => v.vendeur === 'scierie-1');
    expect(vendues.length).toBeGreaterThan(0);
    expect(vendues.every((v) => v.acheteur !== 'scierie-1')).toBe(true);
    aucunBoisPerdu(etat);
  }, 60_000);

  it('le sur-mesure local rapporte plus (D-0320 P1)', () => {
    const ventesDe = (part: number) => {
      const { essai, etat } = jouer({ part_sur_mesure_production: part }, 2 * ARRIVEE);
      equilibre(essai, etat);
      const annees = Object.values((etat.modules.scierie as EtatDesScieries).annees).flat();
      return annees.reduce((s, a) => s + a.chiffreDAffaires, 0) / annees.reduce((s, a) => s + a.sciagesM3, 0);
    };
    expect(ventesDe(0.3)).toBeGreaterThan(ventesDe(0) * 1.1);
  }, 60_000);

  it('des marges passées tirées au premier jour du joueur ; chaque année se ferme à la date de la scierie (D-0320 P2)', () => {
    const { margesPassees, lignes } = attendre(arrivee, 1).modules.parc_des_scieries as EtatDuParc;
    expect((arrivee.modules.parc_des_scieries as EtatDuParc).margesPassees).toBeNull();
    expect(margesPassees!.every((annees) => annees.length === 3)).toBe(true);
    const joursRestants = lignes.map(({ enServiceLe }) => (((enServiceLe % 365) + 365) % 365));
    const milieu = Math.floor((Math.min(...joursRestants) + Math.max(...joursRestants)) / 2);
    const { annees } = attendre(arrivee, milieu).modules.scierie as EtatDesScieries;
    joursRestants.forEach((jour, rang) => expect(annees[rang] ?? []).toHaveLength(jour <= milieu ? 1 : 0));
  }, 60_000);

  it('à court de bois, une scierie en fait venir de l\'extérieur, dans la limite de l\'année (D-0321 P2)', () => {
    // Sans la route, ce bois vaut son prix quelles que soient les scieries : leurs vraies valeurs sont privées.
    const { essai, etat } = jouer({ distance_exterieur_km: 0 }, ARRIVEE - 1);
    equilibre(essai, etat);
    const achete = Object.entries((etat.modules.bots as EtatDesBots).acheteDehorsM3);
    expect(achete.length).toBeGreaterThan(0);
    for (const [id, volume] of achete) {
      const { consommationJour } = essai.monde().scieries.find((s) => s.id === id)!;
      expect(volume).toBeLessThanOrEqual((consommationJour / 10_000) * 365 * 0.5);
    }
    expect((etat.modules.scierie as EtatDesScieries).dontVenuDehors).toBeGreaterThan(0);

    const { essai: ferme, etat: enIle } = jouer({ part_max_appro_exterieur: 0 }, ARRIVEE - 1);
    expect(ferme.bilanMatiere(enIle).entre).toBe(0);
  }, 60_000);

  it('le bois du dehors est un vrai lot : le mélange du bassin, en camions pleins, travaux et route compris (D-0322 P1, P2)', () => {
    const { lotDuDehors } = creerExterieurDuBassin(partie.monde, P);
    const [petite] = partie.monde().scieries;
    const lot = lotDuDehors(petite, 500, 0, () => 1_000_000)!;
    expect(lot.bois.length).toBeGreaterThan(3);
    expect(new Set(lot.bois.map((b) => b.qualite))).toEqual(new Set(['Q1', 'Q2', 'Q3']));
    expect(lot.bois.reduce((s, b) => s + b.volumeM3, 0)).toBeCloseTo(lot.volumeM3, 6);
    expect(lot.volumeM3).toBeLessThanOrEqual(500);
    // Deux essences y entrent comme dans les forêts du bassin, rebuts écartés.
    const { partsDesEssences, essences } = partie.monde();
    const partDansLeLot = (essence: string) => lot.bois.filter((b) => b.essence === essence).reduce((s, b) => s + b.volumeM3, 0);
    const partEnForet = (essence: string) => partsDesEssences[essence] * (['Q1', 'Q2', 'Q3'] as const).reduce((s, q) => s + essences[essence].qualites[q], 0);
    const [une, autre] = [...new Set(lot.bois.map((b) => b.essence))];
    expect(partDansLeLot(une) / partDansLeLot(autre)).toBeCloseTo(partEnForet(une) / partEnForet(autre), 6);
    expect(lotDuDehors(petite, 500, 0, () => 0)).toBeNull();
    expect(lotDuDehors(petite, 1, 0, () => 1_000_000)).toBeNull();
  });

  it('aucun prix de sciages au-dessus des importations, et une cadence qui suit les prix', () => {
    const { etat } = jouer({}, 1_100);
    const { sciages, hausses } = etat.modules.scierie as EtatDesScieries;
    const indices = Object.values(sciages.indices);
    expect(indices.length).toBeGreaterThan(0);
    expect(Math.max(...indices)).toBeLessThanOrEqual(1.3);
    for (const hausse of Object.values(hausses)) {
      expect(hausse).toBeGreaterThanOrEqual(0);
      expect(hausse).toBeLessThanOrEqual(0.25);
    }
  }, 60_000);
});

describe('le filet de relance (U-0041, D-0246 P8, D-0313 P7)', () => {
  const SEUIL = CREDIT_INITIAL / 10;
  const relances = (etat: EtatPartie) => (etat.modules.emprunts as EtatDesEmprunts).relances;

  it('sous 10 % du crédit initial et sans dette, la moitié du crédit, trois fois au plus', () => {
    let etat = arrivee;
    for (let fois = 1; fois <= 4; fois++) {
      etat = attendre(enCaisse(etat, SEUIL - 1), 31);
      expect(relances(etat)).toBe(Math.min(fois, 3));
      expect(caisse(etat)).toBe(SEUIL - 1 + (fois <= 3 ? CREDIT_INITIAL / 2 : 0));
    }
  });

  it('jamais au-dessus du seuil, ni avec une dette', () => {
    expect(relances(attendre(enCaisse(arrivee, SEUIL), 31))).toBe(0);
    expect(relances(attendre(enCaisse(scieur, SEUIL / 2), 31))).toBe(0);
  });
});

describe('avant de partir (V11, U-0095)', () => {
  it('les bois du joueur qui attendent se disent par essence et par lieu, le plus pressé d\'abord', () => {
    expect(partie.boisExposes(arrivee)).toEqual([]);
    // Un parc jeune tient en quelques jours : on attend ses premiers achats.
    let livree = scieur;
    while (partie.boisExposes(livree).length === 0 && livree.jourCourant < ARRIVEE + 120) livree = attendre(livree, 5);
    const bois = partie.boisExposes(livree);
    const lots = (livree.modules.stocks as EtatDesStocks).lots.filter((l) => l.proprietaire === 'joueur');
    const volume = lots.reduce((s, l) => s + l.volume, 0);
    expect(bois.length).toBeGreaterThan(0);
    expect(bois.reduce((s, b) => s + b.volumeM3, 0)).toBeCloseTo(versM3(volume), 3);
    const delais = bois.map((b) => b.joursAvantPerte ?? Infinity);
    expect(delais).toEqual([...delais].sort((a, b) => a - b));
    for (const b of bois) expect(b.unite === null).toBe(b.lieu === 'parc' || b.joursAvantPerte === null);
  });
});
