// Ce que le joueur lit du marché (V7, U-0102, D-0273 point 6) : les prix du bassin, les séances et
// les coupes à vendre, le résultat de la dernière séance.
//
// D-0144 (I-0043 P9) : d'une vente de gré à gré entre deux autres, il ne voit rien. Le prix de
// retrait d'un lot de séance est secret (D-0142).

import type { Centimes } from '../argent/argent';
import { versM3 } from '../foret/grandeurs';
import type { EtatDeLaForet } from '../foret/module-croissance';
import type { FamilleDeSciage } from '../marche/prix-des-produits';
import type { EtatPartie } from '../ordonnanceur/ordonnanceur';
import { lireNombre, lireTable, type Parametres } from '../parametres';
import { positionDansLAnnee } from '../temps/calendrier';
import type { EtatDuJournal } from './bilan-du-mois';
import { arbresDeLaCoupe, boisParDiametre, type BoisParDiametre } from './bois-par-diametre';
import type { EtatDeLExploitation } from './chantiers';
import type { LireModule } from './commandes-de-foret';
import { creerVerificationDesCoupes, disponiblePourUneCoupe, type RefusDeCoupe } from './coupes-achetees-par-le-joueur';
import { contratsDuJoueur, creerReglesDesContrats, dureesDesContrats, finDuContrat, finDeLAnnee } from './contrats-d-appro';
import { essenceDominante, estimer, volumeTotal, type Composant } from './coupes';
import { scieriesDuJoueur } from './exploitants';
import type { Lecture } from './bois-certifie';
import { estJourDeSeance, estPublic, type EtatDuMarche, type LotSurPied } from './marche-du-bois';
import { coutDuTrajet, distanceDeLaForetM, type Monde } from './monde';
import { leJoueurVend } from './gestion-pour-autrui';
import type { EtatDesForets } from './proprietes';
import { MODULE_DES_OFFRES, type EtatDesOffresDeCoupe } from './offres-de-coupe';
import type { EtatDesScieries } from './sciage';
import type { QualiteSciable } from './valeurs';
import { creerVendeursDeCoupes } from './vendeurs-de-coupes';
import { creerVentesAuBordDeLaRoute, type BoisAuBordDeLaRoute } from './ventes-au-bord-de-la-route';

export interface CoupeEnVente<Date = number> {
  lot: number;
  unite: number;
  essencePrincipale: string;
  // Volume annoncé, avec son erreur d'estimation (D-0176).
  volumeM3: number;
  bois: { essence: string; aScierM3: number; industrieM3: number }[];
  // Ce même volume par classe de diamètre (U-0022) ; null s'il n'est pas connu.
  parDiametre: BoisParDiametre | null;
  foretPublique: boolean;
  // Arbres déjà morts, par une tempête ou des scolytes : le jour des plus anciens. null : arbres vivants.
  mortsLe: Date | null;
  // Ce qu'il faudra payer pour la couper et l'amener au bord de la route.
  exploitationM3Centimes: Centimes;
  // Vers chacune des scieries du joueur, la plus proche d'abord.
  versMesScieries: { scierie: number; distanceKm: number; transportM3Centimes: Centimes; empechement: RefusDeCoupe | null }[];
  // Le bois annoncé, aux prix d'aujourd'hui.
  valeurAuCoursCentimes: Centimes;
  // Jour de sa prochaine séance ; null si elle se vend de gré à gré.
  seanceLe: Date | null;
  // De gré à gré seulement ; null si le propriétaire n'a pas fixé de prix.
  prixDemandeCentimes: Centimes | null;
  offreCentimes: Centimes | null;
  negociation: { jour: Date; offreCentimes: Centimes; contrePropositionCentimes: Centimes | null; relancePossibleLe: Date | null } | null;
  empechement: RefusDeCoupe | null;
}

export interface VueDuMarche<Date = number> {
  jour: Date;
  disponibleCentimes: Centimes;
  // Du plus ancien premier du mois à aujourd'hui.
  releves: { jour: Date; surPied: Record<string, Centimes>; sciages: Partial<Record<FamilleDeSciage, number>> }[];
  departSurPied: Record<string, Centimes>;
  industrie: { essence: string; prixM3Centimes: Centimes }[];
  seances: { jour: Date; grande: boolean; lots: number }[];
  joursDePublication: number;
  coupes: CoupeEnVente<Date>[];
  // Son bois coupé, par essence et qualité (D-0326 P4). Avec une scierie, il ne se vend que hors du bassin.
  monBois: BoisAuBordDeLaRoute[];
  aUneScierie: boolean;
  contrats: ContratDuJoueur<Date>[];
  // Ce qu'il peut signer aujourd'hui.
  contratsPossibles: ContratPossible[];
  reglesDesContrats: { dureesAnnees: number[]; penaliteEnPart: number; revisionEnMois: number };
  derniereSeance: { jour: Date; lots: LotJuge[] } | null;
}

export interface ContratDuJoueur<Date = number> {
  id: number;
  // Rang de la scierie servie.
  scierie: number;
  // Le joueur livre ; sinon, il reçoit.
  jeVends: boolean;
  essence: string;
  volumeAnnuelM3: number;
  livreM3: number;
  prixParQualite: Record<QualiteSciable, Centimes>;
  finDeLAnneeLe: Date;
  finitLe: Date;
  penaliteDeRuptureCentimes: Centimes;
  penaliteDeRetardCentimes: Centimes;
}

export interface ContratPossible {
  scierie: number;
  jeVends: boolean;
  vendeur: string;
  essence: string;
  maxAnnuelM3: number;
  prixParQualite: Record<QualiteSciable, Centimes>;
  distanceKm: number;
}

export interface LotJuge {
  unite: number;
  essence: string;
  volumeM3: number;
  prixCentimes: Centimes | null;
  offres: number;
  gagne: boolean;
  offreDuJoueurCentimes: Centimes | null;
}

const SEANCES_MONTREES = 12; // constante : technique, une année de séances
const METRES_PAR_KM = 1_000; // constante : unité de longueur
const CENTIMES_PAR_EURO = 100; // constante : unité de monnaie
const enEurosPleins = (centimes: number): Centimes => Math.ceil(centimes / CENTIMES_PAR_EURO) * CENTIMES_PAR_EURO;

export function creerVueDuMarche(monde: () => Monde, p: Parametres) {
  const verification = creerVerificationDesCoupes(monde, p);
  const vendeurs = creerVendeursDeCoupes(monde, p);
  const auBordDeLaRoute = creerVentesAuBordDeLaRoute(monde, p);
  const contrats = creerReglesDesContrats(monde, p);
  const { min, max } = dureesDesContrats(p);
  const dureesPossibles = Array.from({ length: max - min + 1 }, (_, i) => min + i);
  const delaiDeRelance = lireNombre(p, 'delai_relance_jours');
  const departSurPied = Object.fromEntries(Object.entries(lireTable(p, 'prix_reference_sur_pied')).map(([produit, euros]) => [produit, Math.round(euros * CENTIMES_PAR_EURO)]));

  function prochainesSeances(jour: number): number[] {
    const jours: number[] = [];
    for (let j = jour; jours.length < SEANCES_MONTREES; j++) if (estJourDeSeance(j, monde(), p)) jours.push(j);
    return jours;
  }

  // Volumes ramenés au volume annoncé : le volume vrai reste inconnu.
  function boisAnnonce({ composants, volumeAnnonce }: LotSurPied): CoupeEnVente['bois'] {
    const rapport = volumeAnnonce / volumeTotal(composants);
    const m3 = (essence: string, usage: Composant['usage']) => versM3(volumeTotal(composants.filter((c) => c.essence === essence && c.usage === usage))) * rapport;
    return [...new Set(composants.map((c) => c.essence))]
      .map((essence) => ({ essence, aScierM3: m3(essence, 'sciage'), industrieM3: m3(essence, 'industrie') }))
      .sort((a, b) => b.aScierM3 + b.industrieM3 - a.aScierM3 - a.industrieM3);
  }

  function sesContrats(lire: LireModule): ContratDuJoueur[] {
    return contratsDuJoueur(lire, monde()).map((c) => ({
      id: c.id,
      scierie: c.scierie,
      jeVends: c.vendeur === monde().joueur,
      essence: c.essence,
      volumeAnnuelM3: c.volumeAnnuelM3,
      livreM3: c.livreM3,
      prixParQualite: c.prix.prixParQualite as Record<QualiteSciable, Centimes>,
      finDeLAnneeLe: finDeLAnnee(c),
      finitLe: finDuContrat(c),
      penaliteDeRuptureCentimes: contrats.penaliteDeRupture(c),
      penaliteDeRetardCentimes: contrats.penaliteDeRetard(c),
    }));
  }

  function contratsPossibles(contexte: Lecture): ContratPossible[] {
    const { lire } = contexte;
    return contrats.propositionsAuJoueur(contexte).map((c) => ({
      ...c,
      jeVends: c.vendeur === monde().joueur,
      prixParQualite: contrats.indiceAuBordDeLaRoute(c.essence, lire),
      distanceKm: contrats.distanceMoyenneM(monde().scieries[c.scierie], c.vendeur) / METRES_PAR_KM,
    }));
  }

  function transportM3(lot: LotSurPied, distanceM: number): Centimes {
    const trajet = coutDuTrajet(monde(), distanceM);
    const parM3 = lot.composants.reduce((s, c) => s + (c.volume * trajet) / monde().essences[c.essence].chargeCamionM3, 0);
    return Math.round(parM3 / volumeTotal(lot.composants));
  }

  return function vueDuMarche(etat: EtatPartie): VueDuMarche {
    const lire: LireModule = <T>(module: string) => etat.modules[module] as T;
    const jour = etat.jourCourant;
    const marche = lire<EtatDuMarche>('marche');
    const { offres, negociations } = lire<EtatDesOffresDeCoupe>(MODULE_DES_OFFRES);
    const siennes = scieriesDuJoueur(lire, monde());
    const seances = prochainesSeances(jour);
    const { ventes } = monde();
    const estGrande = (j: number) => ventes.estUneGrandeSeance(positionDansLAnnee(j).mois);

    // Une coupe paraît au catalogue un mois avant sa séance ; un lot public attend une grande séance.
    const seanceDe = (lot: LotSurPied) =>
      seances.find((j) => j - lot.enVenteDepuis! >= ventes.joursDePublication && (estGrande(j) || !estPublic(lot, monde()))) ?? null;

    // Une coupe remise en vente n'est plus en forêt : son chantier la connaît.
    const arbresDe = (lot: LotSurPied) =>
      (lot.revente === undefined
        ? arbresDeLaCoupe(lot, lire<EtatDeLaForet>('croissance').unites[lot.unite])
        : (lire<EtatDeLExploitation>('exploitation').bois.find((b) => b.id === lot.revente!.chantier)?.arbres ?? []));

    function coupe(lot: LotSurPied): CoupeEnVente {
      const m3 = versM3(lot.volumeAnnonce);
      const negociation = negociations.find((n) => n.lot === lot.id);
      const sansPrix = !lot.enGreAGre || vendeurs.neMarchandePas(lot);
      return {
        lot: lot.id,
        unite: lot.unite,
        essencePrincipale: essenceDominante(lot.composants),
        volumeM3: m3,
        bois: boisAnnonce(lot),
        parDiametre: boisParDiametre(arbresDe(lot), lot.composants, siennes, monde(), m3),
        foretPublique: estPublic(lot, monde()),
        mortsLe: lot.chablis ? Math.min(...lot.composants.map((c) => c.mortLe!)) : null,
        exploitationM3Centimes: lot.exploitationM3,
        versMesScieries: siennes.map((s) => ({
          scierie: s.rang, distanceKm: distanceDeLaForetM(monde(), s, lot.unite) / METRES_PAR_KM, transportM3Centimes: transportM3(lot, distanceDeLaForetM(monde(), s, lot.unite)), empechement: verification.empechementDeLaScierie(lot, s, lire),
        })).sort((a, b) => a.distanceKm - b.distanceKm),
        valeurAuCoursCentimes: Math.round((estimer(lot, marche.indices, monde()) * lot.volumeAnnonce) / volumeTotal(lot.composants)),
        seanceLe: lot.enGreAGre ? null : seanceDe(lot),
        prixDemandeCentimes: sansPrix ? null : enEurosPleins(vendeurs.position(lot, { lire, graine: etat.graine, jourDeJeu: jour }).espoir * m3),
        offreCentimes: offres.find((o) => o.lot === lot.id)?.prix ?? null,
        negociation: negociation === undefined ? null : {
          jour: negociation.jour,
          offreCentimes: negociation.offre,
          contrePropositionCentimes: negociation.contreProposition,
          relancePossibleLe: negociation.echanges === null ? negociation.jour + delaiDeRelance : null,
        },
        empechement: verification.empechement(lot, lire),
      };
    }

    const coupes = marche.lots.filter((l) => l.enVenteDepuis !== null && !leJoueurVend(monde(), lire<EtatDesForets>('forets'), l)).map(coupe);
    return {
      jour,
      disponibleCentimes: disponiblePourUneCoupe(lire, jour, monde()),
      releves: [...lire<EtatDuJournal>('journal').prix, { jour, surPied: marche.indices, sciages: lire<EtatDesScieries>('scierie').sciages.indices }],
      departSurPied,
      industrie: Object.entries(monde().essences).map(([essence, { prixIndustrieM3 }]) => ({ essence, prixM3Centimes: prixIndustrieM3 })),
      seances: seances.map((j) => ({ jour: j, grande: estGrande(j), lots: coupes.filter((c) => c.seanceLe === j).length })),
      joursDePublication: ventes.joursDePublication,
      coupes,
      monBois: auBordDeLaRoute.aVendre('bord_de_route', jour, lire),
      aUneScierie: siennes.length > 0,
      contrats: sesContrats(lire),
      contratsPossibles: contratsPossibles({ lire, jourDeJeu: jour, graine: etat.graine }),
      reglesDesContrats: { dureesAnnees: dureesPossibles, penaliteEnPart: lireNombre(p, 'penalite_rupture_contrat'), revisionEnMois: lireNombre(p, 'periode_revision_contrat_mois') },
      derniereSeance: marche.derniereSeance && {
        jour: marche.derniereSeance.jour,
        lots: marche.derniereSeance.lots.map((l) => ({ unite: l.unite, essence: l.essence, volumeM3: versM3(l.volumeAnnonce), prixCentimes: l.prix, offres: l.offres, gagne: l.acheteur === monde().joueur, offreDuJoueurCentimes: l.offreDuJoueur })),
      },
    };
  };
}
