// Le joueur agrandit une petite scierie, puis la réduit (U-0070, D-0364). Tests du développeur, sur un
// petit bassin.

import { beforeAll, describe, expect, it } from 'vitest';
import { avancer, type CommandeDatee, type EtatPartie } from '../../../noyau/src/ordonnanceur/ordonnanceur';
import { assemblerLaPartie } from '../../../noyau/src/partie-assemblee/partie-assemblee';
import type { EtatDesScieries } from '../../../noyau/src/partie-assemblee/sciage';
import { PARAMETRES_DU_JEU } from '../../../tests/commun/parametres-du-jeu';
import { bassinDEssai, parametresComplets } from './bassin-d-essai';

const CAISSE = 10_000_000_000;
const SCIERIE = 1;
const JOURS_D_ARRET = 6 * 7;

const complets = parametresComplets(PARAMETRES_DU_JEU);
const P = { ...complets, valeurs: { ...complets.valeurs, credit_initial: CAISSE / 100 } };
const bassin = bassinDEssai(PARAMETRES_DU_JEU, 'nouvelle_aquitaine', 25_000);
const partie = assemblerLaPartie(() => bassin, P);

// L'état au soir de ce jour.
const jusquAu = (etat: EtatPartie, jour: number) => avancer(partie.modules(), etat, [], jour + 1, P).etat;
const demander = (etat: EtatPartie, module: string, commande: Record<string, unknown> & { type: string }) =>
  avancer(partie.modules(), etat, [{ ...commande, module, id: 1, acteur: 'joueur', jourDeJeu: etat.jourCourant } as CommandeDatee], etat.jourCourant + 1, P).etat;
const ouvrir = (etat: EtatPartie, ligne: string) => demander(etat, 'parc_des_scieries', { type: 'remplacer_la_ligne', scierie: SCIERIE, ligne, pret: null });
const laMienne = (etat: EtatPartie) => partie.mesScieries(etat)[0];
const noms = (etat: EtatPartie) => partie.journalDuJoueur(etat).evenements.map((e) => e.nom);
const mouvement = (etat: EtatPartie, poste: string) => partie.finances(etat).mois[0].mouvements.find((m) => m.poste === poste)?.montantCentimes;
const scieDepuis = (avant: EtatPartie, apres: EtatPartie) => {
  const total = (e: EtatPartie) => (e.modules.scierie as EtatDesScieries).duJoueur[SCIERIE]?.mois.reduce((s, m) => s + m.scieM3, 0) ?? 0;
  return total(apres) - total(avant);
};
const somme = (r: Record<string, number>) => Object.values(r).reduce((s, x) => s + x, 0);
function rienNeSePerd(etat: EtatPartie) {
  const b = partie.bilanMatiere(etat);
  expect(b.stockInitial + b.abattu + b.entre).toBe(b.enStock + b.consomme + b.sorti + b.perdu);
  const a = partie.bilanArgent(etat);
  expect(somme(a.tresoreries) - somme(a.tresoreriesInitiales) - a.fluxExterieurs).toBe(0);
}

describe('changer la taille de sa ligne (U-0070, D-0364)', () => {
  let petite: EtatPartie;
  let commandee: EtatPartie;
  beforeAll(() => {
    const arrivee = jusquAu(partie.nouvellePartie(2), 364);
    const { prixDemandeCentimes: prix } = partie.scieriesDuBassin(arrivee)[SCIERIE].aVendre!;
    petite = demander(arrivee, 'scierie_du_joueur', { type: 'offrir_pour_une_scierie', scierie: SCIERIE, prix, pret: null, credit: false, scieurDeDepart: false });
    commandee = ouvrir(petite, 'moyenne');
  }, 60_000);

  it('paie la ligne et la différence de bâtiment, de parc et de terrain', () => {
    const { lignesNeuves, ligne } = laMienne(petite);
    expect(ligne).toBe('petite_ruban');
    const prix = (P.valeurs as Record<string, unknown>).prix_achat_neuf as Record<string, number>;
    const attendu = (0.6 * prix.moyenne + 0.4 * (prix.moyenne - prix.petite_ruban)) * 100;
    expect(lignesNeuves.find((l) => l.ligne === 'moyenne')!.prixCentimes).toBeCloseTo(attendu, 0);
    expect(mouvement(commandee, 'achat_de_ligne')).toBeCloseTo(-attendu, 0);
    expect(lignesNeuves[0].installation).toBeNull();
    // Plus puissante, au-dessus du seuil d'enregistrement : cinq mois, ou sept par la commission.
    expect(lignesNeuves.find((l) => l.ligne === 'moyenne')!.installation).toEqual({ delaiDuDossierMois: [5, 7], arretSemaines: 6 });
  });

  it('l\'ancienne ligne tourne pendant le délai, la scierie s\'arrête six semaines, puis la nouvelle scie', () => {
    const { chantier, reglages: avant } = laMienne(commandee);
    const { finDuDelaiLe, enServiceLe } = chantier!;
    expect([152, 213]).toContain(finDuDelaiLe - petite.jourCourant);
    expect(enServiceLe - finDuDelaiLe - 1).toBe(JOURS_D_ARRET);

    const finDuDelai = jusquAu(commandee, finDuDelaiLe);
    expect(scieDepuis(jusquAu(commandee, finDuDelaiLe - 28), finDuDelai)).toBeGreaterThan(0);
    const veille = jusquAu(finDuDelai, enServiceLe - 1);
    expect(scieDepuis(finDuDelai, veille)).toBe(0);
    expect(noms(veille)).toContain('scierie_a_l_arret');
    expect(laMienne(veille).ligne).toBe('petite_ruban');
    // Les salaires se paient pendant l'arrêt, au nombre de l'ancienne ligne.
    expect(partie.finances(veille).mois[1].mouvements.find((m) => m.poste === 'salaires')!.montantCentimes).toBe(-avant.salairesMensuelsCentimes);

    const enService = jusquAu(veille, enServiceLe);
    const apres = laMienne(enService);
    expect(apres).toMatchObject({ ligne: 'moyenne', chantier: null });
    expect(apres.reglages.capaciteM3ParJour).toBeGreaterThan(3 * avant.capaciteM3ParJour);
    expect(apres.reglages.salairesMensuelsCentimes).toBeGreaterThan(avant.salairesMensuelsCentimes);
    expect(apres.parc.capaciteM3).toBeGreaterThan(laMienne(veille).parc.capaciteM3);
    const plusTard = jusquAu(enService, enServiceLe + 120);
    expect(scieDepuis(enService, plusTard)).toBeGreaterThan(0);
    rienNeSePerd(plusTard);
  }, 60_000);

  it('une seule à la fois ; plus petite, elle ne demande ni dossier ni bâtiment, mais l\'arrêt', () => {
    const demande = { type: 'remplacer_la_ligne', scierie: SCIERIE, ligne: 'petite_ruban', pret: null } as const;
    expect(partie.refusDeScierie(commandee, demande)).toBe('ligne_en_chantier');
    const moyenne = jusquAu(commandee, laMienne(commandee).chantier!.enServiceLe);
    const retour = laMienne(moyenne).lignesNeuves.find((l) => l.ligne === 'petite_ruban')!;
    const prix = (P.valeurs as Record<string, unknown>).prix_achat_neuf as Record<string, number>;
    expect(retour.prixCentimes).toBeCloseTo(0.6 * prix.petite_ruban * 100, 0);
    expect(retour.installation).toEqual({ delaiDuDossierMois: [0, 0], arretSemaines: 6 });
    const { chantier } = laMienne(ouvrir(moyenne, 'petite_ruban'));
    expect(chantier!.finDuDelaiLe).toBe(moyenne.jourCourant);
    const reduite = jusquAu(ouvrir(moyenne, 'petite_ruban'), chantier!.enServiceLe + 60);
    expect(laMienne(reduite).ligne).toBe('petite_ruban');
    rienNeSePerd(reduite);
  }, 60_000);
});
