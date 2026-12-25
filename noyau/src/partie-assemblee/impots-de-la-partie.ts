// Module « impots » : l'impôt sur les bénéfices du joueur, le 31 décembre (D-0162 M9, D-0293 P9).
//
// Il porte sur ses entreprises : scierie, équipes, camions. Une forêt paie déjà son impôt
// forfaitaire à l'hectare. Une scierie bot paie à la clôture de ses comptes (sciage.ts).

import type { Centimes } from '../argent/argent';
import { depuisEuros } from '../argent/argent';
import { beneficeImposable, impotSocietes } from '../etat/taxes';
import type { ContexteDePas, ModuleDuNoyau } from '../ordonnanceur/ordonnanceur';
import { lireTable, valeurDeLaTable, type Parametres } from '../parametres';
import { anneeDe, estPremierJourDeLAnnee } from '../temps/calendrier';
import type { EtatDesEmprunts } from './emprunts';
import { MODULE_DE_LA_SCIERIE, scierieDuJoueur, type EtatDeLaScierieDuJoueur } from './exploitants';
import type { Monde } from './monde';
import { annoncer, EXTERIEUR, payer, type EtatDeLEconomie, type EtatDesContrats, type Poste } from './ordres';
import { creerPatrimoineDuJoueur } from './patrimoine-du-joueur';
import { creerValeurDesScieries } from './valeur-des-scieries';

// Photo de fin d'année, pour mesurer l'année suivante.
export interface EtatDesImpots {
  materiel: Centimes;
  // Bois acheté et ventes pas encore encaissées, moins le bois pas encore payé.
  stocks: Centimes;
  interetsDus: Centimes;
}

const RECETTES: Poste[] = ['vente_de_bois_abattu', 'vente_de_voyages', 'vente_de_sciages', 'vente_de_connexes', 'vente_de_bois_d_industrie', 'vente_de_machines', 'vente_de_camion', 'aide_aux_machines'];
const DEPENSES: Poste[] = ['cvo_de_la_scierie', 'achat_de_bois', 'travaux_en_foret', 'transport', 'sciage', 'salaires', 'entretien', 'licenciements', 'frais_des_camions', 'penalite_de_retard'];
// Un achat de matériel se déduit sur sa durée, par l'amortissement.
const ACHATS_DE_MATERIEL: Poste[] = ['achat_de_machines', 'achat_de_camion'];
const JOURS_PAR_AN = 365; // constante : année de jeu, D-0183

export function creerCalculDeLImpot(p: Parametres): (benefice: Centimes) => Centimes {
  const table = lireTable(p, 'taux_impot_societes');
  const taux = (cle: string) => valeurDeLaTable(table, cle, 'taux_impot_societes');
  // Toutes les entreprises du bassin sont des PME.
  return (benefice) => impotSocietes(benefice, true, { tauxReduit: taux('reduit'), plafondTauxReduitCentimes: depuisEuros(taux('plafond_reduit')), tauxNormal: taux('normal') });
}

export function creerImpots(monde: () => Monde, p: Parametres): ModuleDuNoyau {
  const impot = creerCalculDeLImpot(p);
  const scieries = creerValeurDesScieries(p);
  let patrimoine: ReturnType<typeof creerPatrimoineDuJoueur> | undefined;
  const sesBiens = () => (patrimoine ??= creerPatrimoineDuJoueur(monde, p));

  function photographier({ lire, jourDeJeu }: ContexteDePas): EtatDesImpots {
    const aEncaisser = lire<EtatDesContrats>('contrats').echeances.reduce((s, e) => {
      if (e.vers === monde().joueur && RECETTES.includes(e.motif!.poste)) return s + e.montant;
      return e.de === monde().joueur && e.motif!.poste === 'cvo_de_la_scierie' ? s - e.montant : s;
    }, 0);
    return {
      materiel: sesBiens().valeurDuMateriel(lire, jourDeJeu),
      stocks: sesBiens().valeurDuBoisAchete(lire) + aEncaisser - sesBiens().boisAPayer(lire),
      interetsDus: lire<EtatDesEmprunts>('emprunts').interetsDus,
    };
  }

  // Ce que la scierie a perdu de sa valeur depuis le début de l'année, ou depuis son achat.
  function amortissementDeLaScierie({ lire, jourDeJeu }: ContexteDePas): Centimes {
    const scierie = scierieDuJoueur(lire, monde());
    if (scierie === null) return 0;
    const depuis = Math.max(jourDeJeu - JOURS_PAR_AN, lire<EtatDeLaScierieDuJoueur>(MODULE_DE_LA_SCIERIE).possedee!.acheteeLe);
    return scieries.comptable(scierie, depuis, lire) - scieries.comptable(scierie, jourDeJeu, lire);
  }

  function benefice(avant: EtatDesImpots, maintenant: EtatDesImpots, contexte: ContexteDePas): Centimes {
    const { parMois } = contexte.lire<EtatDeLEconomie>('economie').mouvements;
    const annee = anneeDe(contexte.jourDeJeu);
    const total = (postes: Poste[]) => parMois.reduce((s, m) => (anneeDe(m.mois) === annee && postes.includes(m.poste) ? s + m.montant : s), 0);
    return beneficeImposable({
      recettes: total(RECETTES),
      depenses: -total(DEPENSES) + maintenant.interetsDus - avant.interetsDus,
      amortissements: avant.materiel - total(ACHATS_DE_MATERIEL) - maintenant.materiel + amortissementDeLaScierie(contexte),
      variationDesStocks: maintenant.stocks - avant.stocks,
    });
  }

  return {
    nom: 'impots',
    rythme: 'jour',
    // Après les charges et les échéances de prêt du jour.
    etape: 'economie',
    etatInitial: (): EtatDesImpots => ({ materiel: 0, stocks: 0, interetsDus: 0 }),
    agir(etat, contexte) {
      if (!estPremierJourDeLAnnee(contexte.jourDeJeu + 1)) return etat;
      const maintenant = photographier(contexte);
      const montant = impot(benefice(etat as EtatDesImpots, maintenant, contexte));
      if (montant > 0) {
        payer(contexte, { de: monde().joueur, vers: EXTERIEUR, montant, motif: { poste: 'impot_sur_les_societes' } });
        annoncer(contexte, { unite: null, nom: 'impot_paye', montant });
      }
      return maintenant;
    },
  };
}
