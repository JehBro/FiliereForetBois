// Le joueur achète une petite scierie avec un prêt et la fait tourner (U-0036, U-0099, D-0256,
// D-0257, D-0271), et le filet de relance (U-0041). Tests du développeur, sur un petit bassin.

import { beforeAll, describe, expect, it } from 'vitest';
import { avancer, type CommandeDatee, type EtatPartie } from '../../../noyau/src/ordonnanceur/ordonnanceur';
import type { EtatDesEmprunts } from '../../../noyau/src/partie-assemblee/emprunts';
import type { EtatDeLaScierieDuJoueur } from '../../../noyau/src/partie-assemblee/exploitants';
import { assemblerLaPartie } from '../../../noyau/src/partie-assemblee/partie-assemblee';
import { lireCommandeDeScierie, type CommandeDeScierie } from '../../../noyau/src/partie-assemblee/scierie-du-joueur';
import type { EtatDuMarche } from '../../../noyau/src/partie-assemblee/marche-du-bois';
import type { EtatDesStocks } from '../../../noyau/src/partie-assemblee/stocks-et-transport';
import { PARAMETRES_DU_JEU } from '../../../tests/commun/parametres-du-jeu';
import { bassinDEssai, parametresComplets } from './bassin-d-essai';

const ARRIVEE = 365;
const CREDIT_INITIAL = 20_000_000;
const P = parametresComplets(PARAMETRES_DU_JEU);
const bassin = bassinDEssai(PARAMETRES_DU_JEU, 'nouvelle_aquitaine', 10_000);
const partie = assemblerLaPartie(() => bassin, P);

const attendre = (etat: EtatPartie, jours: number) => avancer(partie.modules(), etat, [], etat.jourCourant + jours, P).etat;
const demander = (etat: EtatPartie, module: string, commande: Record<string, unknown> & { type: string }) =>
  avancer(partie.modules(), etat, [{ ...commande, module, id: 1, acteur: 'joueur', jourDeJeu: etat.jourCourant } as CommandeDatee], etat.jourCourant + 1, P).etat;
const caisse = (etat: EtatPartie) => partie.situationDuJoueur(etat).tresorerieCentimes;
const suivi = (etat: EtatPartie) => etat.modules.scierie_du_joueur as EtatDeLaScierieDuJoueur;
const noms = (etat: EtatPartie) => partie.journalDuJoueur(etat).evenements.map((e) => e.nom);
const enCaisse = (etat: EtatPartie, montant: number): EtatPartie => {
  const economie = etat.modules.economie as { soldes: number[] };
  const rang = partie.monde().rangsDesComptes.get('joueur')!;
  return { ...etat, modules: { ...etat.modules, economie: { ...economie, soldes: economie.soldes.map((x, r) => (r === rang ? montant : x)) } } };
};
function rienNeSePerd(etat: EtatPartie) {
  const b = partie.bilanMatiere(etat);
  expect(b.stockInitial + b.abattu + b.entre).toBe(b.enStock + b.consomme + b.sorti + b.perdu);
  const a = partie.bilanArgent(etat);
  const somme = (r: Record<string, number>) => Object.values(r).reduce((s, x) => s + x, 0);
  expect(somme(a.tresoreries) - somme(a.tresoreriesInitiales)).toBe(a.fluxExterieurs);
}

function offre(etat: EtatPartie, scieurDeDepart = true): CommandeDeScierie {
  const { rang, aVendre } = partie.scieriesDuBassin(etat).find((s) => s.ligne === 'petite_ruban')!;
  const { prixDemandeCentimes: prix, pretMaximumCentimes: montant } = aVendre!;
  return { type: 'offrir_pour_une_scierie', scierie: rang, prix, pret: { montant, dureeAnnees: 15 }, scieurDeDepart };
}
const acheter = (etat: EtatPartie, scieurDeDepart = true) => demander(etat, 'scierie_du_joueur', { ...offre(etat, scieurDeDepart) });

let arrivee: EtatPartie;
let scieur: EtatPartie;
let unAnPlusTard: EtatPartie;
beforeAll(() => {
  arrivee = avancer(partie.modules(), partie.nouvellePartie(42), [], ARRIVEE, P).etat;
  scieur = acheter(arrivee);
  unAnPlusTard = attendre(scieur, 365);
}, 120_000);

describe('acheter une petite scierie (D-0256)', () => {
  it('le crédit seul ne suffit pas ; avec un prêt de 60 % gagé sur elle, il suffit', () => {
    const demande = offre(arrivee);
    expect(demande.prix).toBeGreaterThan(CREDIT_INITIAL);
    expect(partie.refusDeScierie(arrivee, { ...demande, pret: null })).toBe('tresorerie_insuffisante');
    expect(demande.pret!.montant).toBe(Math.round(demande.prix * 0.6));
    expect(partie.refusDeScierie(arrivee, demande)).toBeNull();
    expect(partie.refusDeScierie(arrivee, { ...demande, pret: { montant: demande.pret!.montant + 100, dureeAnnees: 15 } })).toBe('plafond_emprunt_depasse');
    expect(partie.refusDeScierie(arrivee, { ...demande, scierie: 99 })).toBe('scierie_inconnue');
  });

  it('une scierie d\'un an s\'estime à neuf dixièmes du neuf ; le vendeur demande 10 % de plus', () => {
    const { aVendre } = partie.scieriesDuBassin(arrivee).find((s) => s.ligne === 'petite_ruban')!;
    expect(aVendre!.valeurComptableCentimes).toBe(36_000_000);
    expect(aVendre!.prixDemandeCentimes).toBe(39_600_000);
  });

  it('le vendeur refuse moins que son estimation, et demande plus entre les deux', () => {
    const demande = offre(arrivee);
    const refusee = demander(arrivee, 'scierie_du_joueur', { ...demande, prix: 30_000_000, pret: { montant: 18_000_000, dureeAnnees: 15 } });
    expect(noms(refusee)[0]).toBe('offre_refusee');
    expect(partie.refusDeScierie(refusee, demande)).toBe('vendeur_a_relancer');
    const discutee = demander(arrivee, 'scierie_du_joueur', { ...demande, prix: 37_000_000, pret: { montant: 22_000_000, dureeAnnees: 15 } });
    expect(noms(discutee)[0]).toBe('contre_proposition');
    expect(suivi(discutee).possedee).toBeNull();
    expect(caisse(discutee)).toBe(caisse(arrivee));
  });

  it('le joueur paie, doit son prêt, et le scieur du départ reçoit deux mois d\'achats de bois', () => {
    const { prix, pret, scierie } = offre(arrivee);
    const sansAide = acheter(arrivee, false);
    // Le jour de l'arrivée est un premier du mois : l'entretien est dû aussitôt.
    const { entretienMensuelCentimes } = partie.maScierie(sansAide)!.reglages;
    expect(caisse(sansAide)).toBe(CREDIT_INITIAL + pret!.montant - prix - entretienMensuelCentimes);
    const { ventes } = arrivee.modules.marche as EtatDuMarche;
    const achats = ventes.filter((v) => v.acheteur === `scierie-${scierie + 1}`).reduce((s, v) => s + v.prix, 0);
    expect(caisse(scieur) - caisse(sansAide)).toBeCloseTo(achats / 6, -4);
    expect(partie.refusDeScierie(scieur, offre(arrivee))).toBe('deja_une_scierie');
    expect(partie.maScierie(scieur)).toMatchObject({ rang: scierie, flux: { auParcM3: 0 } });
  });
});

describe('la faire tourner (D-0271)', () => {
  it('sans rien régler, elle achète, scie et vend ; le vendeur est parti avec son bois', () => {
    const { mois, flux } = partie.maScierie(unAnPlusTard)!;
    expect((unAnPlusTard.modules.stocks as EtatDesStocks).sorti).toBeGreaterThan(0);
    expect((unAnPlusTard.modules.marche as EtatDuMarche).ventes.some((v) => v.acheteur === 'joueur')).toBe(true);
    const scie = mois.reduce((s, m) => s + m.scieM3, 0);
    expect(scie).toBeGreaterThan(0);
    expect(flux.sciage!.scieM3).toBeLessThanOrEqual(flux.sciage!.prevuM3);
    rienNeSePerd(unAnPlusTard);
  });

  it('le coût de revient additionne bois, sciage et entretien, connexes déduits', () => {
    const plein = partie.maScierie(unAnPlusTard)!.mois.find((m) => m.sciagesM3 > 50)!;
    const { bois, transformation, entretien, connexes, total } = plein.coutM3Centimes!;
    expect(Math.min(bois, transformation, entretien, connexes)).toBeGreaterThan(0);
    expect(total).toBe(bois + transformation + entretien - connexes);
    expect(plein.prixDeVenteM3Centimes).toBeGreaterThan(0);
  });

  it('acheter du bois ne change pas la valeur nette ce jour-là', () => {
    let etat = scieur;
    for (let jour = 0; jour < 90; jour++) {
      const suivant = attendre(etat, 1);
      const achete = noms(suivant).filter((n) => n === 'bois_achete').length > noms(etat).filter((n) => n === 'bois_achete').length;
      if (achete) {
        expect(Math.abs(partie.valeurNette(suivant) - partie.valeurNette(etat))).toBeLessThan(500_000);
        return;
      }
      etat = suivant;
    }
    throw new Error('aucun achat en trois mois');
  }, 60_000);

  it('même avec peu d\'argent, elle n\'achète pas plus de bois qu\'elle ne peut en payer', () => {
    let etat = acheter(arrivee, false);
    for (let mois = 0; mois < 6; mois++) {
      etat = attendre(etat, 30);
      const { tresorerieCentimes, creancesCentimes, boisAPayerCentimes } = partie.finances(etat);
      expect(boisAPayerCentimes).toBeLessThanOrEqual(tresorerieCentimes + creancesCentimes);
    }
  });

  it('la consigne C2 n\'achète que le bois demandé, et bien moins si le prix fixé est dérisoire', () => {
    const regler = (prixMaximalCentimesM3: number) => demander(scieur, 'consignes', {
      type: 'regler_consigne',
      consigne: { code: 'C2', active: true, parametres: { lignes: ['30', '35', '40', '45', '50'].map((classe) => ({ essence: 'pin_maritime', classe, volumeM3ParSemaine: 40, prixMaximalCentimesM3 })) } },
    });
    const achats = (etat: EtatPartie) => (etat.modules.marche as EtatDuMarche).ventes.filter((v) => v.acheteur === 'joueur');
    const servi = attendre(regler(12_000), 200);
    // À un euro le m³, seuls passent des lots faits surtout de bois d'industrie, payé son prix.
    expect(achats(attendre(regler(100), 200)).length).toBeLessThan(achats(servi).length / 2);
    const croissance = arrivee.modules.croissance as { unites: { essences: { essence: string }[] }[] };
    for (const { unite } of achats(servi)) expect(croissance.unites[unite].essences.map((e) => e.essence)).toContain('pin_maritime');
    rienNeSePerd(servi);
  }, 60_000);

  it('en défaut de paiement, la banque prend la scierie, la revend et se rembourse', () => {
    const enDefaut = attendre(enCaisse(scieur, -50_000_000), 32);
    const saisie = attendre(enDefaut, 31);
    expect(suivi(saisie).possedee).toBeNull();
    expect(noms(saisie)).toContain('scierie_saisie');
    expect(partie.maScierie(saisie)).toBeNull();
    // Son ancien exploitant la reprend : elle scie de nouveau.
    attendre(saisie, 200);
  }, 60_000);

  it('une offre illisible n\'atteint jamais la partie', () => {
    for (const recu of [null, {}, { type: 'offrir_pour_une_scierie', scierie: 0 }, { type: 'offrir_pour_une_scierie', scierie: 0, prix: -1 }, { type: 'offrir_pour_une_scierie', scierie: 0, prix: 5, pret: {} }]) expect(lireCommandeDeScierie(recu, false)).toBeNull();
    expect(lireCommandeDeScierie({ type: 'offrir_pour_une_scierie', scierie: 0, prix: 5, scieurDeDepart: true }, false)!.scieurDeDepart).toBe(false);
  });
});

describe('le filet de relance (U-0041, D-0246 P8, D-0313 P7)', () => {
  const relances = (etat: EtatPartie) => (etat.modules.emprunts as EtatDesEmprunts).relances;

  it('sous 10 % du crédit initial et sans dette, la moitié du crédit, trois fois au plus', () => {
    let etat = arrivee;
    for (let fois = 1; fois <= 4; fois++) {
      etat = attendre(enCaisse(etat, 1_999_999), 31);
      expect(relances(etat)).toBe(Math.min(fois, 3));
      expect(caisse(etat)).toBe(fois <= 3 ? 1_999_999 + CREDIT_INITIAL / 2 : 1_999_999);
    }
  });

  it('jamais au-dessus du seuil, ni avec une dette', () => {
    expect(relances(attendre(enCaisse(arrivee, 2_000_000), 31))).toBe(0);
    expect(relances(attendre(enCaisse(scieur, 1_000_000), 31))).toBe(0);
  });
});
