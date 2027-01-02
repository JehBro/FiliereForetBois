// Module « bots » : ce que les propriétaires et les acheteurs décident chaque jour.
//
// D-0184 (I-0061) : §8 le propriétaire décide de couper ; §5 l'acheteur offre sous pli ;
// §6 un acheteur pressé va voir les vendeurs, et le prix se négocie en peu d'échanges.

import type { Centimes } from '../argent/argent';
import { disponible, peutAcheter } from '../bots/comptes';
import { destinataires, offreDeLaScierie, peutRelancer, prendLInitiative } from '../bots/gre-a-gre';
import { creerDebouchesExterieurs } from '../bots/debouches-exterieurs';
import { coutArretEvite, limiteScierie, urgenceStock } from '../bots/limites';
import { reactionAuStock } from '../bots/vie-des-scieries';
import { espoir, prixDuMoment, repondre, type Position } from '../bots/moule';
import { offreSousPli } from '../bots/seance';
import { depuisM3, versM3, type Volume } from '../foret/grandeurs';
import type { CommandeDatee, ContexteDePas, ModuleDuNoyau } from '../ordonnanceur/ordonnanceur';
import { lireNombre, lireTable, valeurDeLaTable, type Parametres } from '../parametres';
import { estPremierJourDeLAnnee, estPremierJourDuMois, premierJourDuMois } from '../temps/calendrier';
import { aScierM3, prixAuBordM3, volumeTotal, type Composant } from './coupes';
import { creerCoupesDesProprietaires } from './coupes-des-proprietaires';
import { acheteurs, estJourDeSeance, lotsDeLaSeance, type EtatDuMarche, type LotSurPied } from './marche-du-bois';
import { achatsDeLaConsigne, boisDuLot, essenceDuBois, lignesDAchat, limiteDeLaConsigneM3, prixDesBoisAScierM3, proposerDesAchats, type LigneDAchat } from './achats-du-scieur';
import { prochaineEcheance, type EtatDesEmprunts } from './emprunts';
import { promisParLeJoueur } from './commandes-de-foret';
import { estPourLaScierie, estSaisie, exploitantDe, scieCetteEssence, scierieDestinataire, scieriesDuJoueur, scieriesOuvertes } from './exploitants';
import { coutDuTrajet, distanceDeLaForetM, type Monde, type Scierie } from './monde';
import { leJoueurVend } from './gestion-pour-autrui';
import type { EtatDesForets } from './proprietes';
import { creerBoisCertifie } from './bois-certifie';
import { creerBoisFaconne, type ChoisirUnePreneuse } from './bois-faconne';
import { creerVentesAuBordDeLaRoute, type CommandeDeVente } from './ventes-au-bord-de-la-route';
import { creerParcAGrumes } from './parc-a-grumes';
import { annoncer, caractere, EXTERIEUR, payerPlusTard, tresorerie, tresorerieLibre } from './ordres';
import type { creerNegociants } from './negociants';
import type { BoisDuChantier, EtatDeLExploitation } from './chantiers';
import { creerExterieurDuBassin } from './exterieur-du-bassin';
import { lotsDeLaScierie, lotsDuParc, type EtatDesStocks } from './stocks-et-transport';
import type { QualiteSciable } from './valeurs';
import { suiviParLeJoueur } from './offres-de-coupe';
import { creerPreparationDeLHiver } from './preparation-de-l-hiver';
import { enPeriodeHumide } from './arrets-de-chantier';
import { creerVendeursDeCoupes } from './vendeurs-de-coupes';
import { creerValeurDesScieries } from './valeur-des-scieries';
import { attenduParContratM3 } from './contrats-d-appro';
import { creerValeurDuBoisAuParc } from './valeur-du-bois-au-parc';

export interface EtatDesBots {
  // Jour du dernier échec, par « acheteur:lot » : on ne relance pas tout de suite.
  echecs: Record<string, number>;
  // Multiplicateur des chances de coupe de l'année en cours ; null avant le premier calcul.
  rythmeDesCoupes: number | null;
  // Bois au câble mis en vente depuis le début de l'année (D-0300 P3).
  vendueAuCable: Volume;
  // Petits propriétaires qui ont besoin d'argent, et depuis quel jour (D-0290 P5).
  besoinsDArgent: Record<string, number>;
  // Unités dont la coupe attend que les lots précédents de leur propriétaire soient vendus (D-0337 P5).
  coupesReportees: number[];
  // Bois coupé acheté au bord de la route depuis le premier du mois, par scierie, en m³ (D-0326 P4, D-0336 P1).
  achetesAuBordM3: Record<string, number>;
  // Bois rond acheté hors du bassin depuis le 1er janvier, par scierie, en m³ (D-0321 P2).
  acheteDehorsM3: Record<string, number>;
}

// De quoi juger un lot sans rien décider : l'écran s'en sert aussi.
type CeQuOnVoit = Pick<ContexteDePas, 'lire' | 'jourDeJeu' | 'graine'>;

// Un lot dont la scierie sait scier au moins une essence. Au m³, puis pour tout le lot, avec ce que l'achat coûtera ensuite.
interface LotRegarde {
  lot: number;
  limiteDuM3: number;
  offreDuM3: number;
  // Ce qu'elle écrit sur son pli, et ce que l'achat lui coûterait en tout.
  montant: Centimes;
  offre: Centimes;
  // Ce que le lot prendrait à son parc.
  volumeM3: number;
}

export interface ExamenDUneScierie {
  scierie: Scierie;
  acheteur: string;
  // Sous son plancher de trésorerie et sans risque d'arrêt, elle n'achète rien.
  sansArgent: boolean;
  regardes: LotRegarde[];
  // Les lots sur lesquels elle offre : tous ceux qu'elle pourrait payer et recevoir s'ils étaient seuls (D-0401 P1).
  choisis: number[];
  budget: Centimes;
  // Ce qu'elle peut encore acheter ce mois-ci.
  resteM3: number;
}

type Negociants = Pick<ReturnType<typeof creerNegociants>, 'preneurs' | 'offrirEnSeance'>;

const JOURS_PAR_AN = 365; // constante : année de jeu, D-0183
const MOIS_PAR_AN = 12; // constante : calendrier
const JOURS_PAR_MEMOIRE = 7; // constante : jours d'une semaine

const scies = (scierie: Scierie, { composants }: Pick<LotSurPied, 'composants'>, monde: Monde): boolean[] =>
  composants.filter((c) => c.usage === 'sciage').map((c) => scieCetteEssence(scierie, c.essence, monde));

// D-0404 P2 : une essence qu'elle scie suffit ; elle revend les autres au bord de la route.
export const peutAcheterLeLot = (scierie: Scierie, lot: Pick<LotSurPied, 'composants'>, monde: Monde): boolean => scies(scierie, lot, monde).includes(true);

// Le joueur ne livre à sa scierie que ce qu'elle scie en entier.
export function peutToutScier(scierie: Scierie, lot: Pick<LotSurPied, 'composants'>, monde: Monde): boolean {
  const essences = scies(scierie, lot, monde);
  return essences.length > 0 && !essences.includes(false);
}

export function creerBots(monde: () => Monde, p: Parametres, negociants: Negociants) {
  const nombre = (nom: string) => lireNombre(p, nom);

  const proprietaires = creerCoupesDesProprietaires(monde, p);
  const valeurs = creerValeurDesScieries(p);
  const vendeurs = creerVendeursDeCoupes(monde, p);
  const { estimationM3 } = vendeurs;
  const auParc = creerValeurDuBoisAuParc(monde, p);
  const valeurAuParcM3 = (essence: string, qualite: QualiteSciable, scierie: Scierie, certifie: boolean, { lire }: CeQuOnVoit) => auParc.valeurAuParcM3(essence, qualite, scierie, certifie, lire);
  const exterieur = creerExterieurDuBassin(monde, p);
  const auBordDeLaRoute = creerVentesAuBordDeLaRoute(monde, p);
  const boisFaconne = creerBoisFaconne(monde, p);
  const boisCertifie = creerBoisCertifie(monde, p);
  const parcs = creerParcAGrumes(monde, p);
  const debouches = creerDebouchesExterieurs(p);

  // Une scierie saisie finit de scier son bois, sans en racheter.
  const quiAchetent = ({ lire }: ContexteDePas) => scieriesOuvertes(lire, monde()).filter((s) => !estSaisie(lire, s.id));

  // Valeur d'un m³ du lot une fois scié, frais déduits.
  function valeurDuLotM3(lot: LotSurPied, scierie: Scierie, contexte: CeQuOnVoit): number {
    const trajet = coutDuTrajet(monde(), distanceDeLaForetM(monde(), scierie, lot.unite));
    const certifie = boisCertifie.sciagesCertifies(scierie, lot, contexte);
    const valeur = exterieur.boisPour(scierie, lot.composants, contexte.jourDeJeu).reduce((total, c) => {
      const essence = monde().essences[c.essence];
      if (c.usage !== 'sciage' || essence.scie === undefined) return total + versM3(c.volume) * prixAuBordM3(c, monde());
      const { chargeCamionM3 } = essence;
      const qualites = c.qualites ?? essence.qualites;
      const netM3 = (q: QualiteSciable) => valeurAuParcM3(c.essence, q, scierie, certifie, contexte) - trajet / chargeCamionM3;
      // Le rebut ne se scie pas : il se revend au bord de la route.
      const moyenM3 = qualites.Q1 * netM3('Q1') + qualites.Q2 * netM3('Q2') + qualites.Q3 * netM3('Q3') + qualites.rebut * essence.prixIndustrieM3;
      return total + versM3(c.volume) * moyenM3;
    }, 0);
    return Math.round(valeur / versM3(volumeTotal(lot.composants))) - lot.exploitationM3;
  }

  const exploitant = (scierie: Scierie, contexte: CeQuOnVoit) => exploitantDe(contexte.lire, monde(), scierie);

  // La consigne C2 du joueur, si c'est sa scierie et qu'il l'a réglée.
  const consigneDe = (scierie: Scierie, contexte: CeQuOnVoit) => (exploitant(scierie, contexte) === monde().joueur ? lignesDAchat(contexte.lire, monde(), scierie, contexte.jourDeJeu, p) : null);

  function interesse(lot: LotSurPied, scierie: Scierie, contexte: CeQuOnVoit): boolean {
    // Le joueur ne s'achète pas ses propres coupes ni celles qu'il vend pour un autre, et sa scierie lui laisse celles dont il s'occupe.
    const acheteur = exploitant(scierie, contexte);
    const pourLeJoueur = acheteur === monde().joueur;
    if (lot.vendeur === acheteur || (pourLeJoueur && (leJoueurVend(monde(), contexte.lire<EtatDesForets>('forets'), lot) || suiviParLeJoueur(contexte.lire, lot.id)))) return false;
    return peutAcheterLeLot(scierie, lot, monde()) && boisCertifie.accepte(scierie, lot, contexte);
  }

  const sansSciage = (lot: LotSurPied) => lot.composants.every((c) => c.usage === 'industrie');

  // Le bois sur pied ou en cours de coupe qu'elle a acheté.
  function sesChantiers(scierie: Scierie, { lire }: CeQuOnVoit): BoisDuChantier[] {
    const estPourElle = estPourLaScierie(lire, monde(), scierie);
    return lire<EtatDeLExploitation>('exploitation').bois.filter((b) => estPourElle(b.acheteur, b));
  }

  function couverture(scierie: Scierie, contexte: CeQuOnVoit) {
    const attendu = sesChantiers(scierie, contexte).reduce((s, b) => s + volumeTotal(b.composants.filter((c) => c.usage === 'sciage')), 0);
    return {
      stockM3: avantLHiver.stockDisponibleM3(scierie, contexte.lire, contexte.jourDeJeu),
      achetesNonLivresM3: versM3(attendu),
      contratsAttendusM3: attenduParContratM3(contexte.lire, scierie, contexte.jourDeJeu),
      consommationJourM3: versM3(valeurs.consommationJour(scierie, contexte.jourDeJeu, contexte.lire)),
    };
  }

  const joursDeStockCible = valeurDeLaTable(lireTable(p, 'jours_stock_cible'), 'scierie', 'jours_stock_cible');
  const avantLHiver = creerPreparationDeLHiver(monde, p, joursDeStockCible);

  function cibleDeStockM3(scierie: Scierie, contexte: CeQuOnVoit): number {
    const parJour = versM3(valeurs.consommationJour(scierie, contexte.jourDeJeu, contexte.lire));
    return avantLHiver.cibleM3(scierie, parJour, contexte.lire, contexte.jourDeJeu);
  }

  const urgenceSelon = (cibleM3: number, besoins: ReturnType<typeof couverture>): number => urgenceStock(cibleM3 / besoins.consommationJourM3, besoins);
  const urgenceDeLaScierie = (scierie: Scierie, contexte: ContexteDePas): number => urgenceSelon(cibleDeStockM3(scierie, contexte), couverture(scierie, contexte));

  // D-0317 P4 [CONTRAT PROPOSÉ] : ce que voit la scierie, c'est le bois coupé, au bord de la route et à
  // son parc. Au-dessus de sa cible, elle ne rachète ce mois-ci qu'une part de ce qu'elle scie, et
  // revend les coupes intactes qui dépassent sa prévision, les dernières achetées d'abord.
  function reaction(scierie: Scierie, contexte: ContexteDePas) {
    const { lire, jourDeJeu } = contexte;
    const parJour = versM3(valeurs.consommationJour(scierie, jourDeJeu, lire));
    const parAn = parJour * JOURS_PAR_AN;
    const stock = avantLHiver.stockDisponibleM3(scierie, lire, jourDeJeu);
    const cible = cibleDeStockM3(scierie, contexte);
    const { chantiers } = lire<EtatDeLExploitation>('exploitation');
    const enCours = new Set(chantiers.chantiers.filter((c) => c.equipe !== undefined).map((c) => c.id));
    const enForet = sesChantiers(scierie, contexte).filter((b) => !b.enVente);
    const intactes = enForet.filter((b) => !b.entame && !enCours.has(b.id));
    const r = reactionAuStock(stock, cible, parAn / MOIS_PAR_AN, parAn, intactes.map((b) => ({ id: String(b.id), ou: 'coupe_en_foret' })));
    return { plafondDuMoisM3: stock > cible ? r.achatsMensuelsM3 : Infinity, previsionA12MoisM3: r.previsionA12MoisM3, enForet, revendables: new Set(r.lotsRevendables) };
  }

  function revendreDesCoupes(scierie: Scierie, contexte: ContexteDePas): void {
    // Le joueur décide lui-même de son bois.
    if (exploitant(scierie, contexte) === monde().joueur) return;
    const { previsionA12MoisM3, enForet, revendables } = reaction(scierie, contexte);
    let enTropM3 = enForet.reduce((s, b) => s + aScierM3(b.composants), 0) - previsionA12MoisM3;
    for (const bois of [...enForet].sort((a, b) => b.id - a.id)) {
      const m3 = aScierM3(bois.composants);
      if (m3 === 0 || m3 > enTropM3 || !revendables.has(String(bois.id))) continue;
      enTropM3 -= m3;
      contexte.ordonner('exploitation', { type: 'remettre_en_vente', id: bois.id });
      contexte.ordonner('marche', { type: 'remettre_en_vente', bois });
    }
  }

  function coutDUnArretM3(scierie: Scierie, { jourDeJeu, lire }: CeQuOnVoit): Centimes {
    const chargesFixesDuJour = (valeurs.chargesFixesDuMois(scierie, jourDeJeu, lire) * MOIS_PAR_AN) / JOURS_PAR_AN;
    return coutArretEvite(chargesFixesDuJour, versM3(valeurs.consommationJour(scierie, jourDeJeu, lire)));
  }

  function limiteM3(lot: LotSurPied, scierie: Scierie, urgence: number, contexte: ContexteDePas): number {
    const lignes = consigneDe(scierie, contexte);
    return lignes !== null ? limiteDeLaConsigneM3(lot, scierie, lignes, monde(), contexte.lire) : limiteSansConsigneM3(lot, scierie, urgence, contexte);
  }

  function limiteSansConsigneM3(lot: LotSurPied, scierie: Scierie, urgence: number, contexte: CeQuOnVoit): number {
    const valeur = valeurDuLotM3(lot, scierie, contexte);
    const arret = coutDUnArretM3(scierie, contexte);
    // Seul le bois qu'elle sciera évite un arrêt : le reste du lot n'y change rien.
    const partSciable = aScierM3(exterieur.boisPour(scierie, lot.composants, contexte.jourDeJeu)) / versM3(volumeTotal(lot.composants));
    return limiteScierie(valeur, Math.max(0, valeur) * nombre('marge_cible'), arret * partSciable, urgence);
  }

  // Un bot garde quelques mois de charges d'avance. Le joueur part avec bien moins : sa scierie
  // garde de quoi payer tout ce qui est déjà engagé, et rien de plus (R-37). Ses scieries puisent dans
  // la même caisse.
  function plancherDeTresorerie(scierie: Scierie, contexte: ContexteDePas): Centimes {
    const { lire } = contexte;
    if (exploitant(scierie, contexte) !== monde().joueur) return Math.round((monde().tresoreriesDeDepart[scierie.id] * nombre('plancher_tresorerie_bot_mois')) / nombre('tresorerie_depart_bot_mois'));
    const siennes = scieriesDuJoueur(lire, monde());
    const chargesFixes = siennes.reduce((s, sienne) => s + valeurs.chargesFixesDuMois(sienne, contexte.jourDeJeu, lire), 0);
    const chaqueMois = lire<EtatDesEmprunts>('emprunts').prets.reduce((s, pret) => s + prochaineEcheance(pret), chargesFixes);
    const enForet = lire<EtatDeLExploitation>('exploitation').bois.filter((b) => b.acheteur === monde().joueur).reduce((s, b) => s + depensesDApres(b.composants, b.coutM3, b.unite, scierieDestinataire(siennes, b, monde())!), 0);
    const recu = siennes.reduce((s, sienne) => s + lotsDeLaScierie(lire, monde(), sienne).reduce((t, l) => t + versM3(l.volume) * coutDeSciageM3(l.essence, sienne), 0), 0);
    return Math.round(promisParLeJoueur(lire, monde()) + chaqueMois * nombre('horizon_engagements_mois') + enForet + recu);
  }

  const coutDeSciageM3 = (essence: string, scierie: Scierie) => (monde().essences[essence].scie?.partTransformee ?? 0) * scierie.coutVariableM3;

  // Ce qu'une coupe achetée coûte encore avant la première vente de sciages : travaux,
  // transport et sciage. Le reste se vend au bord de la route.
  function depensesDApres(composants: Composant[], travauxM3: Centimes, unite: number, scierie: Scierie): Centimes {
    const trajet = coutDuTrajet(monde(), distanceDeLaForetM(monde(), scierie, unite));
    return composants.reduce((s, c) => {
      const m3 = c.usage === 'sciage' ? travauxM3 + trajet / monde().essences[c.essence].chargeCamionM3 + coutDeSciageM3(c.essence, scierie) : Math.max(0, travauxM3 - prixAuBordM3(c, monde()));
      return s + versM3(c.volume) * m3;
    }, 0);
  }

  // Le joueur réserve tout le bois qu'il doit, même à une échéance lointaine.
  const horizonDesEngagements = (acheteur: string) => (acheteur === monde().joueur ? Infinity : nombre('horizon_engagements_mois'));

  // Un bot a son plancher pour ces dépenses.
  const suitesDeLAchat = (lot: LotSurPied, scierie: Scierie, contexte: ContexteDePas): Centimes =>
    (exploitant(scierie, contexte) === monde().joueur ? Math.round(depensesDApres(exterieur.boisPour(scierie, lot.composants, contexte.jourDeJeu), lot.exploitationM3, lot.unite, scierie)) : 0);

  // U-0147, mode assisté : ce qu'elle achèterait seule, semaine après semaine, de quoi atteindre sa cible de
  // stock puis remplacer ce qu'elle scie. Une semaine que le joueur a fixée compte pour ce qu'il a fixé.
  function proposerLesAchats(scierie: Scierie, fixees: (LigneDAchat[] | null)[], contexte: CeQuOnVoit): LigneDAchat[][] {
    const deLaConsigne = achatsDeLaConsigne(contexte.lire, monde(), scierie, p);
    if (deLaConsigne !== null) return fixees.map(() => deLaConsigne);
    const besoins = couverture(scierie, contexte);
    const cibleM3 = cibleDeStockM3(scierie, contexte);
    const urgence = urgenceSelon(cibleM3, besoins);
    const { lots, indices } = contexte.lire<EtatDuMarche>('marche');
    const candidats = lots.filter((lot) => lot.enVenteDepuis !== null && interesse(lot, scierie, contexte)).flatMap((lot) => {
      const limite = limiteSansConsigneM3(lot, scierie, urgence, contexte);
      const bois = Object.fromEntries(Object.entries(boisDuLot(lot, monde(), contexte.lire)).filter(([cle]) => scieCetteEssence(scierie, essenceDuBois(cle), monde())));
      const boisM3 = Object.values(bois).reduce((s, m3) => s + m3, 0);
      return limite <= 0 || boisM3 === 0 ? [] : [{ id: lot.id, gain: limite - estimationM3(lot, indices), bois, prixM3: prixDesBoisAScierM3(lot, limite, boisM3, monde()) }];
    }).sort((a, b) => b.gain - a.gain || a.id - b.id);
    let manqueM3 = cibleM3 - besoins.stockM3 - besoins.achetesNonLivresM3 - besoins.contratsAttendusM3;
    return fixees.map((fixee) => {
      manqueM3 += besoins.consommationJourM3 * JOURS_PAR_MEMOIRE;
      const proposition = proposerDesAchats(candidats, Math.max(0, manqueM3));
      manqueM3 -= (fixee ?? proposition).reduce((s, l) => s + l.volumeM3ParSemaine, 0);
      return proposition;
    });
  }

  const auLot = (prixM3: number, lot: LotSurPied): Centimes => Math.round(prixM3 * versM3(lot.volumeAnnonce));

  // Prix gagnant le plus bas observé récemment sur des bois semblables ; sans vente
  // récente, l'estimation du bois.
  function plancherObserveM3(lot: LotSurPied, marche: EtatDuMarche, jour: number): number {
    const debut = jour - nombre('memoire_offres_semaines') * JOURS_PAR_MEMOIRE;
    const produits = new Set(lot.composants.flatMap((c) => (c.usage === 'sciage' ? [monde().essences[c.essence].correspondance.prix_sur_pied] : [])));
    const rapports = marche.cotations
      .filter((c) => c.jour >= debut && produits.has(c.produit))
      .map((c) => c.prixUnitaireCentimes / marche.indices[c.produit]);
    return Math.round(estimationM3(lot, marche.indices) * Math.min(1, ...rapports));
  }

  function achetesCeMoisM3(scierie: Scierie, { lire, jourDeJeu }: ContexteDePas): number {
    const estPourElle = estPourLaScierie(lire, monde(), scierie);
    return lire<EtatDuMarche>('marche').ventes.filter((v) => estPourElle(v.acheteur, v) && v.jour >= premierJourDuMois(jourDeJeu)).reduce((s, v) => s + v.aScierM3, 0);
  }

  // Ce que chaque scierie pense d'une séance : les lots qu'elle regarde, ce qu'elle en offrirait, et ce qui la limite.
  // Le banc B6 s'en sert pour dire pourquoi un lot reste sans offre (D-0398 P2).
  function examinerLaSeance(contexte: ContexteDePas): ExamenDUneScierie[] {
    const marche = contexte.lire<EtatDuMarche>('marche');
    const catalogue = lotsDeLaSeance(marche, contexte.jourDeJeu, monde());
    return quiAchetent(contexte).map((scierie) => {
      const urgence = urgenceDeLaScierie(scierie, contexte);
      const acheteur = exploitant(scierie, contexte);
      const plancher = plancherDeTresorerie(scierie, contexte);
      if (!peutAcheter(tresorerie(contexte, monde(), acheteur), plancher, urgence)) return { scierie, acheteur, sansArgent: true, regardes: [], choisis: [], budget: 0, resteM3: 0 };
      const regardes = catalogue.filter((lot) => interesse(lot, scierie, contexte)).map((lot): LotRegarde => {
        const limiteDuM3 = limiteM3(lot, scierie, urgence, contexte);
        const offreDuM3 = offreSousPli(limiteDuM3, plancherObserveM3(lot, marche, contexte.jourDeJeu), nombre('concurrents_depart'));
        const suites = suitesDeLAchat(lot, scierie, contexte);
        const offre = auLot(offreDuM3, lot);
        return { lot: lot.id, limiteDuM3, offreDuM3, montant: offre, offre: offre + suites, volumeM3: aScierM3(exterieur.boisPour(scierie, lot.composants, contexte.jourDeJeu)) };
      });
      const budget = disponible(tresorerieLibre(contexte, monde(), acheteur, horizonDesEngagements(acheteur)), plancher, 0);
      const deCeMois = achetesCeMoisM3(scierie, contexte);
      // Une consigne dit déjà combien acheter.
      const resteM3 = consigneDe(scierie, contexte) === null ? reaction(scierie, contexte).plafondDuMoisM3 - deCeMois : Infinity;
      return { scierie, acheteur, sansArgent: false, regardes, choisis: regardes.filter((l) => l.offreDuM3 > 0 && l.offre <= budget && l.volumeM3 <= resteM3).map((l) => l.lot), budget, resteM3 };
    });
  }

  function offrirEnSeance(contexte: ContexteDePas): void {
    const marche = contexte.lire<EtatDuMarche>('marche');
    const catalogue = lotsDeLaSeance(marche, contexte.jourDeJeu, monde());
    const rangs = acheteurs(monde());
    for (const { scierie: { rang: pour }, acheteur: nom, regardes, choisis, budget, resteM3 } of examinerLaSeance(contexte)) {
      if (choisis.length === 0) continue;
      const acheteur = rangs.indexOf(nom);
      contexte.ordonner('marche', { type: 'plafonner', plafond: { acheteur, pour, montantCentimes: budget, ...(resteM3 === Infinity ? {} : { placeLibreM3: resteM3 }) } });
      for (const { lot, montant, offre, volumeM3 } of regardes.filter((l) => choisis.includes(l.lot))) contexte.ordonner('marche', { type: 'offrir', offre: { acheteur, lot, montantCentimes: montant, engageCentimes: offre, place: volumeM3, pour } });
    }
    negociants.offrirEnSeance(catalogue, { plancherObserveM3: (lot) => plancherObserveM3(lot, marche, contexte.jourDeJeu) }, contexte);
    for (const lot of industriePleine(contexte) ? [] : catalogue) {
      const montant = auLot(offreDeLIndustrieM3(lot) ?? 0, lot);
      if (montant > 0) contexte.ordonner('marche', { type: 'offrir', offre: { acheteur: rangs.indexOf(industrielDuLot(lot)), lot: lot.id, montantCentimes: montant } });
    }
  }

  // D-0288 P7, D-0359 P1 : l'industrie prend, à son prix, ce qui n'est pas sciable et les lots où le bois
  // d'œuvre est minoritaire. Le débardage est déjà dans le coût d'exploitation du lot.
  function offreDeLIndustrieM3(lot: LotSurPied): Centimes | null {
    const total = volumeTotal(lot.composants);
    const auBordM3 = Math.round(lot.composants.reduce((s, c) => s + versM3(c.volume) * monde().essences[c.essence].prixIndustrieM3, 0) / versM3(total));
    const partBoisDOeuvre = volumeTotal(lot.composants.filter((c) => c.usage === 'sciage')) / total;
    return debouches.offreIndustrielleSurPied(partBoisDOeuvre, nombre('part_max_bois_oeuvre_lot_industrie'), auBordM3, { abattageM3: lot.exploitationM3, debardageM3: 0 });
  }

  const industrielDuLot = (lot: LotSurPied) => monde().industriels[lot.id % monde().industriels.length];

  // ---------------------------------------------------------------- gré à gré

  // Sans accord, `offerte` est ce que l'acheteur a proposé de mieux. Le nombre de contre-propositions
  // est borné (D-0142).
  function negocier(lot: LotSurPied, acheteur: Position, vendeur: Position): { prix: number } | { offerte: number } {
    let offre = prixDuMoment('acheteur', acheteur);
    if (offre <= 0) return { offerte: 0 };
    if (vendeurs.neMarchandePas(lot)) return vendeurs.reponse(lot, vendeur, offre).action === 'accepte' ? { prix: offre } : { offerte: offre };
    let offerte = offre;
    for (let echange = 0; echange <= nombre('echanges_max'); echange++) {
      const [cote, position] = echange % 2 === 0 ? (['vendeur', vendeur] as const) : (['acheteur', acheteur] as const); // constante : chacun son tour
      const reponse = repondre(cote, position, offre);
      if (reponse.action === 'refuse') break;
      if (reponse.action === 'accepte') return { prix: offre };
      offre = reponse.prix;
      if (cote === 'acheteur') offerte = offre;
    }
    return { offerte };
  }

  function prospecter(scierie: Scierie, echecs: Record<string, number>, contexte: ContexteDePas): void {
    const urgence = urgenceDeLaScierie(scierie, contexte);
    // Une consigne réglée se tient toute seule ; sinon, seule une scierie qui va manquer de bois sollicite.
    const surConsigne = consigneDe(scierie, contexte) !== null;
    if (!surConsigne && !prendLInitiative(urgence, nombre('seuil_initiative'), { archetype: 'scierie', boisDeChauffage: false })) return;
    const acheteur = exploitant(scierie, contexte);
    const solde = tresorerie(contexte, monde(), acheteur);
    const plancher = plancherDeTresorerie(scierie, contexte);
    if (!peutAcheter(solde, plancher, urgence)) return;

    let budget = disponible(tresorerieLibre(contexte, monde(), acheteur, horizonDesEngagements(acheteur)), plancher, 0);
    const { lots, indices } = contexte.lire<EtatDuMarche>('marche');
    const positionDAchat = (limite: number, estimation: number): Position => ({
      espoir: Math.min(limite, espoir('acheteur', estimation, estimation, nombre('ecart_espoir'))),
      limite,
      urgence,
      caractere: caractere(scierie.id, contexte.graine, p),
    });
    const cle = (lot: LotSurPied) => `${scierie.id}:${lot.id}`;
    const payable = (lot: LotSurPied, limite: number) => Math.floor(offreDeLaScierie(limite, Math.max(0, budget - suitesDeLAchat(lot, scierie, contexte)) / versM3(lot.volumeAnnonce)));
    const candidats = lots
      .filter((lot) => lot.enGreAGre && lot.enVenteDepuis !== null && interesse(lot, scierie, contexte))
      .filter((lot) => echecs[cle(lot)] === undefined || peutRelancer(echecs[cle(lot)], contexte.jourDeJeu, nombre('delai_relance_jours')))
      .map((lot) => ({ lot, limite: payable(lot, limiteM3(lot, scierie, urgence, contexte)), estimation: Math.round(estimationM3(lot, indices)) }))
      .filter((c) => c.limite > 0)
      .sort((a, b) => b.limite - b.estimation - (a.limite - a.estimation) || a.lot.id - b.lot.id);

    for (const { lot, limite, estimation } of destinataires(candidats, nombre('propositions_max_par_tour'))) {
      const vendeur = vendeurs.position(lot, contexte);
      // L'argent promis aux lots précédents n'est plus disponible.
      const issue = negocier(lot, positionDAchat(payable(lot, limite), estimation), vendeur);
      const prix = 'prix' in issue ? auLot(issue.prix, lot) : 0;
      if ('offerte' in issue && issue.offerte > 0) contexte.ordonner('marche', { type: 'refuser_une_offre', lot: lot.id, montant: auLot(issue.offerte, lot) });
      const suites = suitesDeLAchat(lot, scierie, contexte);
      if (prix <= 0 || prix + suites > budget || prix < (lot.prixMinimum ?? 0)) {
        echecs[cle(lot)] = contexte.jourDeJeu;
        continue;
      }
      budget -= prix + suites;
      contexte.ordonner('marche', { type: 'conclure', lot: lot.id, acheteur, prix, pour: scierie.rang });
    }
  }

  // D-0321 P2 : une scierie qui va manquer de bois, et que le bassin n'a pas servie, en fait venir de
  // l'extérieur. Rend ce qu'elle a acheté, en m³. Une consigne du joueur ne porte que sur les coupes du bassin.
  function acheterDehors(scierie: Scierie, dejaAcheteM3: number, contexte: ContexteDePas): number {
    const { lire } = contexte;
    // En période humide, rien de ce qui est encore en forêt n'arrivera à temps (D-0332 point 5).
    const besoins = { ...couverture(scierie, contexte), ...(enPeriodeHumide(lire, monde(), contexte.jourDeJeu) ? { achetesNonLivresM3: 0 } : {}) };
    const cibleM3 = cibleDeStockM3(scierie, contexte);
    const presse = urgenceSelon(cibleM3, besoins);
    if (consigneDe(scierie, contexte) !== null || !prendLInitiative(presse, nombre('seuil_initiative'), { archetype: 'scierie', boisDeChauffage: false })) return 0;
    const acheteur = exploitant(scierie, contexte);
    const plancher = plancherDeTresorerie(scierie, contexte);
    if (!peutAcheter(tresorerie(contexte, monde(), acheteur), plancher, presse)) return 0;

    const manqueM3 = cibleM3 - besoins.stockM3 - besoins.achetesNonLivresM3;
    // Le camion décharge au stock d'entrée (U-0028).
    const placeM3 = versM3(parcs.placeALEntree(parcs.trier(scierie, lotsDuParc(lire<EtatDesStocks>('stocks'), scierie))));
    const volumeM3 = Math.min(manqueM3, placeM3, exterieur.resteAchetableM3(besoins.consommationJourM3, dejaAcheteM3));
    const arret = coutDUnArretM3(scierie, contexte);
    const certifie = boisCertifie.sciagesCertifies(scierie, null, contexte);
    const achat = exterieur.lotDuDehors(scierie, volumeM3, contexte.jourDeJeu, (essence, qualite) => {
      const valeur = Math.round(valeurAuParcM3(essence, qualite, scierie, certifie, contexte));
      return limiteScierie(valeur, Math.max(0, valeur) * nombre('marge_cible'), arret, presse);
    });
    if (achat === null) return 0;
    const { montant, bois } = achat;
    const sciage = acheteur === monde().joueur ? bois.reduce((s, b) => s + b.volumeM3 * coutDeSciageM3(b.essence, scierie), 0) : 0;
    if (montant + sciage > disponible(tresorerieLibre(contexte, monde(), acheteur, horizonDesEngagements(acheteur)), plancher, 0)) return 0;
    contexte.ordonner('stocks', { type: 'livrer_de_l_exterieur', scierie: scierie.rang, arrivages: bois.map(({ essence, qualite, volumeM3: m3, prixM3 }) => ({ proprietaire: acheteur, essence, qualite, volume: depuisM3(m3), coutM3: prixM3 })) });
    payerPlusTard(contexte, valeurDeLaTable(lireTable(p, 'delai_paiement_jours'), 'bois_rond', 'delai_paiement_jours'), { de: acheteur, vers: EXTERIEUR, montant, motif: { poste: 'achat_de_bois' } });
    return achat.volumeM3;
  }

  // D-0293 P4 : pleins, les acheteurs d'industrie laissent déjà du bois au bord des routes.
  const industriePleine = ({ lire }: ContexteDePas) => lire<EtatDeLExploitation>('exploitation').enAttente.length > 0;

  function vendreALIndustrie(echecs: Record<string, number>, contexte: ContexteDePas): void {
    if (industriePleine(contexte)) return;
    for (const lot of contexte.lire<EtatDuMarche>('marche').lots.filter((l) => l.enGreAGre && l.enVenteDepuis !== null)) {
      const offreM3 = offreDeLIndustrieM3(lot);
      if (offreM3 === null || offreM3 <= 0) continue;
      const prix = auLot(offreM3, lot);
      if (sansSciage(lot)) {
        if (prix >= (lot.prixMinimum ?? 0)) contexte.ordonner('marche', { type: 'conclure', lot: lot.id, acheteur: industrielDuLot(lot), prix });
        continue;
      }
      // Pour un lot qu'une scierie pourrait prendre, le vendeur compare : l'industrie ne monte pas au-dessus de son prix.
      const cle = `industrie:${lot.id}`;
      if (echecs[cle] !== undefined) continue;
      if (prix >= (lot.prixMinimum ?? 0) && 'prix' in negocier(lot, { espoir: offreM3, limite: offreM3, urgence: 0, caractere: 1 }, vendeurs.position(lot, contexte))) {
        contexte.ordonner('marche', { type: 'conclure', lot: lot.id, acheteur: industrielDuLot(lot), prix });
      } else {
        echecs[cle] = contexte.jourDeJeu;
        contexte.ordonner('marche', { type: 'refuser_une_offre', lot: lot.id, montant: prix });
      }
    }
  }

  // D-0317 P4 : au-dessus de sa cible de stock, une scierie n'achète plus qu'une part de ce qu'elle
  // scie chaque mois. Elle paie le prix du jour si le bois lui rapporte plus, transport compris ; la
  // plus proche passe d'abord. `achetesM3` retient ce que chacune a déjà acheté ainsi ce mois-ci.
  // Le joueur qui a réglé sa consigne d'achat choisit lui-même son bois.
  function preneuses(achetesM3: Record<string, number>, contexte: ContexteDePas): ChoisirUnePreneuse {
    const candidates = quiAchetent(contexte).filter((s) => consigneDe(s, contexte) === null).map((scierie) => {
      const acheteur = exploitant(scierie, contexte);
      return {
        scierie,
        acheteur,
        resteM3: reaction(scierie, contexte).plafondDuMoisM3 - achetesCeMoisM3(scierie, contexte) - (achetesM3[scierie.id] ?? 0),
        caisse: disponible(tresorerieLibre(contexte, monde(), acheteur, horizonDesEngagements(acheteur)), plancherDeTresorerie(scierie, contexte), 0),
      };
    });
    return (lot, prix) => {
      const m3 = versM3(lot.volume);
      const rapporte = (scierie: Scierie) => (valeurAuParcM3(lot.essence, lot.qualite as QualiteSciable, scierie, boisCertifie.sciagesCertifies(scierie, lot, contexte), contexte) - auBordDeLaRoute.transportM3(lot, scierie, contexte.lire)) * m3;
      const preneuse = candidates
        .filter(({ scierie, acheteur, resteM3, caisse }) => acheteur !== lot.proprietaire && scieCetteEssence(scierie, lot.essence, monde()) && resteM3 >= m3 && caisse >= prix && rapporte(scierie) >= prix && boisCertifie.accepte(scierie, lot, contexte))
        .sort((a, b) => auBordDeLaRoute.distanceM(lot, a.scierie, contexte.lire) - auBordDeLaRoute.distanceM(lot, b.scierie, contexte.lire))[0];
      if (preneuse === undefined) return null;
      // Les scieries du joueur paient de la même caisse.
      for (const c of candidates) if (c.acheteur === preneuse.acheteur) c.caisse -= prix;
      preneuse.resteM3 -= m3;
      achetesM3[preneuse.scierie.id] = (achetesM3[preneuse.scierie.id] ?? 0) + m3;
      return { acheteur: preneuse.acheteur, pour: preneuse.scierie.rang };
    };
  }

  // Les scieries d'abord, au même prix ; un négociant prend ce qu'elles laissent (D-0336 P7).
  function choisirUnePreneuse(achetesM3: Record<string, number>, contexte: ContexteDePas): ChoisirUnePreneuse {
    const scieries = preneuses(achetesM3, contexte);
    const exportateurs = negociants.preneurs(contexte);
    return (lot, prix) => scieries(lot, prix) ?? exportateurs(lot, prix);
  }

  const module: ModuleDuNoyau = {
    nom: 'bots',
    rythme: 'jour',
    etape: 'bots',
    etatInitial: (): EtatDesBots => ({ echecs: {}, rythmeDesCoupes: null, vendueAuCable: 0, besoinsDArgent: {}, coupesReportees: [], acheteDehorsM3: {}, achetesAuBordM3: {} }),
    agir(etat, contexte) {
      const { jourDeJeu } = contexte;
      const delai = nombre('delai_relance_jours');
      // Un échec plus vieux que le délai de relance ne sert plus à rien.
      const echecs = Object.fromEntries(Object.entries((etat as EtatDesBots).echecs).filter(([, jour]) => !peutRelancer(jour, jourDeJeu, delai)));
      let { rythmeDesCoupes, vendueAuCable, besoinsDArgent, coupesReportees } = etat as EtatDesBots;
      if (rythmeDesCoupes === null || estPremierJourDeLAnnee(jourDeJeu)) rythmeDesCoupes = proprietaires.rythmeDeLAnnee(contexte);
      if (estPremierJourDeLAnnee(jourDeJeu)) {
        vendueAuCable = 0;
        // Un besoin qui n'a pas trouvé d'acheteur continue.
        besoinsDArgent = { ...proprietaires.besoinsDArgent(contexte), ...vendeurs.besoinsSansVente(besoinsDArgent, contexte.lire) };
      }
      const acheteDehorsM3 = estPremierJourDeLAnnee(jourDeJeu) ? {} : { ...(etat as EtatDesBots).acheteDehorsM3 };
      if (estPremierJourDuMois(jourDeJeu)) {
        ({ vendueAuCable, coupesReportees } = proprietaires.deciderLesCoupes(rythmeDesCoupes, { vendueAuCable, coupesReportees }, contexte));
        for (const scierie of quiAchetent(contexte)) revendreDesCoupes(scierie, contexte);
      }
      if (estJourDeSeance(jourDeJeu, monde(), p)) offrirEnSeance(contexte);
      for (const scierie of quiAchetent(contexte)) {
        prospecter(scierie, echecs, contexte);
        const dejaM3 = acheteDehorsM3[scierie.id] ?? 0;
        const achetesM3 = acheterDehors(scierie, dejaM3, contexte);
        if (achetesM3 > 0) acheteDehorsM3[scierie.id] = dejaM3 + achetesM3;
      }
      vendreALIndustrie(echecs, contexte);
      const achetesAuBordM3 = estPremierJourDuMois(jourDeJeu) ? {} : { ...(etat as EtatDesBots).achetesAuBordM3 };
      if (boisFaconne.estJourDeVente(jourDeJeu)) boisFaconne.vendreLaSemaine(choisirUnePreneuse(achetesAuBordM3, contexte), contexte);
      return { echecs, rythmeDesCoupes, vendueAuCable, besoinsDArgent, coupesReportees, acheteDehorsM3, achetesAuBordM3 };
    },
    // Le contenu a été lu à la réception (lireCommandeDeVente).
    appliquerCommande(etat, recue: CommandeDatee, contexte) {
      const commande = recue as unknown as CommandeDeVente;
      const precedent = etat as EtatDesBots;
      if (auBordDeLaRoute.refus(commande, contexte.jourDeJeu, contexte.lire) === null) {
        const achetesAuBordM3 = { ...precedent.achetesAuBordM3 };
        auBordDeLaRoute.vendre(commande, choisirUnePreneuse(achetesAuBordM3, contexte), contexte);
        return { ...precedent, achetesAuBordM3 };
      }
      annoncer(contexte, { unite: null, nom: 'commande_sans_effet' });
      return etat;
    },
  };

  return { module, proposerLesAchats, examinerLaSeance };
}
