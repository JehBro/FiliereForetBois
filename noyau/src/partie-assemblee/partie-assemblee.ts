// La partie complète : tous les modules du noyau branchés ensemble (ARCHITECTURE §5.2,
// §5.3, D-0215), et les bilans qui prouvent que rien ne se perd.
//
// Le monde ne se construit qu'au premier besoin : la liste des modules se lit sans bassin.

import type { Centimes } from '../argent/argent';
import type { PaquetDeBassin } from '../bassin/format';
import type { Volume } from '../foret/grandeurs';
import type { BoisDuBassin, Consigne } from '../supply/consignes';
import { creerCroissance, foretDeDepart } from '../foret/module-croissance';
import { etatInitial, type EtatPartie, type ModuleDuNoyau } from '../ordonnanceur/ordonnanceur';
import type { Parametres } from '../parametres';
import { creerAleasDeLaPartie } from './aleas-de-la-partie';
import { creerContrats, creerEconomie } from './argent-de-la-partie';
import { creerReglementation } from './autorisations';
import { creerJournalDuMois } from './bilan-du-mois';
import { creerBots } from './bots';
import { consignesDuJoueur, creerConsignes, type EtatDesConsignes } from './consignes-du-joueur';
import { creerEmprunts, creerVerificationDesPrets, type CommandeDePret } from './emprunts';
import { disponibleDuJoueur } from './commandes-de-foret';
import { creerScierieDuJoueur, creerVerificationDesScieries, type CommandeDeScierie } from './scierie-du-joueur';
import { creerExploitation, type EtatDeLExploitation } from './chantiers';
import { creerForets } from './marche-des-forets';
import { creerMarche, type EtatDuMarche } from './marche-du-bois';
import { creerMonde, type Monde, type QualiteParEssence } from './monde';
import type { EtatDeLEconomie } from './ordres';
import { creerParcDesScieries } from './parc-des-scieries';
import { creerPlans, creerScieries, type EtatDesScieries } from './sciage';
import { creerVueDesFinances } from './vue-des-finances';
import { creerVueDesScieries } from './vue-des-scieries';
import { creerVueDesParcelles } from './vue-des-parcelles';
import { positionDansLAnnee } from '../temps/calendrier';
import { delaiAvantPerte } from '../supply/delai-avant-perte';
import { creerStocks, degradationDuMonde, type EtatDesStocks } from './stocks-et-transport';

export type { ForetAVendre, SituationDuJoueur, VueDeParcelle } from './vue-des-parcelles';

export interface BassinDeLaPartie {
  paquet: PaquetDeBassin;
  region: string;
  qualites: QualiteParEssence;
}

export interface BilanMatiere {
  stockInitial: Volume;
  abattu: Volume;
  entre: Volume;
  enStock: Volume;
  consomme: Volume;
  sorti: Volume;
  perdu: Volume;
}

export interface BilanArgent {
  tresoreriesInitiales: Record<string, Centimes>;
  tresoreries: Record<string, Centimes>;
  fluxExterieurs: Centimes;
}

export function assemblerLaPartie(bassin: () => BassinDeLaPartie, parametres: Parametres) {
  let construit: Monde | undefined;
  const monde = (): Monde => {
    if (construit === undefined) {
      const { paquet, region, qualites } = bassin();
      construit = creerMonde(paquet, region, qualites, parametres);
    }
    return construit;
  };

  const finances = creerVueDesFinances(monde, parametres);
  const prets = creerVerificationDesPrets(monde, parametres);
  const refusDeScierie = creerVerificationDesScieries(monde, parametres, (lire) => disponibleDuJoueur(lire, monde()));
  const reglementation = creerReglementation(monde, parametres);
  const modules: ModuleDuNoyau[] = [
    creerConsignes(parametres),
    creerCroissance(() => foretDeDepart(bassin().paquet, bassin().region, parametres)),
    creerPlans(monde, parametres),
    creerAleasDeLaPartie(parametres),
    creerParcDesScieries(monde, parametres, refusDeScierie),
    creerScierieDuJoueur(monde, parametres, refusDeScierie),
    creerForets(monde, parametres),
    creerBots(monde, parametres),
    reglementation,
    creerMarche(monde, parametres),
    creerContrats(),
    creerExploitation(monde, parametres),
    creerStocks(monde, parametres),
    creerScieries(monde, parametres),
    creerEconomie(monde, parametres),
    creerEmprunts(monde, parametres),
    creerJournalDuMois(monde, finances.valeurNette),
  ];

  const parcelles = creerVueDesParcelles(monde, parametres, reglementation);

  return {
    monde,
    modules: () => modules,
    boisDuBassin: (): BoisDuBassin => ({ essences: Object.keys(monde().essences), classesDeDiametre: monde().classesDeDiametre }),
    consignes: (etat: EtatPartie, joueur: string): Consigne[] => consignesDuJoueur(etat.modules.consignes as EtatDesConsignes, joueur, parametres),
    // D-0299 P5 : ce que vaut aujourd'hui le délai « automatique » de C1, essence par essence.
    delaisDeVente: (etat: EtatPartie): Record<string, number> => {
      const lois = degradationDuMonde(monde(), parametres);
      return Object.fromEntries(Object.keys(monde().essences).map((essence) => [essence, delaiAvantPerte(essence, positionDansLAnnee(etat.jourCourant).mois, lois)]));
    },
    ...parcelles,
    valeurNette: (etat: EtatPartie) => finances.valeurNette(<T>(module: string) => etat.modules[module] as T, etat.jourCourant),
    finances: (etat: EtatPartie) => finances.vueDesFinances(etat, parcelles.situationDuJoueur(etat).disponibleCentimes),
    refusDuPret: (etat: EtatPartie, commande: CommandeDePret) => prets.refus(commande, etat.jourCourant, <T>(module: string) => etat.modules[module] as T),
    refusDeScierie: (etat: EtatPartie, commande: CommandeDeScierie) => refusDeScierie(commande, etat.jourCourant, <T>(module: string) => etat.modules[module] as T),
    ...creerVueDesScieries(monde, parametres),
    simulerUnPret: finances.simulerUnPret,
    journalDuJoueur: finances.vueDuJournal,
    nouvellePartie: (graine: number, jourDeDepart = 0): EtatPartie => etatInitial(modules, graine, jourDeDepart),

    // Ni import ni export de bois rond, hors le bois du vendeur d'une scierie.
    bilanMatiere(etat: EtatPartie): BilanMatiere {
      const stocks = etat.modules.stocks as EtatDesStocks;
      const exploitation = etat.modules.exploitation as EtatDeLExploitation;
      const { consomme } = etat.modules.scierie as EtatDesScieries;
      return {
        stockInitial: stocks.stockInitial,
        abattu: exploitation.abattu,
        entre: 0,
        enStock: stocks.lots.reduce((s, l) => s + l.volume, 0),
        consomme: consomme + exploitation.consommeParLIndustrie,
        sorti: stocks.sorti,
        perdu: stocks.perdu,
      };
    },

    bilanArgent(etat: EtatPartie): BilanArgent {
      const { soldes, fluxExterieurs } = etat.modules.economie as EtatDeLEconomie;
      return { tresoreriesInitiales: { ...monde().tresoreriesDeDepart }, tresoreries: Object.fromEntries([...monde().rangsDesComptes].map(([acteur, rang]) => [acteur, soldes[rang]])), fluxExterieurs };
    },

    transactions(etat: EtatPartie): { jourDeJeu: number; vendeur: string; acheteur: string; prixCentimes: Centimes }[] {
      return (etat.modules.marche as EtatDuMarche).ventes.map((v) => ({ jourDeJeu: v.jour, vendeur: v.vendeur, acheteur: v.acheteur, prixCentimes: v.prix }));
    },
  };
}
