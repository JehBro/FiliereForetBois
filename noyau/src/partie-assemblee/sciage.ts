// Modules « plans » et « scierie » : le plan de la semaine, puis le sciage de chaque jour.
//
// D-0160 S2, D-0215 J3 : le plan se fait le mardi pour la semaine suivante, dans la limite
// de la capacité. D-0243 : rendements en chaîne. Les sciages partent sur le marché national.

import { appliquerTaux, type Centimes } from '../argent/argent';
import { ecartEnCloche } from '../calcul/cloche';
import { versM3, type Volume } from '../foret/grandeurs';
import type { ContexteDePas, ModuleDuNoyau } from '../ordonnanceur/ordonnanceur';
import { lireNombre, lireTable, valeurDeLaTable, type Parametres } from '../parametres';
import { estLeJourDuPlan, planDeLaSemaine, semaineDuPlan } from '../supply/pilotage';
import { estPremierJourDeLAnnee, estPremierJourDuMois, jourDeLaSemaine, premierJourDuMois } from '../temps/calendrier';
import { exploitantDe, scieriesOuvertes, type MoisDeSciage } from './exploitants';
import { ajouterALaFamille, AUCUN_SCIAGE, creerMarcheDesSciages, prixDuSciageM3, type EtatDesSciages, type ParFamille } from './marche-des-sciages';
import type { Monde, Scierie } from './monde';
import { EXTERIEUR, payer, payerPlusTard, tirage } from './ordres';
import { lotsDuParc, type EtatDesStocks } from './stocks-et-transport';
import type { QualiteSciable } from './valeurs';
import { creerValeurDesScieries } from './valeur-des-scieries';

export interface PlanDeSciage {
  scierie: string;
  premierJour: number;
  dernierJour: number;
  volumeParJour: Volume;
}

export interface EtatDesPlans {
  plans: PlanDeSciage[];
}

export interface EtatDesScieries {
  consomme: Volume; // bois rond scié depuis le début de la partie
  sciages: EtatDesSciages;
  // La scierie du joueur : son dernier jour de sciage et ses derniers mois, du plus ancien au plus récent.
  duJoueur: { dernierJour: JourDeSciage | null; mois: MoisDeSciage[] };
  // Par scierie, depuis le 1er janvier : ventes moins bois, transformation et contributions.
  margesDeLAnnee: Record<string, Centimes>;
}

export interface JourDeSciage {
  jour: number;
  prevuM3: number;
  scieM3: number;
  sciagesM3: number;
  connexesM3: number;
}

const JOURS_OUVRES = 5; // constante : du lundi au vendredi

export function creerPlans(monde: () => Monde, p: Parametres): ModuleDuNoyau {
  const valeurs = creerValeurDesScieries(p);

  // Volume voulu : tout le bois que la scierie possède ; le débit réel s'écarte un peu du plan.
  function planifier(scierie: Scierie, contexte: ContexteDePas): PlanDeSciage {
    const bois = contexte.lire<EtatDesStocks>('stocks').lots.filter((l) => l.proprietaire === exploitantDe(contexte.lire, monde(), scierie)).reduce((s, l) => s + l.volume, 0);
    const semaine = planDeLaSemaine(bois, valeurs.capaciteJour(scierie, contexte.jourDeJeu, contexte.lire) * JOURS_OUVRES);
    const ecart = lireNombre(p, 'variabilite_debit_semaine') * ecartEnCloche(() => tirage(contexte).uniforme());
    const volumeParJour = Math.max(0, Math.round((semaine * (1 + ecart)) / JOURS_OUVRES));
    return { scierie: scierie.id, ...semaineDuPlan(contexte.jourDeJeu, lireNombre(p, 'jour_semaine_depart')), volumeParJour };
  }

  return {
    nom: 'plans',
    rythme: 'semaine',
    // La première semaine a son plan : la scierie tourne quand la partie commence.
    etatInitial: (jourDeDepart): EtatDesPlans => ({
      plans: monde().scieries.map((s) => ({ scierie: s.id, premierJour: jourDeDepart, dernierJour: jourDeDepart + JOURS_OUVRES + 1, volumeParJour: s.capaciteJour })),
    }),
    agir(etat, contexte) {
      const { jourDeJeu } = contexte;
      if (!estLeJourDuPlan(jourDeJeu, lireNombre(p, 'jour_semaine_depart'), lireNombre(p, 'jour_plan_hebdo'))) return etat;
      const enCours = (etat as EtatDesPlans).plans.filter((plan) => plan.dernierJour >= jourDeJeu);
      return { plans: [...enCours, ...scieriesOuvertes(contexte.lire, monde()).map((s) => planifier(s, contexte))] };
    },
  };
}

type BilanDuSciage = Omit<MoisDeSciage, 'mois'> & { connexesM3: number };

interface Sciage {
  scie: Volume;
  marge: Centimes;
  produitCeMois: ParFamille;
  bilan: BilanDuSciage;
}

const MOIS_GARDES = 12; // constante : technique, un an de coûts de revient

function noter({ mois }: EtatDesScieries['duJoueur'], { connexesM3, ...bilan }: BilanDuSciage, prevuM3: number, jour: number): EtatDesScieries['duJoueur'] {
  const premier = premierJourDuMois(jour);
  const enCours = mois.find((m) => m.mois === premier);
  const cumul = { mois: premier, ...bilan };
  if (enCours !== undefined) for (const cle of Object.keys(bilan) as (keyof typeof bilan)[]) cumul[cle] += enCours[cle];
  return {
    dernierJour: { jour, prevuM3, scieM3: bilan.scieM3, sciagesM3: bilan.sciagesM3, connexesM3 },
    mois: [...mois.filter((m) => m !== enCours), cumul].slice(-MOIS_GARDES),
  };
}

export function creerScieries(monde: () => Monde, p: Parametres): ModuleDuNoyau {
  const marche = creerMarcheDesSciages(monde, p);

  // Le bois du parc, du plus ancien au plus récent, jusqu'au volume du plan.
  function scier(scierie: Scierie, voulu: Volume, sciages: EtatDesSciages, contexte: ContexteDePas): Sciage {
    const exploitant = exploitantDe(contexte.lire, monde(), scierie);
    let { produitCeMois } = sciages;
    const prises: { lot: number; volume: Volume }[] = [];
    let reste = voulu;
    let recette = 0;
    let connexes = 0;
    let transforme = 0;
    let sciagesM3Total = 0;
    let bois = 0;
    for (const lot of lotsDuParc(contexte.lire<EtatDesStocks>('stocks'), exploitant)) {
      if (reste === 0) break;
      const volume = Math.min(reste, lot.volume);
      reste -= volume;
      prises.push({ lot: lot.id, volume });
      const scie = monde().essences[lot.essence].scie!;
      const qualite = lot.qualite as QualiteSciable;
      const sciagesM3 = versM3(volume) * scie.partSciee;
      recette += sciagesM3 * prixDuSciageM3(scie, qualite, sciages);
      produitCeMois = ajouterALaFamille(produitCeMois, scie.familles[qualite], sciagesM3);
      connexes += versM3(volume) * scie.connexesM3;
      transforme += versM3(volume) * scie.partTransformee;
      sciagesM3Total += sciagesM3;
      bois += versM3(volume) * (lot.coutM3 ?? 0);
    }
    const scieM3 = versM3(voulu - reste);
    const transformation = Math.round(transforme * scierie.coutTransformationM3);
    const bilan: BilanDuSciage = {
      scieM3, sciagesM3: sciagesM3Total, connexesM3: scieM3 - transforme,
      boisCentimes: Math.round(bois), transformationCentimes: transformation, ventesCentimes: Math.round(recette), connexesCentimes: Math.round(connexes),
    };
    if (prises.length === 0) return { scie: 0, marge: 0, produitCeMois, bilan };
    contexte.ordonner('stocks', { type: 'scier', prises });
    payer(contexte, { de: exploitant, vers: EXTERIEUR, montant: transformation, motif: { poste: 'sciage' } });
    const delai = valeurDeLaTable(lireTable(p, 'delai_paiement_jours'), 'sciages_et_transformes', 'delai_paiement_jours');
    payerPlusTard(contexte, delai, { de: EXTERIEUR, vers: exploitant, montant: Math.round(recette), motif: { poste: 'vente_de_sciages' } });
    // D-0288 P7 : les acheteurs d'industrie prennent aussi les connexes.
    payerPlusTard(contexte, delai, { de: monde().industriels[scierie.rang % monde().industriels.length], vers: exploitant, montant: Math.round(connexes), motif: { poste: 'vente_de_connexes' } });
    const contributions = appliquerTaux(Math.round(recette + connexes), monde().tauxCvo.scierie);
    payerPlusTard(contexte, delai, { de: exploitant, vers: EXTERIEUR, montant: contributions, motif: { poste: 'contributions' } });
    return { scie: voulu - reste, marge: Math.round(recette + connexes - bois) - transformation - contributions, produitCeMois, bilan };
  }

  return {
    nom: 'scierie',
    rythme: 'jour',
    etape: 'scierie',
    etatInitial: (): EtatDesScieries => ({ consomme: 0, sciages: AUCUN_SCIAGE, duJoueur: { dernierJour: null, mois: [] }, margesDeLAnnee: {} }),
    agir(etat, contexte) {
      const { jourDeJeu } = contexte;
      let { consomme, sciages, duJoueur } = etat as EtatDesScieries;
      const margesDeLAnnee = estPremierJourDeLAnnee(jourDeJeu) ? {} : { ...(etat as EtatDesScieries).margesDeLAnnee };
      if (estPremierJourDuMois(jourDeJeu)) sciages = marche.cloreLeMois(sciages, jourDeJeu);
      if (jourDeLaSemaine(jourDeJeu, p) >= JOURS_OUVRES) return { consomme, sciages, duJoueur, margesDeLAnnee };
      const { plans } = contexte.lire<EtatDesPlans>('plans');
      for (const scierie of scieriesOuvertes(contexte.lire, monde())) {
        const plan = plans.find((pl) => pl.scierie === scierie.id && pl.premierJour <= jourDeJeu && jourDeJeu <= pl.dernierJour);
        if (plan === undefined) continue;
        const { scie, marge, produitCeMois, bilan } = scier(scierie, plan.volumeParJour, sciages, contexte);
        consomme += scie;
        margesDeLAnnee[scierie.id] = (margesDeLAnnee[scierie.id] ?? 0) + marge;
        sciages = { ...sciages, produitCeMois };
        if (exploitantDe(contexte.lire, monde(), scierie) === monde().joueur) duJoueur = noter(duJoueur, bilan, versM3(plan.volumeParJour), jourDeJeu);
      }
      return { consomme, sciages, duJoueur, margesDeLAnnee };
    },
  };
}
