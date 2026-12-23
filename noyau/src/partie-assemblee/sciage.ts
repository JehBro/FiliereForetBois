// Modules « plans » et « scierie » : le plan de la semaine, puis le sciage de chaque jour.
//
// D-0160 S2, D-0215 J3 : le plan se fait le mardi pour la semaine suivante, dans la limite
// de la capacité. D-0243 : rendements en chaîne. Les sciages partent sur le marché national.

import { appliquerTaux } from '../argent/argent';
import { ecartEnCloche } from '../calcul/cloche';
import { versM3, type Volume } from '../foret/grandeurs';
import type { ContexteDePas, ModuleDuNoyau } from '../ordonnanceur/ordonnanceur';
import { lireNombre, lireTable, valeurDeLaTable, type Parametres } from '../parametres';
import { estLeJourDuPlan, planDeLaSemaine, semaineDuPlan } from '../supply/pilotage';
import { jourDeLaSemaine } from '../temps/calendrier';
import type { Monde, Scierie } from './monde';
import { EXTERIEUR, payer, payerPlusTard, tirage } from './ordres';
import { lotsDuParc, type EtatDesStocks } from './stocks-et-transport';
import type { QualiteSciable } from './valeurs';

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
}

const JOURS_OUVRES = 5; // constante : du lundi au vendredi

export function creerPlans(monde: () => Monde, p: Parametres): ModuleDuNoyau {
  // Volume voulu : tout le bois que la scierie possède ; le débit réel s'écarte un peu du plan.
  function planifier(scierie: Scierie, contexte: ContexteDePas): PlanDeSciage {
    const bois = contexte.lire<EtatDesStocks>('stocks').lots.filter((l) => l.proprietaire === scierie.id).reduce((s, l) => s + l.volume, 0);
    const semaine = planDeLaSemaine(bois, scierie.capaciteJour * JOURS_OUVRES);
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
      return { plans: [...enCours, ...monde().scieries.map((s) => planifier(s, contexte))] };
    },
  };
}

export function creerScieries(monde: () => Monde, p: Parametres): ModuleDuNoyau {
  // Le bois du parc, du plus ancien au plus récent, jusqu'au volume du plan.
  function scier(scierie: Scierie, voulu: Volume, contexte: ContexteDePas): Volume {
    const prises: { lot: number; volume: Volume }[] = [];
    let reste = voulu;
    let recette = 0;
    let connexes = 0;
    let transforme = 0;
    for (const lot of lotsDuParc(contexte.lire<EtatDesStocks>('stocks'), scierie)) {
      if (reste === 0) break;
      const volume = Math.min(reste, lot.volume);
      reste -= volume;
      prises.push({ lot: lot.id, volume });
      const scie = monde().essences[lot.essence].scie!;
      recette += versM3(volume) * scie.partSciee * scie.prixSciagesM3[lot.qualite as QualiteSciable];
      connexes += versM3(volume) * scie.connexesM3;
      transforme += versM3(volume) * scie.partTransformee;
    }
    if (prises.length === 0) return 0;
    contexte.ordonner('stocks', { type: 'scier', prises });
    payer(contexte, { de: scierie.id, vers: EXTERIEUR, montant: Math.round(transforme * scierie.coutTransformationM3) });
    const delai = valeurDeLaTable(lireTable(p, 'delai_paiement_jours'), 'sciages_et_transformes', 'delai_paiement_jours');
    payerPlusTard(contexte, delai, { de: EXTERIEUR, vers: scierie.id, montant: Math.round(recette) });
    // D-0288 P7 : les acheteurs d'industrie prennent aussi les connexes.
    payerPlusTard(contexte, delai, { de: monde().industriels[scierie.rang % monde().industriels.length], vers: scierie.id, montant: Math.round(connexes) });
    payerPlusTard(contexte, delai, { de: scierie.id, vers: EXTERIEUR, montant: appliquerTaux(Math.round(recette + connexes), monde().tauxCvo.scierie) });
    return voulu - reste;
  }

  return {
    nom: 'scierie',
    rythme: 'jour',
    etape: 'scierie',
    etatInitial: (): EtatDesScieries => ({ consomme: 0 }),
    agir(etat, contexte) {
      const { jourDeJeu } = contexte;
      if (jourDeLaSemaine(jourDeJeu, p) >= JOURS_OUVRES) return etat;
      const { plans } = contexte.lire<EtatDesPlans>('plans');
      let { consomme } = etat as EtatDesScieries;
      for (const scierie of monde().scieries) {
        const plan = plans.find((pl) => pl.scierie === scierie.id && pl.premierJour <= jourDeJeu && jourDeJeu <= pl.dernierJour);
        if (plan !== undefined) consomme += scier(scierie, plan.volumeParJour, contexte);
      }
      return { consomme };
    },
  };
}
