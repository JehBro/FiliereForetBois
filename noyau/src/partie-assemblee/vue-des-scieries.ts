// Ce que le joueur voit des scieries du bassin, et de la sienne (V4, U-0099, D-0271).
//
// D'une scierie qu'il ne possède pas : sa taille, sa ligne et le prix demandé, rien de ses comptes.

import type { Centimes } from '../argent/argent';
import { laBanque } from '../economie/preteurs';
import { versM3 } from '../foret/grandeurs';
import type { EtatPartie } from '../ordonnanceur/ordonnanceur';
import { lireNombre, lireValeur, type Parametres } from '../parametres';
import { cleDuBois, lignesDAchat, type LigneDAchat } from './achats-du-scieur';
import type { EtatDeLExploitation } from './chantiers';
import type { LireModule } from './commandes-de-foret';
import type { EtatDesEmprunts } from './emprunts';
import { MODULE_DE_LA_SCIERIE, type EtatDeLaScierieDuJoueur, type MoisDeSciage } from './exploitants';
import type { Monde, Scierie } from './monde';
import { creerPatrimoineDuJoueur } from './patrimoine-du-joueur';
import type { EtatDesPlans, EtatDesScieries } from './sciage';
import { lotsDuParc, type EtatDesStocks } from './stocks-et-transport';
import type { TailleDeLigne } from './valeurs';
import { creerValeurDesScieries } from './valeur-des-scieries';

export interface ScierieDuBassin<Date = number> {
  rang: number;
  ligne: TailleDeLigne;
  capaciteM3ParJour: number;
  seuilDiametreCm: number;
  // null : c'est celle du joueur, ou il en a déjà une.
  aVendre: {
    prixDemandeCentimes: Centimes;
    valeurComptableCentimes: Centimes;
    pretMaximumCentimes: Centimes;
    dureeDuPretAnnees: [min: number, max: number];
    negociation: { jour: Date; offreCentimes: Centimes; contrePropositionCentimes: Centimes | null } | null;
  } | null;
}

// Ce qui a limité le dernier jour de sciage.
export type Goulot = 'achats' | 'coupe' | 'transport' | 'ligne';

export interface MaScierie<Date = number> {
  rang: number;
  ligne: TailleDeLigne;
  acheteeLe: Date;
  prixDAchatCentimes: Centimes;
  valeurComptableCentimes: Centimes;
  flux: {
    enForetM3: number;
    auBordDeLaRouteM3: number;
    auParcM3: number;
    // Du dernier jour calculé.
    recuM3: number;
    // Du dernier jour de sciage ; null tant que la scierie n'a pas tourné pour le joueur.
    sciage: { jour: Date; prevuM3: number; scieM3: number; sciagesM3: number; connexesM3: number } | null;
    goulot: Goulot;
  };
  reglages: {
    seuilDiametreCm: number;
    capaciteM3ParJour: number;
    joursTravaillesParAn: number;
    coutTransformationM3Centimes: Centimes;
    entretienMensuelCentimes: Centimes;
    // Sciages vendables tirés d'un m³ de bois rond.
    rendements: { essence: string; part: number }[];
  };
  parc: {
    capaciteM3: number;
    joursDeSciage: number;
    bois: { essence: string; volumeM3: number; plusVieuxJours: number; declasseM3: number }[];
  };
  mois: BilanDuMois<Date>[];
  achats: { lignes: (LigneDAchat & { resteM3: number })[] | null; boisAPayerCentimes: Centimes };
}

// Du mois en cours au plus ancien ; les montants par m³ de sciages, null sans sciage.
export interface BilanDuMois<Date = number> {
  mois: Date;
  scieM3: number;
  sciagesM3: number;
  coutM3Centimes: { bois: Centimes; transformation: Centimes; entretien: Centimes; connexes: Centimes; total: Centimes } | null;
  prixDeVenteM3Centimes: Centimes | null;
}

const CENTIMES_PAR_EURO = 100; // constante : unité de monnaie

export function creerVueDesScieries(monde: () => Monde, p: Parametres) {
  const valeurs = creerValeurDesScieries(p);
  const patrimoine = creerPatrimoineDuJoueur(monde, p);
  const seuil = ({ ligne }: Scierie) => (lireValeur(p, 'catalogue_lignes') as Record<TailleDeLigne, { seuil_diametre_scierie_cm: number }>)[ligne].seuil_diametre_scierie_cm;
  const lecteur = (etat: EtatPartie): LireModule => <T>(module: string) => etat.modules[module] as T;

  function scieriesDuBassin(etat: EtatPartie): ScierieDuBassin[] {
    const lire = lecteur(etat);
    const { possedee, negociations } = lire<EtatDeLaScierieDuJoueur>(MODULE_DE_LA_SCIERIE);
    const enRetard = lire<EtatDesEmprunts>('emprunts').impayeCentimes > 0;
    return monde().scieries.map((s) => {
      // Une offre se fait en euros : à l'euro au-dessus, le vendeur accepte toujours.
      const prixDemandeCentimes = Math.ceil(valeurs.prixDemande(s, etat.jourCourant) / CENTIMES_PAR_EURO) * CENTIMES_PAR_EURO;
      const negociation = negociations.find((n) => n.scierie === s.id);
      return {
        rang: s.rang,
        ligne: s.ligne,
        capaciteM3ParJour: versM3(s.capaciteJour),
        seuilDiametreCm: seuil(s),
        aVendre: possedee !== null ? null : {
          prixDemandeCentimes,
          valeurComptableCentimes: valeurs.comptable(s, etat.jourCourant),
          pretMaximumCentimes: enRetard ? 0 : Math.floor(Math.min(prixDemandeCentimes, patrimoine.capaciteDEmprunt(lire, etat.jourCourant, prixDemandeCentimes)) / CENTIMES_PAR_EURO) * CENTIMES_PAR_EURO,
          dureeDuPretAnnees: laBanque(p).duree_ans,
          negociation: negociation === undefined ? null : { jour: negociation.jour, offreCentimes: negociation.offre, contrePropositionCentimes: negociation.contreProposition },
        },
      };
    });
  }

  function bilanDuMois(m: MoisDeSciage, scierie: Scierie): BilanDuMois {
    const { mois, scieM3, sciagesM3 } = m;
    if (sciagesM3 === 0) return { mois, scieM3, sciagesM3, coutM3Centimes: null, prixDeVenteM3Centimes: null };
    const parM3 = (montant: Centimes) => Math.round(montant / sciagesM3);
    const [bois, transformation, connexes] = [parM3(m.boisCentimes), parM3(m.transformationCentimes), parM3(m.connexesCentimes)];
    const entretien = parM3(valeurs.entretienDuMois(scierie, mois));
    return { mois, scieM3, sciagesM3, coutM3Centimes: { bois, transformation, entretien, connexes, total: bois + transformation + entretien - connexes }, prixDeVenteM3Centimes: parM3(m.ventesCentimes) };
  }

  function maScierie(etat: EtatPartie): MaScierie | null {
    const lire = lecteur(etat);
    const { possedee, resteAAcheterM3 } = lire<EtatDeLaScierieDuJoueur>(MODULE_DE_LA_SCIERIE);
    if (possedee === null) return null;
    const { joueur, essences } = monde();
    const scierie = monde().scieries.find((s) => s.id === possedee.scierie)!;
    const stocks = lire<EtatDesStocks>('stocks');
    const auParc = lotsDuParc(stocks, joueur);
    const total = (lots: { volume: number }[]) => versM3(lots.reduce((s, l) => s + l.volume, 0));
    const enForet = lire<EtatDeLExploitation>('exploitation').bois.filter((b) => b.acheteur === joueur).flatMap((b) => b.composants.filter((c) => c.usage === 'sciage'));
    const auBord = stocks.lots.filter((l) => l.proprietaire === joueur && l.emplacement.type === 'bord_de_route');
    const { dernierJour, mois } = lire<EtatDesScieries>('scierie').duJoueur;
    const auParcM3 = total(auParc);
    const { plans } = lire<EtatDesPlans>('plans');
    const prevuM3 = versM3(plans.find((pl) => pl.scierie === scierie.id && pl.dernierJour >= etat.jourCourant)?.volumeParJour ?? 0);
    const capaciteM3ParJour = versM3(scierie.capaciteJour);
    const lignes = lignesDAchat(lire, joueur, p);

    // Assez de bois au parc pour la prochaine journée : c'est la ligne qui limite. Sinon, le bois
    // attend plus haut, au bord des routes ou en forêt, ou n'est pas encore acheté.
    const goulot = auParcM3 >= Math.max(prevuM3, capaciteM3ParJour) ? 'ligne' : auBord.length > 0 ? 'transport' : enForet.length > 0 ? 'coupe' : 'achats';

    const parEssence = [...new Set(auParc.map((l) => l.essence))].map((essence) => {
      const lots = auParc.filter((l) => l.essence === essence);
      return {
        essence,
        volumeM3: total(lots),
        plusVieuxJours: etat.jourCourant - Math.min(...lots.map((l) => l.jourAbattage)),
        declasseM3: total(lots.filter((l) => l.qualite !== l.qualiteALAbattage)),
      };
    });

    return {
      rang: scierie.rang,
      ligne: scierie.ligne,
      acheteeLe: possedee.acheteeLe,
      prixDAchatCentimes: possedee.prix,
      valeurComptableCentimes: valeurs.comptable(scierie, etat.jourCourant),
      flux: { enForetM3: total(enForet), auBordDeLaRouteM3: total(auBord), auParcM3, recuM3: versM3(stocks.recuParLeJoueur), sciage: dernierJour, goulot },
      reglages: {
        seuilDiametreCm: seuil(scierie),
        capaciteM3ParJour,
        joursTravaillesParAn: lireNombre(p, 'jours_travailles_an'),
        coutTransformationM3Centimes: scierie.coutTransformationM3,
        entretienMensuelCentimes: valeurs.entretienDuMois(scierie, etat.jourCourant),
        rendements: Object.entries(essences).flatMap(([essence, { scie }]) => (scie === undefined ? [] : [{ essence, part: scie.partSciee }])),
      },
      parc: { capaciteM3: versM3(scierie.capaciteParc), joursDeSciage: Math.floor(auParcM3 / capaciteM3ParJour), bois: parEssence.sort((a, b) => b.volumeM3 - a.volumeM3) },
      mois: mois.map((m) => bilanDuMois(m, scierie)).reverse(),
      achats: { lignes: lignes?.map((l) => ({ ...l, resteM3: resteAAcheterM3[cleDuBois(l)] ?? 0 })) ?? null, boisAPayerCentimes: patrimoine.boisAPayer(lire) },
    };
  }

  return { scieriesDuBassin, maScierie };
}
