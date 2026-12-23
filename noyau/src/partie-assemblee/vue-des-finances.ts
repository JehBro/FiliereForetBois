// Ce que le joueur voit de son argent et de son passé (V8, V9, V10 ; D-0268 à D-0270).

import { appliquerTaux, tauxEnDixMilliemes, type Centimes } from '../argent/argent';
import { mensualite } from '../economie/dette';
import type { EtatDeLaForet } from '../foret/module-croissance';
import type { EtatPartie } from '../ordonnanceur/ordonnanceur';
import { lireListe, lireNombre, type Parametres } from '../parametres';
import type { EtatDuJournal } from './bilan-du-mois';
import type { LireModule } from './commandes-de-foret';
import type { Monde } from './monde';
import { rangDuMois, type MouvementDuMois } from './mouvements-du-joueur';
import { rangDuCompte, type EtatDeLEconomie, type EtatDesContrats, type Poste } from './ordres';
import type { EtatDesForets, NomDeNouvelle, Nouvelle } from './proprietes';
import { creerValeurDesForets } from './valeur-des-forets';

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
  poste: Poste;
  unite: number | null;
  // Positif : le joueur encaisse.
  montantCentimes: Centimes;
}

export interface ForetDuPatrimoine<Date = number> {
  unite: number;
  surfaceHa: number;
  acheteeLe: Date;
  prixDAchatCentimes: Centimes;
  valeurComptableCentimes: Centimes;
  valeurDeMarcheCentimes: Centimes;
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
  emprunts: { tauxAnnuel: number; plafondCentimes: Centimes; partDesActifs: number; dureeAnnees: [min: number, max: number] };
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
  evenements: { jour: Date; rang: number; unite: number; nom: NomDeNouvelle; montant?: Centimes }[];
  bilans: { annee: number; entreesCentimes: Centimes; sortiesCentimes: Centimes; evenements: Partial<Record<NomDeNouvelle, number>> }[];
}

export function creerVueDesFinances(monde: () => Monde, p: Parametres) {
  const valeurs = creerValeurDesForets(monde, p);

  // D-0026, D-0063. Les ventes pas encore payées n'y sont pas : elles se lisent à part (U-0103).
  function valeurNette(lire: LireModule, jour: number): Centimes {
    const forets = lire<EtatDesForets>('forets');
    const { unites } = lire<EtatDeLaForet>('croissance');
    const valeurDesForets = foretsDuJoueur(forets).reduce((s, rang) => s + valeurs.valeurDeMarche(unites[rang], rang, forets.ventes, jour), 0);
    return lire<EtatDeLEconomie>('economie').soldes[rangDuCompte(monde(), monde().joueur)] + valeurDesForets;
  }

  const foretsDuJoueur = ({ acquises }: EtatDesForets) => Object.keys(acquises).filter((unite) => acquises[unite] === monde().joueur).map(Number);

  function paiementsAVenir(etat: EtatPartie): PaiementAVenir[] {
    const { joueur } = monde();
    const { echeances } = etat.modules.contrats as EtatDesContrats;
    const { promesses } = etat.modules.forets as EtatDesForets;
    const programmes = echeances.filter((e) => e.de === joueur || e.vers === joueur).map(({ jour, de, montant, motif }) => ({
      jour, poste: motif!.poste, unite: motif!.unite ?? null, montantCentimes: de === joueur ? -montant : montant,
    }));
    const achats = promesses.filter((v) => v.acheteur === joueur).flatMap(({ signatureLe: jour, unite, prix, frais }): PaiementAVenir[] => [
      { jour, poste: 'achat_de_foret', unite, montantCentimes: -prix },
      { jour, poste: 'frais_d_achat', unite, montantCentimes: -frais },
    ]);
    return [...programmes, ...achats].sort((a, b) => a.jour - b.jour);
  }

  function parMois(mouvements: MouvementDuMois[], jour: number): VueDesFinances['mois'] {
    const mois = [...new Set(mouvements.map((m) => m.mois))].filter((m) => rangDuMois(m) >= rangDuMois(jour) - 1).sort((a, b) => b - a);
    return mois.map((m) => ({ mois: m, mouvements: mouvements.filter((x) => x.mois === m).map(({ poste, montant }) => ({ poste, montantCentimes: montant })) }));
  }

  function patrimoine(etat: EtatPartie): ForetDuPatrimoine[] {
    const forets = etat.modules.forets as EtatDesForets;
    const { unites } = etat.modules.croissance as EtatDeLaForet;
    return foretsDuJoueur(forets).map((unite) => {
      const { surfaceM2 } = monde().unites[unite];
      const { jour, prix } = forets.achetees[unite];
      return {
        unite,
        surfaceHa: surfaceM2 / M2_PAR_HA,
        acheteeLe: jour,
        prixDAchatCentimes: prix,
        // D-0234 n'amortit pas une forêt : elle reste à son prix d'achat dans les comptes.
        valeurComptableCentimes: prix,
        valeurDeMarcheCentimes: valeurs.valeurDeMarche(unites[unite], unite, forets.ventes, etat.jourCourant),
      };
    });
  }

  const tauxAnnuel = lireNombre(p, 'taux_interet_depart');

  return {
    valeurNette,

    vueDesFinances(etat: EtatPartie, disponibleCentimes: Centimes): VueDesFinances {
      const lire: LireModule = <T>(module: string) => etat.modules[module] as T;
      const { soldes, mouvements } = lire<EtatDeLEconomie>('economie');
      const tresorerieCentimes = soldes[rangDuCompte(monde(), monde().joueur)];
      const aujourdhui = { jour: etat.jourCourant, tresorerieCentimes, valeurNetteCentimes: valeurNette(lire, etat.jourCourant) };
      const aVenir = paiementsAVenir(etat);
      const biens = patrimoine(etat);
      const [min, max] = lireListe(p, 'duree_emprunt_ans');
      const partDesActifs = lireNombre(p, 'plafond_emprunt');
      return {
        tresorerieCentimes,
        disponibleCentimes,
        valeurNetteCentimes: aujourdhui.valeurNetteCentimes,
        courbe: [...lire<EtatDuJournal>('journal').joueur, aujourdhui],
        mois: parMois(mouvements.parMois, etat.jourCourant),
        aVenir: aVenir.filter((a) => a.jour <= etat.jourCourant + JOURS_A_VENIR),
        creancesCentimes: aVenir.reduce((s, a) => s + Math.max(0, a.montantCentimes), 0),
        patrimoine: biens,
        emprunts: {
          tauxAnnuel,
          partDesActifs,
          plafondCentimes: appliquerTaux(biens.reduce((s, b) => s + b.valeurDeMarcheCentimes, 0), tauxEnDixMilliemes(partDesActifs)),
          dureeAnnees: [min, max],
        },
      };
    },

    // D-0270 point 4 : ce que coûterait un prêt. null si la demande sort des bornes.
    simulerUnPret(montantCentimes: Centimes, dureeAnnees: number): SimulationDePret | null {
      const [min, max] = lireListe(p, 'duree_emprunt_ans');
      const permis = Number.isSafeInteger(montantCentimes) && montantCentimes > 0 && Number.isSafeInteger(dureeAnnees) && dureeAnnees >= min && dureeAnnees <= max;
      if (!permis) return null;
      const parMoisCentimes = mensualite(montantCentimes, tauxAnnuel, dureeAnnees);
      return { montantCentimes, dureeAnnees, tauxAnnuel, mensualiteCentimes: parMoisCentimes, coutCentimes: parMoisCentimes * dureeAnnees * MOIS_PAR_AN - montantCentimes };
    },

    vueDuJournal(etat: EtatPartie): VueDuJournal {
      const { nouvelles, bilans } = etat.modules.forets as EtatDesForets;
      const { parAnnee } = (etat.modules.economie as EtatDeLEconomie).mouvements;
      return {
        evenements: nouvelles.map(({ jour, unite, nom, montant }: Nouvelle, rang) => ({ jour, rang, unite, nom, montant })).reverse(),
        bilans: Object.entries(bilans).map(([annee, evenements]) => {
          const argent = parAnnee.find((a) => a.annee === Number(annee));
          return { annee: Number(annee), entreesCentimes: argent?.entrees ?? 0, sortiesCentimes: argent?.sorties ?? 0, evenements };
        }).sort((a, b) => b.annee - a.annee),
      };
    },
  };
}
