// Ce que le joueur voit des scieries du bassin, et des siennes (V4, U-0099, D-0271).
//
// D'une scierie qu'il ne possède pas : sa taille, sa ligne et le prix demandé, rien de ses comptes.

import type { Centimes } from '../argent/argent';
import { laBanque } from '../economie/preteurs';
import { versM3 } from '../foret/grandeurs';
import type { FamilleDeSciage } from '../marche/prix-des-produits';
import type { EtatPartie } from '../ordonnanceur/ordonnanceur';
import { lireNombre, lireTable, lireValeur, type Parametres } from '../parametres';
import { creerAchatDeSciages } from './achat-de-sciages';
import { achatsFixes, cleDuBois, lignesDAchat, resteAAcheter, type LigneDAchat } from './achats-du-scieur';
import type { creerBots, EtatDesBots } from './bots';
import { aLAirM3, auSechoirM3, carnetDe, cleDuProduit, enStockM3, estPrete, type CommandeDeSciages, type EtatDuCarnet, type Produit, type ReglagesDuCarnet } from './carnet-de-commandes';
import { creerChaineDeLaScierie, type ChaineDeLaScierie } from './chaine-de-la-scierie';
import type { EtatDeLExploitation } from './chantiers';
import { chantierDeLigne, creerChangementDeLigne } from './changement-de-ligne';
import type { LireModule } from './commandes-de-foret';
import type { EtatDesEmprunts } from './emprunts';
import { enchereDe, estPourLaScierie, estSaisie, MODULE_DE_LA_SCIERIE, scierieNommee, scieriesActuelles, scieriesDuJoueur, scieriesOuvertes, type EnchereDeScierie, type EtatDeLaScierieDuJoueur, type MoisDeSciage } from './exploitants';
import { creerBoisCertifie } from './bois-certifie';
import { creerExterieurDuBassin } from './exterieur-du-bassin';
import { capaciteDuStockDeSciages } from '../scierie/carnet';
import { coutDuTrajet, enKm, sciagesParSemaineM3, type Monde, type Scierie } from './monde';
import { classeDuLot } from './transferts-entre-parcs';
import { creerPatrimoineDuJoueur } from './patrimoine-du-joueur';
import { AUTOMATIQUE, lignesDeLaSemaine, lundisAPlanifier, type PlanAFixer } from './programme';
import { volumeParJour, type EtatDesPlans, type EtatDesScieries } from './sciage';
import { creerReglesDeSechage } from './sechage-des-scieries';
import { lotsDuParc, type EtatDesStocks } from './stocks-et-transport';
import { achatsDeBoisMensuels, creditDeLaBanque } from './scierie-du-joueur';
import { TAILLES_DE_LIGNE, type QualiteSciable, type TailleDeLigne } from './valeurs';
import { creerValeurDesScieries } from './valeur-des-scieries';
import { creerVueDuPlanDeProduction, type PlanDeMaScierie } from './vue-du-plan-de-production';

const JOURS_PAR_SEMAINE = 7; // constante : calendrier

export interface ScierieDuBassin<Date = number> {
  rang: number;
  ligne: TailleDeLigne;
  ageDeLaLigneAnnees: number;
  // À l'âge de sa ligne.
  capaciteM3ParJour: number;
  seuilDiametreCm: number;
  cellulesDeSechoir: number;
  // Elle n'achète que du bois rond certifié (U-0138).
  exigeDuCertifie: boolean;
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

export interface CommandeDuJoueur<Date = number> {
  id: number;
  famille: FamilleDeSciage;
  essence: string;
  certifie: boolean;
  volumeM3: number;
  pretM3: number;
  prixM3Centimes: Centimes;
  echeanceLe: Date;
  // Au rythme de la semaine passée, elle ne sera pas prête à temps (D-0271).
  retardPossible: boolean;
  // Ce que demande un négociant pour les sciages qui manquent (U-0146) ; null si rien ne manque.
  achatCentimes: Centimes | null;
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
  // Où ses grumes peuvent partir (D-0341 P2), et ce que coûte un camion.
  autresScieries: { rang: number; ligne: TailleDeLigne; seuilDiametreCm: number; distanceKm: number; voyageCentimes: Centimes }[];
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
  // U-0070 : les lignes neuves qu'elle peut recevoir, à commencer par celle de la même taille.
  lignesNeuves: LigneAuCatalogue[];
  dureeDuPretAnnees: [min: number, max: number];
  // La ligne d'une autre taille que le joueur a déjà payée (D-0364).
  chantier: { ligne: TailleDeLigne; finDuDelaiLe: Date; enServiceLe: Date } | null;
  parc: {
    capaciteM3: number;
    joursDeSciage: number;
    bois: { essence: string; volumeM3: number; plusVieuxJours: number; declasseM3: number }[];
    // Trié par essence et par classe de diamètre, pour l'envoyer à une autre de ses scieries.
    tris: { essence: string; classe: string | null; volumeM3: number; partVers: number | null }[];
  };
  mois: BilanDuMois<Date>[];
  // U-0142.
  chaine: ChaineDeLaScierie<Date>;
  // U-0141.
  plan: PlanDeMaScierie<Date>;
  // U-0147.
  planDAchats: PlanAFixer<LigneDAchat, Date>;
  // `horsDuBassin` : depuis le 1er janvier (D-0321 P2). Le bois à payer est celui de toutes ses
  // scieries, qui ont la même caisse.
  carnet: {
    propositions: CommandeDuJoueur<Date>[];
    acceptees: CommandeDuJoueur<Date>[];
    // Tenir ses délais garde sa réputation (D-0338 P4).
    retardsRecents: number;
    penaliteEnPart: number;
    memoireDesRetardsMois: number;
    reglages: ReglagesDuCarnet;
    // D-0344 : ce que le stock de sciages contient, commandes prêtes comprises, et ce qu'il peut contenir.
    enStockM3: number;
    capaciteM3: number;
    stock: (Produit & { volumeM3: number })[];
    // D-0352 : une famille qui se vend sèche passe au séchoir ; ce qui n'y tient pas part vert, moins cher.
    sechoirs: { cellules: number; capaciteM3: number; occupeM3: number };
    // D-0362 P5 : dans le stock de sciages, le temps que dit la table selon le bois et la saison.
    sechageALAir: { occupeM3: number; semaines: Record<string, number> };
    decoteComptant: number;
  };
  // `semaineFixee` : ces lignes viennent du plan d'achats (U-0147), pas de la consigne C2.
  achats: { lignes: (LigneDAchat & { resteM3: number })[] | null; semaineFixee: boolean; boisAPayerCentimes: Centimes; horsDuBassin: { acheteM3: number; maximumM3: number } };
}

export interface LigneAuCatalogue {
  ligne: TailleDeLigne;
  prixCentimes: Centimes;
  // Ce que la banque prête pour elle.
  pretMaximumCentimes: Centimes;
  capaciteM3ParJour: number;
  seuilDiametreCm: number;
  salairesMensuelsCentimes: Centimes;
  entretienMensuelCentimes: Centimes;
  // null pour la même taille : elle tourne dès le lendemain.
  installation: { delaiDuDossierMois: [min: number, max: number]; arretSemaines: number } | null;
}

// Du mois en cours au plus ancien ; les montants par m³ de sciages, null sans sciage.
export interface BilanDuMois<Date = number> {
  mois: Date;
  scieM3: number;
  sciagesM3: number;
  // La part de ces sciages qui porte la mention « certifié » (U-0137).
  certifiesM3: number;
  coutM3Centimes: { bois: Centimes; transformation: Centimes; salaires: Centimes; entretien: Centimes; connexes: Centimes; total: Centimes } | null;
  prixDeVenteM3Centimes: Centimes | null;
}

const CENTIMES_PAR_EURO = 100; // constante : unité de monnaie

type ProposerLesAchats = ReturnType<typeof creerBots>['proposerLesAchats'];

export function creerVueDesScieries(monde: () => Monde, p: Parametres, proposerLesAchats: ProposerLesAchats) {
  const valeurs = creerValeurDesScieries(p);
  const prixDAchat = creerAchatDeSciages(monde, p);
  const chaineDeLaScierie = creerChaineDeLaScierie(monde, p);
  const planDeMaScierie = creerVueDuPlanDeProduction(monde, p);
  const changement = creerChangementDeLigne(p);
  const exterieur = creerExterieurDuBassin(monde, p);
  const patrimoine = creerPatrimoineDuJoueur(monde, p);
  const { exigeDuCertifie } = creerBoisCertifie(monde, p);
  const seuil = ({ ligne }: Scierie) => (lireValeur(p, 'catalogue_lignes') as Record<TailleDeLigne, { seuil_diametre_scierie_cm: number }>)[ligne].seuil_diametre_scierie_cm;
  const lecteur = (etat: EtatPartie): LireModule => <T>(module: string) => etat.modules[module] as T;

  function scieriesDuBassin(etat: EtatPartie): ScierieDuBassin[] {
    const lire = lecteur(etat);
    const siennes = scieriesDuJoueur(lire, monde());
    const { negociations } = lire<EtatDeLaScierieDuJoueur>(MODULE_DE_LA_SCIERIE);
    const enRetard = lire<EtatDesEmprunts>('emprunts').impayeCentimes > 0;
    const ouvertes = scieriesOuvertes(lire, monde());
    return scieriesActuelles(lire, monde()).map((s) => {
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
        cellulesDeSechoir: s.cellulesDeSechoir,
        exigeDuCertifie: exigeDuCertifie(s, { lire, jourDeJeu: etat.jourCourant, graine: etat.graine }),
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
    const { mois, ligne, scieM3, sciagesM3, certifiesM3 } = m;
    if (sciagesM3 === 0) return { mois, scieM3, sciagesM3, certifiesM3, coutM3Centimes: null, prixDeVenteM3Centimes: null };
    const parM3 = (montant: Centimes) => Math.round(montant / sciagesM3);
    const [bois, transformation, connexes] = [parM3(m.boisCentimes), parM3(m.transformationCentimes), parM3(m.connexesCentimes)];
    const alors = monde().avecLaLigne(scierie, ligne);
    const salaires = parM3(alors.salairesMensuels);
    const entretien = parM3(valeurs.entretienDuMois(alors, mois, lire));
    return { mois, scieM3, sciagesM3, certifiesM3, coutM3Centimes: { bois, transformation, salaires, entretien, connexes, total: bois + transformation + salaires + entretien - connexes }, prixDeVenteM3Centimes: parM3(m.ventesCentimes) };
  }

  function lignesNeuves(scierie: Scierie, jour: number, lire: LireModule): LigneAuCatalogue[] {
    const enRetard = lire<EtatDesEmprunts>('emprunts').impayeCentimes > 0;
    const autres = TAILLES_DE_LIGNE.filter((l) => l !== scierie.ligne);
    return [scierie.ligne, ...autres].map((ligne) => {
      const avecElle = monde().avecLaLigne(scierie, ligne);
      const prixCentimes = changement.prix(scierie, ligne);
      return {
        ligne,
        prixCentimes,
        pretMaximumCentimes: enRetard ? 0 : Math.min(prixCentimes, patrimoine.capaciteDEmprunt(lire, jour, prixCentimes)),
        capaciteM3ParJour: versM3(valeurs.capaciteJour(avecElle, jour, lire)) / valeurs.partDeCadence(scierie, jour, lire),
        seuilDiametreCm: seuil(avecElle),
        salairesMensuelsCentimes: avecElle.salairesMensuels,
        entretienMensuelCentimes: avecElle.entretienMensuel + avecElle.entretienMensuelDesSechoirs,
        installation: ligne === scierie.ligne ? null : { delaiDuDossierMois: changement.delaisPossiblesMois(scierie, ligne), arretSemaines: changement.arretSemaines },
      };
    });
  }

  const achatsHorsDuBassin = (scierie: Scierie, jour: number, lire: LireModule) => ({
    acheteM3: lire<EtatDesBots>('bots').acheteDehorsM3[scierie.id] ?? 0,
    maximumM3: exterieur.maximumParAnM3(versM3(valeurs.consommationJour(scierie, jour, lire))),
  });

  // Dans l'ordre d'achat.
  const mesScieries = (etat: EtatPartie): MaScierie[] =>
    lecteur(etat)<EtatDeLaScierieDuJoueur>(MODULE_DE_LA_SCIERIE).possedees.map((possedee) => maScierie(etat, scierieNommee(lecteur(etat), monde(), possedee.scierie), possedee));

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
    const prevuM3 = versM3(volumeParJour(lire<EtatDesPlans>('plans'), scierie, etat.jourCourant) ?? 0);
    const capaciteM3ParJour = versM3(valeurs.capaciteJour(scierie, etat.jourCourant, lire));
    const lignes = lignesDAchat(lire, monde(), scierie, etat.jourCourant, p);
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

    const tris = new Map<string, MaScierie['parc']['tris'][number]>();
    for (const lot of auParc) {
      const { essence, volume, transfertVers: partVers = null } = lot;
      const classe = classeDuLot(lot, monde());
      const cle = `${essence}:${classe}:${partVers}`;
      tris.set(cle, { essence, classe, partVers, volumeM3: (tris.get(cle)?.volumeM3 ?? 0) + versM3(volume) });
    }
    const autresScieries = scieriesDuJoueur(lire, monde()).filter((s) => s !== scierie && !estSaisie(lire, s.id)).map((s) => {
      const distanceM = monde().distancesEntreScieriesM[scierie.rang][s.rang];
      return { rang: s.rang, ligne: s.ligne, seuilDiametreCm: seuil(s), distanceKm: enKm(distanceM), voyageCentimes: coutDuTrajet(monde(), distanceM) };
    });

    const carnet = leCarnet(scierie, etat.jourCourant, lire);
    return {
      rang: scierie.rang,
      ligne: scierie.ligne,
      autresScieries,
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
      lignesNeuves: lignesNeuves(scierie, etat.jourCourant, lire),
      dureeDuPretAnnees: laBanque(p).duree_ans,
      chantier: chantierDeLigne(lire, scierie),
      parc: { capaciteM3: versM3(scierie.capaciteParc), joursDeSciage: Math.floor(auParcM3 / capaciteM3ParJour), bois: parEssence.sort((a, b) => b.volumeM3 - a.volumeM3), tris: [...tris.values()].sort((a, b) => b.volumeM3 - a.volumeM3) },
      mois: mois.map((m) => bilanDuMois(m, scierie, lire)).reverse(),
      chaine: chaineDeLaScierie(scierie, carnet.acceptees.filter((c) => c.retardPossible).length, etat.jourCourant, lire),
      plan: planDeMaScierie(scierie, etat.jourCourant, lire),
      planDAchats: planDAchats(scierie, etat, lire),
      carnet,
      achats: { lignes: lignes?.map((l) => ({ ...l, resteM3: reste[cleDuBois(l)] ?? 0 })) ?? null, semaineFixee: achatsFixes(lire, scierie, etat.jourCourant, p) !== null, boisAPayerCentimes: patrimoine.boisAPayer(lire), horsDuBassin: achatsHorsDuBassin(scierie, etat.jourCourant, lire) },
    };
  }

  function planDAchats(scierie: Scierie, { graine, jourCourant: jour }: EtatPartie, lire: LireModule): MaScierie['planDAchats'] {
    const programme = lire<EtatDesPlans>('plans').achats?.[scierie.rang];
    const fixees = lundisAPlanifier('achats', jour, p).map((lundi) => ({ lundi, lignes: lignesDeLaSemaine(programme, lundi) }));
    const propositions = proposerLesAchats(scierie, fixees.map((s) => s.lignes), { lire, jourDeJeu: jour, graine });
    return { niveau: (programme ?? AUTOMATIQUE).niveau, semaines: fixees.map((s, rang) => ({ ...s, du: s.lundi, proposition: propositions[rang] })) };
  }

  function leCarnet(scierie: Scierie, jour: number, lire: LireModule): MaScierie['carnet'] {
    const carnet = carnetDe(lire<EtatDesScieries>('scierie'), scierie.rang);
    const { propositions, acceptees, retards, semainePassee } = carnet;
    const { sciages } = lire<EtatDesScieries>('scierie');
    // Ce que les commandes déjà vues prendront de chaque produit, dans l'ordre des échéances.
    const promis = new Map<string, number>();
    const voir = (c: CommandeDeSciages): CommandeDuJoueur => {
      const cle = cleDuProduit(c);
      const avantM3 = (promis.get(cle) ?? 0) + c.volumeM3 - c.pretM3;
      promis.set(cle, avantM3);
      const parJour = sciesParSemaine(semainePassee, c) / JOURS_PAR_SEMAINE;
      const { sechage } = monde().essences[c.essence].scie!;
      const joursDeSciage = Math.max(0, c.echeance - jour - (seVendSeche(c) ? sechage.cycleJours : 0));
      const secheATempsM3 = carnet.enSechage.filter((l) => l.essence === c.essence && l.certifie === c.certifie && l.sortLe <= c.echeance && familleDe(l) === c.famille).reduce((s, l) => s + l.volumeM3, 0);
      return { id: c.id, famille: c.famille, essence: c.essence, certifie: c.certifie, volumeM3: c.volumeM3, pretM3: c.pretM3, prixM3Centimes: c.prixM3, echeanceLe: c.echeance, retardPossible: avantM3 > secheATempsM3 + parJour * joursDeSciage, achatCentimes: estPrete(c) ? null : prixDAchat(c, sciages) };
    };
    return {
      acceptees: acceptees.map(voir), propositions: propositions.map(voir), retardsRecents: retards.length, penaliteEnPart: lireNombre(p, 'penalite_retard'), memoireDesRetardsMois: lireNombre(p, 'duree_memoire_retards_mois'),
      reglages: carnet.reglages, enStockM3: enStockM3(carnet), stock: stockParProduit(carnet), sechoirs: { cellules: scierie.cellulesDeSechoir, capaciteM3: scierie.cellulesDeSechoir * lireNombre(p, 'capacite_sechoir_m3'), occupeM3: auSechoirM3(carnet) }, sechageALAir: { occupeM3: aLAirM3(carnet), semaines: lireTable(p, 'duree_sechage_air_semaines') }, decoteComptant: lireNombre(p, 'decote_comptant'),
      capaciteM3: capaciteDuStockDeSciages(sciagesParSemaineM3(monde(), scierie), lireNombre(p, 'capacite_stock_sciages_semaines')),
    };
  }

  const familleDe = ({ essence, qualite }: { essence: string; qualite: QualiteSciable }): FamilleDeSciage => monde().essences[essence].scie!.familles[qualite];

  function stockParProduit({ stock }: EtatDuCarnet): MaScierie['carnet']['stock'] {
    const produits = new Map<string, MaScierie['carnet']['stock'][number]>();
    for (const { essence, qualite, certifie, volumeM3 } of stock) {
      const produit = { famille: familleDe({ essence, qualite }), essence, certifie };
      const cle = cleDuProduit(produit);
      produits.set(cle, { ...produit, volumeM3: (produits.get(cle)?.volumeM3 ?? 0) + volumeM3 });
    }
    return [...produits.values()].sort((a, b) => b.volumeM3 - a.volumeM3);
  }

  const sechoirs = creerReglesDeSechage(p);
  const seVendSeche = ({ famille }: CommandeDeSciages): boolean => sechoirs.seDemandeSeche(famille);

  const sciesParSemaine = (production: EtatDuCarnet['semainePassee'], commande: CommandeDeSciages): number =>
    production.filter((t) => cleDuProduit({ ...t, famille: familleDe(t) }) === cleDuProduit(commande)).reduce((s, { volumeM3 }) => s + volumeM3, 0);

  return { scieriesDuBassin, mesScieries };
}
