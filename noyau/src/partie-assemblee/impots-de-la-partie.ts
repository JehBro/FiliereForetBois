// Module « impots » : l'impôt sur les bénéfices du joueur, le 31 décembre (D-0162 M9, D-0293 P9).
//
// Il porte sur ses entreprises : scierie, équipes, camions. Une forêt paie déjà son impôt
// forfaitaire à l'hectare. Une scierie bot paie à la clôture de ses comptes (sciage.ts). Les ETF et
// le transporteur du bassin paient le même jour que le joueur : leur bénéfice est ce que leur
// trésorerie a gagné dans l'année, moins l'amortissement de leur matériel (D-0331 P6). Un négociant
// aussi (D-0351 P3) ; il n'a pas de matériel, mais le bois qu'il a payé et pas encore vendu compte.

import type { Centimes } from '../argent/argent';
import { valeurDuStockPourLImpot } from '../bots/departs';
import { depuisEuros } from '../argent/argent';
import { amortissementDuMaterielDUnPrestataire, beneficeImposable, deductionDesDeficits, impotSocietes, type ReportDesDeficits } from '../etat/taxes';
import { dureesDepuis } from '../economie/actifs';
import { creerCatalogue } from '../economie/catalogue';
import { versM3 } from '../foret/grandeurs';
import type { NomDeChaine } from '../recolte/operations';
import type { ContexteDePas, ModuleDuNoyau } from '../ordonnanceur/ordonnanceur';
import { lireTable, lireValeur, valeurDeLaTable, type Parametres } from '../parametres';
import { anneeDe, estPremierJourDeLAnnee } from '../temps/calendrier';
import type { EtatDesEmprunts } from './emprunts';
import { prixAuBordM3 } from './coupes';
import { scierieNommee, MODULE_DE_LA_SCIERIE, MODULE_DU_PARC, type EtatDeLaScierieDuJoueur, type EtatDuParc } from './exploitants';
import type { EtatDeLExploitation } from './chantiers';
import type { Monde } from './monde';
import type { EtatDesStocks, LotDeBois } from './stocks-et-transport';
import { categorieDuMateriel, type Materiel } from './materiel-du-joueur';
import { annoncer, EXTERIEUR, payer, tresorerie, type EtatDeLEconomie, type EtatDesContrats, type Poste } from './ordres';
import { creerPatrimoineDuJoueur } from './patrimoine-du-joueur';
import { creerValeurDesScieries } from './valeur-des-scieries';

// Photo de fin d'année, pour mesurer l'année suivante.
export interface EtatDesImpots {
  materiel: Centimes;
  // Bois acheté et ventes pas encore encaissées, moins le bois pas encore payé.
  stocks: Centimes;
  interetsDus: Centimes;
  // Pertes des années passées, pas encore déduites (D-0331 P6).
  deficits: Centimes;
  // Des ETF, du transporteur et des négociants, par acteur : leur trésorerie au 1er janvier, bois en
  // stock compris, et leurs pertes à déduire.
  soldesDesPrestataires: Record<string, Centimes>;
  deficitsDesPrestataires: Record<string, Centimes>;
}

const RECETTES: Poste[] = ['commission_de_gestion', 'vente_de_bois_abattu', 'vente_de_voyages', 'vente_de_sciages', 'vente_de_connexes', 'vente_de_bois_d_industrie', 'vente_de_machines', 'vente_de_camion', 'vente_de_depot', 'aide_aux_machines'];
const DEPENSES: Poste[] = ['depot', 'cvo_de_la_scierie', 'achat_de_bois', 'travaux_en_foret', 'transport', 'sciage', 'sechage', 'salaires', 'entretien', 'licenciements', 'frais_des_camions', 'penalite_de_retard', 'penalite_de_contrat', 'penalite_de_commande', 'achat_de_sciages', 'chaine_de_controle'];
// Un achat de matériel se déduit sur sa durée, par l'amortissement, et l'aide reçue compte au même
// rythme (D-0376 P1) : c'est l'amortir une fois l'aide retirée. Un terrain ne s'amortit pas.
const ACHATS_DE_MATERIEL: Poste[] = ['achat_de_machines', 'achat_de_camion', 'achat_de_depot', 'aide_au_stockage'];
const JOURS_PAR_AN = 365; // constante : année de jeu, D-0183

// Rend l'impôt de l'année, et les pertes qui restent à déduire des années suivantes (D-0331 P6).
export function creerCalculDeLImpot(p: Parametres): (benefice: Centimes, deficits: Centimes) => { impot: Centimes; deficits: Centimes } {
  const table = lireTable(p, 'taux_impot_societes');
  const taux = (cle: string) => valeurDeLaTable(table, cle, 'taux_impot_societes');
  // Toutes les entreprises du bassin sont des PME.
  const bareme = { tauxReduit: taux('reduit'), plafondTauxReduitCentimes: depuisEuros(taux('plafond_reduit')), tauxNormal: taux('normal') };
  const report = lireTable(p, 'report_deficits') as unknown as ReportDesDeficits;
  return (benefice, deficits) => {
    if (benefice < 0) return { impot: 0, deficits: deficits - benefice };
    const { deduction, resteAReporter } = deductionDesDeficits(benefice, deficits, report);
    return { impot: impotSocietes(benefice - deduction, true, bareme), deficits: resteAReporter };
  };
}

export function creerImpots(monde: () => Monde, valeurAuDepart: (lot: LotDeBois, jour: number) => Centimes, p: Parametres): ModuleDuNoyau {
  const impot = creerCalculDeLImpot(p);
  const catalogue = creerCatalogue(p);
  const durees = dureesDepuis(p);
  const compositions = lireValeur(p, 'composition_equipe') as Record<NomDeChaine, Record<string, number>>;
  const scieries = creerValeurDesScieries(p);
  let patrimoine: ReturnType<typeof creerPatrimoineDuJoueur> | undefined;
  const sesBiens = () => (patrimoine ??= creerPatrimoineDuJoueur(monde, p));

  function photographier({ lire, jourDeJeu }: ContexteDePas): Pick<EtatDesImpots, 'materiel' | 'stocks' | 'interetsDus'> {
    const aEncaisser = lire<EtatDesContrats>('contrats').echeances.reduce((s, e) => {
      if (e.vers === monde().joueur && RECETTES.includes(e.motif!.poste)) return s + e.montant;
      return e.de === monde().joueur && e.motif!.poste === 'cvo_de_la_scierie' ? s - e.montant : s;
    }, 0);
    const enCommande = sesBiens().sciagesEnAttente(lire);
    return {
      materiel: sesBiens().valeurDuMateriel(lire, jourDeJeu) + sesBiens().equipementsDesDepots(lire, jourDeJeu) - sesBiens().aidesACompter(lire, jourDeJeu),
      stocks: sesBiens().valeurDuBoisAchete(lire) + enCommande + aEncaisser - sesBiens().boisAPayer(lire),
      interetsDus: lire<EtatDesEmprunts>('emprunts').interetsDus,
    };
  }

  // Ce que ses scieries ont perdu de leur valeur depuis le début de l'année, ou depuis leur achat ou
  // la mise en service de leur ligne, comme pour un bot.
  function amortissementDesScieries({ lire, jourDeJeu }: ContexteDePas): Centimes {
    return lire<EtatDeLaScierieDuJoueur>(MODULE_DE_LA_SCIERIE).possedees.reduce((somme, { scierie: id, acheteeLe }) => {
      const scierie = scierieNommee(lire, monde(), id);
      const { enServiceLe } = lire<EtatDuParc>(MODULE_DU_PARC).lignes[scierie.rang];
      return somme + scieries.comptable(scierie, Math.max(jourDeJeu - JOURS_PAR_AN, acheteeLe, enServiceLe), lire) - scieries.comptable(scierie, jourDeJeu, lire);
    }, 0);
  }

  const amortissementParAn = (actif: Materiel, nombre: number): Centimes =>
    nombre * amortissementDuMaterielDUnPrestataire(catalogue.prixNeuf(actif), durees[categorieDuMateriel(actif)], 0);

  // Le matériel de départ : une ETF n'en change pas pendant la partie.
  function amortissementsDesPrestataires(): Record<string, Centimes> {
    const { equipes, etfs, transporteur, camionsParJour, negociants } = monde();
    const deLEquipe = (chaine: NomDeChaine) => Object.entries(compositions[chaine]).reduce((s, [membre, nombre]) => (membre === 'salaries' ? s : s + amortissementParAn(membre as Materiel, nombre)), 0);
    return Object.fromEntries([
      ...etfs.map((etf) => [etf, equipes.filter((e) => e.etf === etf).reduce((s, e) => s + deLEquipe(e.chaine), 0)]),
      [transporteur, amortissementParAn('camion', camionsParJour)],
      ...negociants.map((negociant) => [negociant, 0]),
    ]);
  }

  // Au prix qu'il l'a payé, travaux compris une fois coupé, ou à ce qu'il peut en tirer si c'est moins
  // (D-0357 P2) ; moins ce qu'il doit encore aux vendeurs.
  function boisDuNegociant(negociant: string, { lire, jourDeJeu }: ContexteDePas): Centimes {
    const coupe = lire<EtatDesStocks>('stocks').lots.reduce((s, l) => (l.proprietaire === negociant ? s + valeurDuStockPourLImpot(Math.round(versM3(l.volume) * (l.coutM3 ?? 0)), valeurAuDepart(l, jourDeJeu)) : s), 0);
    const surPied = lire<EtatDeLExploitation>('exploitation').bois.filter((b) => b.acheteur === negociant).reduce((s, b) =>
      s + b.composants.reduce((t, c) => t + versM3(c.volume) * (c.usage === 'sciage' ? b.prixDuBoisM3! : prixAuBordM3(c, monde()) - b.coutM3), 0), 0);
    const aPayer = lire<EtatDesContrats>('contrats').echeances.reduce((s, e) => (e.de === negociant ? s + e.montant : s), 0);
    return Math.round(coupe + surPied) - aPayer;
  }

  // Rend leur trésorerie une fois l'impôt payé, et leurs pertes à reporter.
  function imposerLesPrestataires(avant: EtatDesImpots, contexte: ContexteDePas): Pick<EtatDesImpots, 'soldesDesPrestataires' | 'deficitsDesPrestataires'> {
    const soldesDesPrestataires: Record<string, Centimes> = {};
    const deficitsDesPrestataires: Record<string, Centimes> = {};
    for (const [acteur, amortissement] of Object.entries(amortissementsDesPrestataires())) {
      const debut = avant.soldesDesPrestataires[acteur] ?? monde().tresoreriesDeDepart[acteur];
      const stock = monde().negociants.includes(acteur) ? boisDuNegociant(acteur, contexte) : 0;
      const gain = tresorerie(contexte, monde(), acteur) + stock - debut - amortissement;
      const { impot: montant, deficits } = impot(gain, avant.deficitsDesPrestataires[acteur] ?? 0);
      if (montant > 0) payer(contexte, { de: acteur, vers: EXTERIEUR, montant });
      soldesDesPrestataires[acteur] = tresorerie(contexte, monde(), acteur) + stock;
      deficitsDesPrestataires[acteur] = deficits;
    }
    return { soldesDesPrestataires, deficitsDesPrestataires };
  }

  function benefice(avant: EtatDesImpots, maintenant: Pick<EtatDesImpots, 'materiel' | 'stocks' | 'interetsDus'>, contexte: ContexteDePas): Centimes {
    const { parMois } = contexte.lire<EtatDeLEconomie>('economie').mouvements;
    const annee = anneeDe(contexte.jourDeJeu);
    const total = (postes: Poste[]) => parMois.reduce((s, m) => (anneeDe(m.mois) === annee && postes.includes(m.poste) ? s + m.montant : s), 0);
    return beneficeImposable({
      recettes: total(RECETTES),
      depenses: -total(DEPENSES) + maintenant.interetsDus - avant.interetsDus,
      amortissements: avant.materiel - total(ACHATS_DE_MATERIEL) - maintenant.materiel + amortissementDesScieries(contexte),
      variationDesStocks: maintenant.stocks - avant.stocks,
    });
  }

  return {
    nom: 'impots',
    rythme: 'jour',
    // Après les charges et les échéances de prêt du jour.
    etape: 'economie',
    etatInitial: (): EtatDesImpots => ({ materiel: 0, stocks: 0, interetsDus: 0, deficits: 0, soldesDesPrestataires: {}, deficitsDesPrestataires: {} }),
    agir(etat, contexte) {
      if (!estPremierJourDeLAnnee(contexte.jourDeJeu + 1)) return etat;
      const maintenant = photographier(contexte);
      const avant = etat as EtatDesImpots;
      const resultat = benefice(avant, maintenant, contexte);
      const { impot: montant, deficits } = impot(resultat, avant.deficits);
      if (resultat < 0) annoncer(contexte, { unite: null, nom: 'perte_reportee', montant: -resultat });
      if (montant > 0) {
        payer(contexte, { de: monde().joueur, vers: EXTERIEUR, montant, motif: { poste: 'impot_sur_les_societes' } });
        annoncer(contexte, { unite: null, nom: 'impot_paye', montant });
      }
      return { ...maintenant, deficits, ...imposerLesPrestataires(avant, contexte) };
    },
  };
}
