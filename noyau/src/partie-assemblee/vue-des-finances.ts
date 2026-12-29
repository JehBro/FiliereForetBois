// Ce que le joueur voit de son argent et de son passé (V8, V9, V10 ; D-0268 à D-0270).

import type { Centimes } from '../argent/argent';
import { mensualite } from '../economie/dette';
import { laBanque } from '../economie/preteurs';
import type { EtatPartie } from '../ordonnanceur/ordonnanceur';
import type { Parametres } from '../parametres';
import { joursDuMois, premierJourDuMois } from '../temps/calendrier';
import type { EtatDuJournal } from './bilan-du-mois';
import type { LireModule } from './commandes-de-foret';
import { creerVerificationDesPrets, lirePretDemande, prochaineEcheance, type EtatDesEmprunts, type NatureDePret } from './emprunts';
import { scierieNommee, MODULE_DE_LA_SCIERIE, type EtatDeLaScierieDuJoueur } from './exploitants';
import type { Monde } from './monde';
import { rangDuMois, type MouvementDuMois } from './mouvements-du-joueur';
import { rangDuCompte, type EtatDeLEconomie, type EtatDesContrats, type Poste } from './ordres';
import type { EtatDesForets, NomDeNouvelle, Nouvelle, Promesse } from './proprietes';
import { creerPatrimoineDuJoueur } from './patrimoine-du-joueur';
import { creerValeurDesScieries } from './valeur-des-scieries';

const M2_PAR_HA = 10_000; // constante : unité de surface
const MOIS_PAR_AN = 12; // constante : calendrier
const JOURS_A_VENIR = 60; // constante : D-0270 point 2, paiements à venir sur 60 jours

export interface PointDeLaCourbe<Date = number> {
  jour: Date;
  tresorerieCentimes: Centimes;
  valeurNetteCentimes: Centimes;
}

export interface PaiementAVenir<Date = number> {
  jour: Date;
  // Plusieurs paiements du même poste dans le mois, jusqu'à ce jour ; null pour un seul.
  jusquAu: Date | null;
  poste: Poste;
  unite: number | null;
  // Positif : le joueur encaisse.
  montantCentimes: Centimes;
}

type UnPaiement = Omit<PaiementAVenir, 'jusquAu'>;

export interface ForetDuPatrimoine<Date = number> {
  unite: number;
  surfaceHa: number;
  acheteeLe: Date;
  prixDAchatCentimes: Centimes;
  valeurComptableCentimes: Centimes;
  valeurDeMarcheCentimes: Centimes;
  saisie: boolean;
}

export interface VueDesFinances<Date = number> {
  tresorerieCentimes: Centimes;
  disponibleCentimes: Centimes;
  valeurNetteCentimes: Centimes;
  courbe: PointDeLaCourbe<Date>[];
  // Le mois en cours, puis les précédents.
  mois: { mois: Date; mouvements: { poste: Poste; montantCentimes: Centimes }[] }[];
  aVenir: PaiementAVenir<Date>[];
  // Ventes conclues, pas encore payées, à toute échéance (U-0103).
  creancesCentimes: Centimes;
  patrimoine: ForetDuPatrimoine<Date>[];
  scieries: { rang: number; acheteeLe: Date; prixDAchatCentimes: Centimes; valeurComptableCentimes: Centimes }[];
  // Machines de ses équipes, à leur valeur comptable.
  materielCentimes: Centimes;
  depotCentimes: Centimes;
  // Pistes changées en routes empierrées.
  desserteCentimes: Centimes;
  // Bois acheté par ses scieries, au prix payé, et ce qu'elle en doit encore.
  boisAcheteCentimes: Centimes;
  boisAPayerCentimes: Centimes;
  emprunts: VueDesEmprunts<Date>;
  // S1 (D-0309 P11), en tonnes de CO2 gardées par les arbres sur pied.
  carboneTonnes: number;
}

export interface PretEnCours<Date = number> {
  signeLe: Date;
  nature: NatureDePret;
  montantCentimes: Centimes;
  restantDuCentimes: Centimes;
  tauxAnnuel: number;
  dureeAnnees: number;
  prochaineEcheance: { jour: Date; montantCentimes: Centimes };
}

export interface VueDesEmprunts<Date = number> {
  // Taux d'un prêt signé aujourd'hui.
  tauxAnnuel: number;
  partDesActifs: number;
  // Ce que la banque prêterait encore, sans achat.
  capaciteCentimes: Centimes;
  dureeAnnees: [min: number, max: number];
  prets: PretEnCours<Date>[];
  // Échéances en retard ; `saisieLe` : jour où la banque se servira.
  impayeCentimes: Centimes;
  saisieLe: Date | null;
  choix: number[];
}

export interface SimulationDePret {
  montantCentimes: Centimes;
  dureeAnnees: number;
  tauxAnnuel: number;
  mensualiteCentimes: Centimes;
  coutCentimes: Centimes;
}

export interface VueDuJournal<Date = number> {
  // Les plus récents d'abord.
  evenements: { jour: Date; rang: number; unite: number | null; scierie?: number; equipe?: number; nom: NomDeNouvelle; montant?: Centimes }[];
  bilans: { annee: number; entreesCentimes: Centimes; sortiesCentimes: Centimes; evenements: Partial<Record<NomDeNouvelle, number>> }[];
}

const lecteur = (etat: EtatPartie): LireModule => <T>(module: string) => etat.modules[module] as T;

const premierDuMoisSuivant = (jour: number) => premierJourDuMois(jour) + joursDuMois(jour);

export function creerVueDesFinances(monde: () => Monde, p: Parametres) {
  const biensDuJoueur = creerPatrimoineDuJoueur(monde, p);
  const valeursDesScieries = creerValeurDesScieries(p);
  const { dureePermise } = creerVerificationDesPrets(monde, p);

  const achatsAvecPret = (promesses: Promesse[]) => promesses.filter((v) => v.acheteur === monde().joueur && v.pret !== null);

  // Une scierie encaisse et paie presque chaque jour : une ligne par poste et par mois suffit.
  function regrouper(paiements: UnPaiement[]): PaiementAVenir[] {
    const lignes = new Map<string, PaiementAVenir>();
    for (const paiement of [...paiements].sort((a, b) => a.jour - b.jour)) {
      const cle = `${paiement.poste}|${paiement.unite}|${rangDuMois(paiement.jour)}`;
      const deja = lignes.get(cle);
      lignes.set(cle, deja === undefined ? { ...paiement, jusquAu: null } : { ...deja, jusquAu: paiement.jour === deja.jour ? deja.jusquAu : paiement.jour, montantCentimes: deja.montantCentimes + paiement.montantCentimes });
    }
    return [...lignes.values()];
  }

  // Les deux prochaines échéances de chaque prêt suffisent à couvrir JOURS_A_VENIR.
  function echeancesDesPrets(etat: EtatPartie): UnPaiement[] {
    const { prets } = etat.modules.emprunts as EtatDesEmprunts;
    const jour = premierDuMoisSuivant(etat.jourCourant);
    return prets.flatMap((pret) => {
      const montant = prochaineEcheance(pret);
      const dates = pret.echeancesRestantes > 1 ? [jour, premierDuMoisSuivant(jour)] : [jour];
      return dates.map((date) => ({ jour: date, poste: 'echeance_de_pret' as const, unite: null, montantCentimes: -montant }));
    });
  }

  function paiementsAVenir(etat: EtatPartie): PaiementAVenir[] {
    const { joueur } = monde();
    const { echeances } = etat.modules.contrats as EtatDesContrats;
    const { promesses } = etat.modules.forets as EtatDesForets;
    const programmes = echeances.filter((e) => e.de === joueur || e.vers === joueur).map(({ jour, de, montant, motif }) => ({
      jour, poste: motif!.poste, unite: motif!.unite ?? null, montantCentimes: de === joueur ? -montant : montant,
    }));
    const achats = promesses.filter((v) => v.acheteur === joueur).flatMap(({ signatureLe: jour, unite, prix, frais }): UnPaiement[] => [
      { jour, poste: 'achat_de_foret', unite, montantCentimes: -prix },
      { jour, poste: 'frais_d_achat', unite, montantCentimes: -frais },
    ]);
    const versements = achatsAvecPret(promesses).map(({ signatureLe: jour, unite, pret }): UnPaiement => ({ jour, poste: 'pret_recu', unite, montantCentimes: pret!.montant }));
    const limite = etat.jourCourant + JOURS_A_VENIR;
    return regrouper([...programmes, ...versements, ...achats, ...echeancesDesPrets(etat)].filter((a) => a.jour <= limite));
  }

  function parMois(mouvements: MouvementDuMois[], jour: number): VueDesFinances['mois'] {
    const mois = [...new Set(mouvements.map((m) => m.mois))].filter((m) => rangDuMois(m) >= rangDuMois(jour) - 1).sort((a, b) => b - a);
    return mois.map((m) => ({ mois: m, mouvements: mouvements.filter((x) => x.mois === m).map(({ poste, montant }) => ({ poste, montantCentimes: montant })) }));
  }

  function patrimoine(etat: EtatPartie): ForetDuPatrimoine[] {
    const forets = etat.modules.forets as EtatDesForets;
    return biensDuJoueur.foretsDuJoueur(forets).map((unite) => {
      const { surfaceM2 } = monde().unites[unite];
      const { jour, prix } = forets.achetees[unite];
      return {
        unite,
        surfaceHa: surfaceM2 / M2_PAR_HA,
        acheteeLe: jour,
        prixDAchatCentimes: prix,
        // D-0234 n'amortit pas une forêt : elle reste à son prix d'achat dans les comptes.
        valeurComptableCentimes: prix,
        valeurDeMarcheCentimes: biensDuJoueur.valeurDeMarche(lecteur(etat), unite, etat.jourCourant),
        saisie: forets.saisies.includes(unite),
      };
    });
  }

  function scieries(etat: EtatPartie): VueDesFinances['scieries'] {
    return (etat.modules[MODULE_DE_LA_SCIERIE] as EtatDeLaScierieDuJoueur).possedees.map(({ scierie: id, acheteeLe, prix }) => {
      const scierie = scierieNommee(lecteur(etat), monde(), id);
      return { rang: scierie.rang, acheteeLe, prixDAchatCentimes: prix, valeurComptableCentimes: valeursDesScieries.comptable(scierie, etat.jourCourant, lecteur(etat)) };
    });
  }

  const tauxDUnNouveauPret = (etat: EtatPartie) => (etat.modules.emprunts as EtatDesEmprunts).tauxAnnuel + laBanque(p).ecart_taux;

  function emprunts(etat: EtatPartie): VueDesEmprunts {
    const { prets, impayeCentimes, saisieLe, choix } = etat.modules.emprunts as EtatDesEmprunts;
    const tauxAnnuel = tauxDUnNouveauPret(etat);
    const [min, max] = laBanque(p).duree_ans;
    return {
      tauxAnnuel,
      partDesActifs: laBanque(p).plafond_part_actifs,
      capaciteCentimes: impayeCentimes > 0 ? 0 : biensDuJoueur.capaciteDEmprunt(lecteur(etat), etat.jourCourant),
      dureeAnnees: [min, max],
      prets: prets.map((pret) => ({
        signeLe: pret.signeLe,
        nature: pret.nature,
        montantCentimes: pret.montant,
        restantDuCentimes: pret.restantDu,
        tauxAnnuel: pret.tauxAnnuel,
        dureeAnnees: pret.dureeAnnees,
        prochaineEcheance: { jour: premierDuMoisSuivant(etat.jourCourant), montantCentimes: prochaineEcheance(pret) },
      })),
      impayeCentimes,
      saisieLe,
      choix,
    };
  }

  return {
    valeurNette: biensDuJoueur.valeurNette,

    vueDesFinances(etat: EtatPartie, disponibleCentimes: Centimes): VueDesFinances {
      const lire = lecteur(etat);
      const { soldes, mouvements } = lire<EtatDeLEconomie>('economie');
      const tresorerieCentimes = soldes[rangDuCompte(monde(), monde().joueur)];
      const aujourdhui = { jour: etat.jourCourant, tresorerieCentimes, valeurNetteCentimes: biensDuJoueur.valeurNette(lire, etat.jourCourant) };
      return {
        tresorerieCentimes,
        disponibleCentimes,
        valeurNetteCentimes: aujourdhui.valeurNetteCentimes,
        courbe: [...lire<EtatDuJournal>('journal').joueur, aujourdhui],
        mois: parMois(mouvements.parMois, etat.jourCourant),
        aVenir: paiementsAVenir(etat),
        creancesCentimes: biensDuJoueur.creances(lire),
        patrimoine: patrimoine(etat),
        scieries: scieries(etat),
        materielCentimes: biensDuJoueur.valeurDuMateriel(lire, etat.jourCourant),
        depotCentimes: biensDuJoueur.valeurDesDepots(lire, etat.jourCourant),
        desserteCentimes: biensDuJoueur.valeurDesRenforcements(lire, etat.jourCourant),
        boisAcheteCentimes: biensDuJoueur.valeurDuBoisAchete(lire),
        boisAPayerCentimes: biensDuJoueur.boisAPayer(lire),
        carboneTonnes: biensDuJoueur.scoreCarbone(lire),
        emprunts: emprunts(etat),
      };
    },

    // D-0270 point 4 : ce que coûterait un prêt. null si la demande sort des bornes.
    simulerUnPret(etat: EtatPartie, montantCentimes: Centimes, dureeAnnees: number): SimulationDePret | null {
      if (lirePretDemande({ montant: montantCentimes, dureeAnnees }) === null || !dureePermise(dureeAnnees)) return null;
      const tauxAnnuel = tauxDUnNouveauPret(etat);
      const parMoisCentimes = mensualite(montantCentimes, tauxAnnuel, dureeAnnees);
      return { montantCentimes, dureeAnnees, tauxAnnuel, mensualiteCentimes: parMoisCentimes, coutCentimes: parMoisCentimes * dureeAnnees * MOIS_PAR_AN - montantCentimes };
    },

    vueDuJournal(etat: EtatPartie): VueDuJournal {
      const { nouvelles, bilans } = etat.modules.forets as EtatDesForets;
      const { parAnnee } = (etat.modules.economie as EtatDeLEconomie).mouvements;
      return {
        evenements: nouvelles.map((nouvelle: Nouvelle, rang) => ({ ...nouvelle, rang })).reverse(),
        bilans: Object.entries(bilans).map(([annee, evenements]) => {
          const argent = parAnnee.find((a) => a.annee === Number(annee));
          return { annee: Number(annee), entreesCentimes: argent?.entrees ?? 0, sortiesCentimes: argent?.sorties ?? 0, evenements };
        }).sort((a, b) => b.annee - a.annee),
      };
    },
  };
}
