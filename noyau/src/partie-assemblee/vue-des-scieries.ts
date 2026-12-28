// Ce que le joueur voit des scieries du bassin, et des siennes (V4, U-0099, D-0271).
//
// D'une scierie qu'il ne possède pas : sa taille, sa ligne et le prix demandé, rien de ses comptes.

import type { Centimes } from '../argent/argent';
import { laBanque } from '../economie/preteurs';
import { versM3 } from '../foret/grandeurs';
import type { EtatPartie } from '../ordonnanceur/ordonnanceur';
import { lireNombre, lireValeur, type Parametres } from '../parametres';
import { cleDuBois, lignesDAchat, resteAAcheter, type LigneDAchat } from './achats-du-scieur';
import type { EtatDesBots } from './bots';
import type { EtatDeLExploitation } from './chantiers';
import type { LireModule } from './commandes-de-foret';
import type { EtatDesEmprunts } from './emprunts';
import { enchereDe, estPourLaScierie, MODULE_DE_LA_SCIERIE, scieriesDuJoueur, scieriesOuvertes, type EnchereDeScierie, type EtatDeLaScierieDuJoueur, type MoisDeSciage } from './exploitants';
import { creerExterieurDuBassin } from './exterieur-du-bassin';
import type { Monde, Scierie } from './monde';
import { creerPatrimoineDuJoueur } from './patrimoine-du-joueur';
import type { EtatDesPlans, EtatDesScieries } from './sciage';
import { lotsDuParc, type EtatDesStocks } from './stocks-et-transport';
import { achatsDeBoisMensuels, creditDeLaBanque } from './scierie-du-joueur';
import type { TailleDeLigne } from './valeurs';
import { creerValeurDesScieries } from './valeur-des-scieries';

export interface ScierieDuBassin<Date = number> {
  rang: number;
  ligne: TailleDeLigne;
  ageDeLaLigneAnnees: number;
  // À l'âge de sa ligne.
  capaciteM3ParJour: number;
  seuilDiametreCm: number;
  fermee: boolean;
  // Son dirigeant est parti sans repreneur, ou la banque l'a saisie.
  encheres: { motif: EnchereDeScierie['motif']; clotureLe: Date; offreCentimes: Centimes | null } | null;
  // null : elle est au joueur, ou elle a fermé. Aux enchères, le prix
  // demandé n'est qu'un repère.
  aVendre: {
    prixDemandeCentimes: Centimes;
    valeurComptableCentimes: Centimes;
    pretMaximumCentimes: Centimes;
    dureeDuPretAnnees: [min: number, max: number];
    // Le bois qu'elle a acheté par mois depuis un an, et ce que la banque avance pour en racheter.
    achatsDeBoisMensuelsCentimes: Centimes;
    creditDeTresorerie: { montantCentimes: Centimes; mois: number };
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
  ageDeLaLigneAnnees: number;
  // Saisie : la banque la vend ce jour-là.
  saisieVendueLe: Date | null;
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
    // Énergie et saisonniers ; les salariés permanents se paient au mois.
    coutTransformationM3Centimes: Centimes;
    salairesMensuelsCentimes: Centimes;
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
  // `horsDuBassin` : depuis le 1er janvier (D-0321 P2). Le bois à payer est celui de toutes ses
  // scieries, qui ont la même caisse.
  achats: { lignes: (LigneDAchat & { resteM3: number })[] | null; boisAPayerCentimes: Centimes; horsDuBassin: { acheteM3: number; maximumM3: number } };
}

// Du mois en cours au plus ancien ; les montants par m³ de sciages, null sans sciage.
export interface BilanDuMois<Date = number> {
  mois: Date;
  scieM3: number;
  sciagesM3: number;
  coutM3Centimes: { bois: Centimes; transformation: Centimes; salaires: Centimes; entretien: Centimes; connexes: Centimes; total: Centimes } | null;
  prixDeVenteM3Centimes: Centimes | null;
}

const CENTIMES_PAR_EURO = 100; // constante : unité de monnaie

export function creerVueDesScieries(monde: () => Monde, p: Parametres) {
  const valeurs = creerValeurDesScieries(p);
  const exterieur = creerExterieurDuBassin(monde, p);
  const patrimoine = creerPatrimoineDuJoueur(monde, p);
  const seuil = ({ ligne }: Scierie) => (lireValeur(p, 'catalogue_lignes') as Record<TailleDeLigne, { seuil_diametre_scierie_cm: number }>)[ligne].seuil_diametre_scierie_cm;
  const lecteur = (etat: EtatPartie): LireModule => <T>(module: string) => etat.modules[module] as T;

  function scieriesDuBassin(etat: EtatPartie): ScierieDuBassin[] {
    const lire = lecteur(etat);
    const siennes = scieriesDuJoueur(lire, monde());
    const { negociations } = lire<EtatDeLaScierieDuJoueur>(MODULE_DE_LA_SCIERIE);
    const enRetard = lire<EtatDesEmprunts>('emprunts').impayeCentimes > 0;
    const ouvertes = scieriesOuvertes(lire, monde());
    return monde().scieries.map((s) => {
      // Une offre se fait en euros : à l'euro au-dessus, le vendeur accepte toujours. 
      const prixDemandeCentimes = Math.max(1, Math.ceil(valeurs.prixDemande(s, etat.jourCourant, lire) / CENTIMES_PAR_EURO)) * CENTIMES_PAR_EURO;
      const enchere = enchereDe(lire, s.id);
      const fermee = !ouvertes.includes(s);
      const negociation = negociations.find((n) => n.scierie === s.id);
      return {
        rang: s.rang,
        ligne: s.ligne,
        ageDeLaLigneAnnees: valeurs.age(s, etat.jourCourant, lire),
        capaciteM3ParJour: versM3(valeurs.capaciteJour(s, etat.jourCourant, lire)),
        seuilDiametreCm: seuil(s),
        fermee,
        encheres: enchere && { motif: enchere.motif, clotureLe: enchere.clotureLe, offreCentimes: enchere.offreDuJoueur?.prix ?? null },
        aVendre: siennes.includes(s) || fermee ? null : {
          prixDemandeCentimes,
          valeurComptableCentimes: valeurs.comptable(s, etat.jourCourant, lire),
          pretMaximumCentimes: enRetard ? 0 : Math.floor(Math.min(prixDemandeCentimes, patrimoine.capaciteDEmprunt(lire, etat.jourCourant, prixDemandeCentimes)) / CENTIMES_PAR_EURO) * CENTIMES_PAR_EURO,
          dureeDuPretAnnees: laBanque(p).duree_ans,
          achatsDeBoisMensuelsCentimes: achatsDeBoisMensuels(s, etat.jourCourant, lire),
          creditDeTresorerie: { montantCentimes: creditDeLaBanque(s, etat.jourCourant, lire, p), mois: lireNombre(p, 'duree_credit_tresorerie_mois') },
          negociation: negociation === undefined ? null : { jour: negociation.jour, offreCentimes: negociation.offre, contrePropositionCentimes: negociation.contreProposition },
        },
      };
    });
  }

  function bilanDuMois(m: MoisDeSciage, scierie: Scierie, lire: LireModule): BilanDuMois {
    const { mois, scieM3, sciagesM3 } = m;
    if (sciagesM3 === 0) return { mois, scieM3, sciagesM3, coutM3Centimes: null, prixDeVenteM3Centimes: null };
    const parM3 = (montant: Centimes) => Math.round(montant / sciagesM3);
    const [bois, transformation, connexes] = [parM3(m.boisCentimes), parM3(m.transformationCentimes), parM3(m.connexesCentimes)];
    const salaires = parM3(scierie.salairesMensuels);
    const entretien = parM3(valeurs.entretienDuMois(scierie, mois, lire));
    return { mois, scieM3, sciagesM3, coutM3Centimes: { bois, transformation, salaires, entretien, connexes, total: bois + transformation + salaires + entretien - connexes }, prixDeVenteM3Centimes: parM3(m.ventesCentimes) };
  }

  const achatsHorsDuBassin = (scierie: Scierie, jour: number, lire: LireModule) => ({
    acheteM3: lire<EtatDesBots>('bots').acheteDehorsM3[scierie.id] ?? 0,
    maximumM3: exterieur.maximumParAnM3(versM3(valeurs.consommationJour(scierie, jour, lire))),
  });

  // Dans l'ordre d'achat.
  const mesScieries = (etat: EtatPartie): MaScierie[] =>
    lecteur(etat)<EtatDeLaScierieDuJoueur>(MODULE_DE_LA_SCIERIE).possedees.map((possedee) => maScierie(etat, monde().scieries.find((s) => s.id === possedee.scierie)!, possedee));

  function maScierie(etat: EtatPartie, scierie: Scierie, possedee: EtatDeLaScierieDuJoueur['possedees'][number]): MaScierie {
    const lire = lecteur(etat);
    const { essences } = monde();
    const estPourElle = estPourLaScierie(lire, monde(), scierie);
    const stocks = lire<EtatDesStocks>('stocks');
    const auParc = lotsDuParc(stocks, scierie);
    const total = (lots: { volume: number }[]) => versM3(lots.reduce((s, l) => s + l.volume, 0));
    const enForet = lire<EtatDeLExploitation>('exploitation').bois.filter((b) => estPourElle(b.acheteur, b)).flatMap((b) => b.composants.filter((c) => c.usage === 'sciage'));
    const auBord = stocks.lots.filter((l) => l.emplacement.type === 'bord_de_route' && estPourElle(l.proprietaire, l));
    const { dernierJour, mois } = lire<EtatDesScieries>('scierie').duJoueur[scierie.rang] ?? { dernierJour: null, mois: [] };
    const auParcM3 = total(auParc);
    const { plans } = lire<EtatDesPlans>('plans');
    const prevuM3 = versM3(plans.find((pl) => pl.scierie === scierie.id && pl.dernierJour >= etat.jourCourant)?.volumeParJour ?? 0);
    const capaciteM3ParJour = versM3(valeurs.capaciteJour(scierie, etat.jourCourant, lire));
    const lignes = lignesDAchat(lire, monde(), scierie, p);
    const reste = resteAAcheter(lire, scierie);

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
      valeurComptableCentimes: valeurs.comptable(scierie, etat.jourCourant, lire),
      ageDeLaLigneAnnees: valeurs.age(scierie, etat.jourCourant, lire),
      saisieVendueLe: enchereDe(lire, scierie.id)?.clotureLe ?? null,
      flux: { enForetM3: total(enForet), auBordDeLaRouteM3: total(auBord), auParcM3, recuM3: versM3(stocks.recuParLeJoueur[scierie.rang] ?? 0), sciage: dernierJour, goulot },
      reglages: {
        seuilDiametreCm: seuil(scierie),
        capaciteM3ParJour,
        joursTravaillesParAn: lireNombre(p, 'jours_travailles_an'),
        coutTransformationM3Centimes: scierie.coutVariableM3,
        salairesMensuelsCentimes: scierie.salairesMensuels,
        entretienMensuelCentimes: valeurs.entretienDuMois(scierie, etat.jourCourant, lire),
        rendements: Object.entries(essences).flatMap(([essence, { scie }]) => (scie === undefined ? [] : [{ essence, part: scie.partSciee }])),
      },
      parc: { capaciteM3: versM3(scierie.capaciteParc), joursDeSciage: Math.floor(auParcM3 / capaciteM3ParJour), bois: parEssence.sort((a, b) => b.volumeM3 - a.volumeM3) },
      mois: mois.map((m) => bilanDuMois(m, scierie, lire)).reverse(),
      achats: { lignes: lignes?.map((l) => ({ ...l, resteM3: reste[cleDuBois(l)] ?? 0 })) ?? null, boisAPayerCentimes: patrimoine.boisAPayer(lire), horsDuBassin: achatsHorsDuBassin(scierie, etat.jourCourant, lire) },
    };
  }

  return { scieriesDuBassin, mesScieries };
}
