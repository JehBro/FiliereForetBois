// Modules « plans » et « scierie » : le plan de la semaine, puis le sciage de chaque jour.
//
// D-0160 S2, D-0215 J3 : le plan se fait le mardi pour la semaine suivante, dans la limite
// de la capacité. D-0243 : rendements en chaîne. Les sciages partent sur le marché national, et une
// petite part en commandes sur mesure du voisinage (D-0319 P1).

import { appliquerTaux, type Centimes } from '../argent/argent';
import { hausseDeCadence } from '../bots/vie-des-scieries';
import { ecartEnCloche } from '../calcul/cloche';
import { depuisM3, versM3, type Volume } from '../foret/grandeurs';
import { prixSurMesure, volumeSurMesureDuBassin, volumeSurMesureVendu, type PrimesSurMesure } from '../marche/prix-des-produits';
import type { CommandeDatee, ContexteDePas, ModuleDuNoyau } from '../ordonnanceur/ordonnanceur';
import { lireNombre, lireTable, valeurDeLaTable, type Parametres } from '../parametres';
import { capaciteDuStockDeSciages, clotureALEcheance, prixAuComptant } from '../scierie/carnet';
import { estLeJourDuPlan, planDeLaSemaine, semaineDuPlan } from '../supply/pilotage';
import { estPremierJourDuMois, jourDeLaSemaine, premierJourDuMois } from '../temps/calendrier';
import { ajouter, carnetDe, creerCarnetDeCommandes, estPrete, mettreALAir, mettreAuSechoir, mettreDeCote, noterLaProduction, obeir, ranger, refusDeReponse, type AchatDeSciages, type CommandeDeSciages, type EtatDuCarnet, type OrdreDuCarnet, type ProductionDeSciages, type TasDeSciages } from './carnet-de-commandes';
import { chantierDeLigne, estALArret } from './changement-de-ligne';
import { creerAchatDeSciages } from './achat-de-sciages';
import { disponibleDuJoueur, type LireModule } from './commandes-de-foret';
import { creerPannesDeLigne } from './pannes-de-ligne';
import { aAccesAuSurMesure, estSaisie, estSonAnniversaire, exploitantDe, scieriesDuJoueur, scieriesOuvertes, MODULE_DU_PARC, type AnneeDeScierie, type EtatDuParc, type MoisDeSciage } from './exploitants';
import { ajouterALaFamille, AUCUN_SCIAGE, creerMarcheDesSciages, prixDeReferenceDuProduit, type EtatDesSciages, type ParFamille } from './marche-des-sciages';
import { creerBoisCertifie } from './bois-certifie';
import { scierieRemiseCeSoir } from './depart-des-scolytes';
import { creerCalculDeLImpot } from './impots-de-la-partie';
import { sciagesParSemaineM3, type Monde, type Scierie } from './monde';
import { annoncer, EXTERIEUR, payer, payerPlusTard, tirage } from './ordres';
import { lotsDeLaScierie, lotsDuParc, type EtatDesStocks } from './stocks-et-transport';
import { aScierAujourdhui, noterLesPrises, prendre, prendreSelonLePlan, refusDePlan, suivreLOrdre, type OrdreDeProduction, type Prise, type ProgrammeDeProduction, type RefusDePlan, type SemaineSciee } from './plan-de-production';
import { avecLOrdreDePlan, creerPlansDuJoueur, estUnOrdreDePlan, type OrdreDePlan, type PlansDuJoueur, type RefusDOrdreDePlan } from './plans-du-joueur';
import { AUTOMATIQUE, JOURS_PAR_SEMAINE, lignesDeLaSemaine, prochainLundi, sansLesSemainesFinies } from './programme';
import type { QualiteSciable, TailleDeLigne } from './valeurs';
import { creerValeurDesScieries } from './valeur-des-scieries';
import { creerReglesDeSechage } from './sechage-des-scieries';

export interface PlanDeSciage {
  scierie: string;
  premierJour: number;
  dernierJour: number;
  // En automatique : tout le bois de la scierie, dans la limite de sa ligne.
  volumeParJour: Volume;
  // Ce que la ligne sciera en plus ou en moins de son plan, en part.
  ecart?: number;
}

export interface EtatDesPlans extends PlansDuJoueur {
  plans: PlanDeSciage[];
  // Par rang de scierie, ce que le joueur a réglé (U-0141).
  programmes?: Record<number, ProgrammeDeProduction>;
}

export interface EtatDesScieries {
  consomme: Volume; // bois rond scié depuis le début de la partie
  dontVenuDehors: Volume; // acheté hors du bassin (D-0321 P6)
  sciages: EtatDesSciages;
  // Par rang de scierie, pour celles du joueur : le dernier jour de sciage et les derniers mois, du
  // plus ancien au plus récent.
  duJoueur: Record<number, SciagePourLeJoueur>;
  // Par rang de scierie, pour celles du joueur (D-0338).
  carnets: Record<number, EtatDuCarnet>;
  // Par rang de scierie, les dernières années finies, de la plus ancienne à la plus récente.
  annees: Record<number, AnneeDeScierie[]>;
  // Par rang de scierie, ses pertes pas encore déduites de son impôt (D-0331 P6).
  deficits: Record<number, Centimes>;
  // Par rang de scierie, depuis son dernier anniversaire.
  deLAnnee: Record<number, AnneeEnCours>;
  // Par rang de scierie, ce que l'année des bots seuls a laissé avant charges fixes : ses années
  // d'avant la partie sont tirées autour (D-0320 P2).
  margeDeLaPremiereAnnee: Record<number, Centimes>;
  // Par rang de scierie, ce que valent les sciages du mois : à leur prix, et au prix de départ.
  ventesDuMois: Record<number, { auPrix: number; auDepart: number }>;
  // Par rang de scierie, ce qu'elle scie en plus ce mois-ci parce que ses prix ont monté (D-0317 P2 b).
  hausses: Record<number, number>;
  // Par rang de scierie, les dernières semaines planifiées par le joueur, celle en cours comprise (U-0141).
  semainesPlanifiees?: Record<number, SemaineSciee[]>;
}

export interface SciagePourLeJoueur {
  dernierJour: JourDeSciage | null;
  mois: MoisDeSciage[];
}

export interface AnneeEnCours {
  // Ventes moins bois, transformation et contributions ; les charges fixes n'y sont pas.
  marge: Centimes;
  chiffreDAffaires: Centimes;
  sciagesM3: number;
}

export interface JourDeSciage {
  jour: number;
  prevuM3: number;
  scieM3: number;
  sciagesM3: number;
  connexesM3: number;
}

export const JOURS_OUVRES = 5; // constante : du lundi au vendredi
const JOURS_PAR_AN = 365; // constante : année de jeu, D-0183
const MOIS_PAR_AN = 12; // constante : calendrier
const SEMAINES_GARDEES = 4; // constante : technique, un mois de production à comparer au plan

// Ce que la scierie doit scier un jour de cette semaine, selon le joueur ou en automatique.
export function volumeParJour({ plans, programmes }: EtatDesPlans, { id, rang }: Pick<Scierie, 'id' | 'rang'>, jour: number): Volume | null {
  const plan = plans.find((pl) => pl.scierie === id && pl.premierJour <= jour && jour <= pl.dernierJour);
  if (plan === undefined) return null;
  const lignes = lignesDeLaSemaine(programmes?.[rang], plan.premierJour);
  return lignes === null ? plan.volumeParJour : Math.round((lignes.reduce((s, l) => s + depuisM3(l.volumeM3), 0) * (1 + (plan.ecart ?? 0))) / JOURS_OUVRES);
}

// Une nouvelle ligne qui entre en service dans la semaine tourne dès ce jour-là (D-0364 P3).
export function capaciteDeLaSemaine(scierie: Scierie, dernierJour: number, monde: Monde, valeurs: ReturnType<typeof creerValeurDesScieries>, { jourDeJeu, lire }: Pick<ContexteDePas, 'jourDeJeu' | 'lire'>): Volume {
  const chantier = chantierDeLigne(lire, scierie);
  return JOURS_OUVRES * (chantier !== null && chantier.enServiceLe <= dernierJour ? monde.avecLaLigne(scierie, chantier.ligne).capaciteJour : valeurs.capaciteJour(scierie, jourDeJeu, lire));
}

export const avecLOrdre = (etat: EtatDesPlans, ordre: OrdreDeProduction | OrdreDePlan): EtatDesPlans =>
  (estUnOrdreDePlan(ordre) ? avecLOrdreDePlan(etat, ordre) : { ...etat, programmes: { ...etat.programmes, [ordre.scierie]: suivreLOrdre(etat.programmes?.[ordre.scierie] ?? AUTOMATIQUE, ordre) } });

// Rend null si l'ordre peut être suivi.
export function creerVerificationDesPlans(monde: () => Monde, p: Parametres) {
  const valeurs = creerValeurDesScieries(p);
  const autres = creerPlansDuJoueur(monde, p);
  return (ordre: OrdreDeProduction | OrdreDePlan, jour: number, lire: LireModule): RefusDePlan | RefusDOrdreDePlan | null =>
    (estUnOrdreDePlan(ordre) ? autres.refus(ordre, jour, lire) : refusDePlan(ordre, jour, prochainLundi(jour, p), (scierie, lundi) => versM3(capaciteDeLaSemaine(scierie, lundi + JOURS_PAR_SEMAINE - 1, monde(), valeurs, { jourDeJeu: jour, lire })), lire, monde()));
}

export function creerPlans(monde: () => Monde, p: Parametres): ModuleDuNoyau {
  const valeurs = creerValeurDesScieries(p);
  const refus = creerVerificationDesPlans(monde, p);
  const autres = creerPlansDuJoueur(monde, p);

  // Volume voulu : tout le bois que la scierie possède ; le débit réel s'écarte un peu du plan.
  function planifier(scierie: Scierie, contexte: ContexteDePas): PlanDeSciage {
    const bois = lotsDeLaScierie(contexte.lire, monde(), scierie).filter((l) => l.transfertVers === undefined).reduce((s, l) => s + l.volume, 0);
    const prevue = semaineDuPlan(contexte.jourDeJeu, lireNombre(p, 'jour_semaine_depart'));
    const semaine = planDeLaSemaine(bois, capaciteDeLaSemaine(scierie, prevue.dernierJour, monde(), valeurs, contexte));
    const ecart = lireNombre(p, 'variabilite_debit_semaine') * ecartEnCloche(() => tirage(contexte).uniforme());
    return { scierie: scierie.id, ...prevue, volumeParJour: Math.max(0, Math.round((semaine * (1 + ecart)) / JOURS_OUVRES)), ecart };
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
      const { plans, programmes = {} } = etat as EtatDesPlans;
      const enCours = plans.filter((plan) => plan.dernierJour >= jourDeJeu);
      // Une scierie perdue laisse son programme.
      const gardes = scieriesDuJoueur(contexte.lire, monde()).filter((s) => programmes[s.rang] !== undefined).map((s) => [s.rang, sansLesSemainesFinies(programmes[s.rang], jourDeJeu)]);
      return { plans: [...enCours, ...scieriesOuvertes(contexte.lire, monde()).map((s) => planifier(s, contexte))], programmes: Object.fromEntries(gardes), ...autres.ranger(etat as EtatDesPlans, jourDeJeu, contexte.lire) };
    },
    // Le contenu a été lu à la réception (lireOrdreDeProduction, lireOrdreDePlan).
    appliquerCommande(recu, commande, contexte) {
      const etat = recu as EtatDesPlans;
      const ordre = commande as unknown as OrdreDeProduction | OrdreDePlan;
      if (refus(ordre, contexte.jourDeJeu, contexte.lire) === null) return estUnOrdreDePlan(ordre) ? autres.suivre(etat, ordre, contexte) : avecLOrdre(etat, ordre);
      annoncer(contexte, { unite: null, ...('scierie' in ordre ? { scierie: ordre.scierie } : {}), nom: 'commande_sans_effet' });
      return etat;
    },
  };
}

type BilanDuSciage = Omit<MoisDeSciage, 'mois' | 'ligne'> & { connexesM3: number };

interface Sciage {
  scie: Volume;
  venuDehors: Volume;
  annee: AnneeEnCours;
  auPrix: number;
  auDepart: number;
  produitCeMois: ParFamille;
  certifieCeMois: ParFamille;
  exportes: ParFamille;
  bilan: BilanDuSciage;
  carnet: EtatDuCarnet | null;
}

const RIEN_SCIE: AnneeEnCours = { marge: 0, chiffreDAffaires: 0, sciagesM3: 0 };

const MOIS_GARDES = 12; // constante : technique, un an de coûts de revient

const AUCUN_JOUR: SciagePourLeJoueur = { dernierJour: null, mois: [] };

function noter({ mois }: SciagePourLeJoueur, { connexesM3, ...bilan }: BilanDuSciage, ligne: TailleDeLigne, prevuM3: number, jour: number): SciagePourLeJoueur {
  const premier = premierJourDuMois(jour);
  const enCours = mois.find((m) => m.mois === premier);
  const cumul = { mois: premier, ligne, ...bilan };
  if (enCours !== undefined) for (const cle of Object.keys(bilan) as (keyof typeof bilan)[]) cumul[cle] += enCours[cle];
  return {
    dernierJour: { jour, prevuM3, scieM3: bilan.scieM3, sciagesM3: bilan.sciagesM3, connexesM3 },
    mois: [...mois.filter((m) => m !== enCours), cumul].slice(-MOIS_GARDES),
  };
}

export function creerScieries(monde: () => Monde, p: Parametres): ModuleDuNoyau {
  const marche = creerMarcheDesSciages(monde, p);
  const delaiDePaiement = valeurDeLaTable(lireTable(p, 'delai_paiement_jours'), 'sciages_et_transformes', 'delai_paiement_jours');
  const penaliteDeRetard = lireNombre(p, 'penalite_retard');
  const decoteComptant = lireNombre(p, 'decote_comptant');
  const { sciagesCertifies } = creerBoisCertifie(monde, p);
  const valeurs = creerValeurDesScieries(p);
  const pannes = creerPannesDeLigne(p);
  const prixDAchat = creerAchatDeSciages(monde, p);
  const impot = creerCalculDeLImpot(p);
  const anneesDeJugement = lireNombre(p, 'annees_jugement_fin_de_vie');
  const hausseMax = lireNombre(p, 'hausse_cadence_max');
  const primes = lireTable(p, 'prime_sur_mesure') as unknown as PrimesSurMesure;
  const partSurMesure = lireNombre(p, 'part_sur_mesure_production');

  // Les commandes sur mesure d'un jour ouvré, en m³ de sciages, pour tout le bassin.
  function surMesureDuJour(): number {
    const parAn = volumeSurMesureDuBassin(monde().productionDeSciagesRapporteeM3, partSurMesure);
    return (parAn * JOURS_PAR_SEMAINE) / (JOURS_PAR_AN * JOURS_OUVRES);
  }

  const prixDuSciage = (sciages: EtatDesSciages) => ({ essence, qualite, certifie }: Pick<TasDeSciages, 'essence' | 'qualite' | 'certifie'>) => marche.debouche(monde().essences[essence].scie!, qualite, certifie, sciages).prixDeVenteM3;
  const reglesDuCarnet = (sciages: EtatDesSciages) => creerCarnetDeCommandes(monde, p, prixDuSciage(sciages));
  const capaciteEnSciagesM3 = (scierie: Scierie) => capaciteDuStockDeSciages(sciagesParSemaineM3(monde(), scierie), lireNombre(p, 'capacite_stock_sciages_semaines'));

  const sechoirs = creerReglesDeSechage(p);
  const capaciteDesSechoirsM3 = ({ cellulesDeSechoir }: Scierie) => cellulesDeSechoir * lireNombre(p, 'capacite_sechoir_m3');

  // Une grume promise à une autre de ses scieries attend son camion.
  const grumesDuParc = (scierie: Scierie, { lire }: ContexteDePas) => lotsDuParc(lire<EtatDesStocks>('stocks'), scierie).filter((l) => l.transfertVers === undefined);

  // La semaine que le joueur a remplie, avec ce qui en est déjà scié ; null : elle se scie en automatique.
  function semaineDuJoueur({ rang }: Scierie, lundi: number, dejaSciees: SemaineSciee[], { lire }: ContexteDePas): SemaineSciee | null {
    const lignes = lignesDeLaSemaine(lire<EtatDesPlans>('plans').programmes?.[rang], lundi);
    return lignes && { lundi, lignes, scie: dejaSciees.find((s) => s.lundi === lundi)?.scie ?? {} };
  }

  function grumesDuJour(scierie: Scierie, plan: PlanDeSciage, semaine: SemaineSciee | null, contexte: ContexteDePas): { prevu: Volume; prises: Prise[] } {
    // Le prévu est celui d'un jour sans panne.
    const sansPanne = pannes.hausseSansPanne();
    const partTournee = 1 - pannes.partPerdueLe(scierie, contexte);
    if (semaine === null) {
      const prevu = Math.round(plan.volumeParJour * sansPanne);
      return { prevu, prises: prendre(grumesDuParc(scierie, contexte), Math.round(prevu * partTournee)) };
    }
    const capacite = Math.round(valeurs.capaciteJour(scierie, contexte.jourDeJeu, contexte.lire) * sansPanne);
    const voulus = (deCeJour: Volume) => aScierAujourdhui(semaine, plan.ecart ?? 0, JOURS_OUVRES - jourDeLaSemaine(contexte.jourDeJeu, p), deCeJour);
    return { prevu: voulus(capacite).reduce((s, v) => s + v.volume, 0), prises: prendreSelonLePlan(grumesDuParc(scierie, contexte), voulus(Math.round(capacite * partTournee)), monde()) };
  }

  function scier(scierie: Scierie, grumes: Prise[], sciages: EtatDesSciages, surMesureM3: number, carnetDuMatin: EtatDuCarnet | null, contexte: ContexteDePas): Sciage {
    const { jourDeJeu } = contexte;
    const exploitant = exploitantDe(contexte.lire, monde(), scierie);
    let { produitCeMois, certifieCeMois, exportes } = sciages;
    let venuDehors = 0;
    const scie = grumes.reduce((s, g) => s + g.volume, 0);
    let auPrix = 0;
    let auDepart = 0;
    let connexes = 0;
    let transforme = 0;
    let sciagesM3Total = 0;
    let certifiesM3 = 0;
    let bois = 0;
    let carnet = carnetDuMatin;
    // Ce qui part au comptant, et ce que valent les sciages mis de côté pour une commande.
    let comptantM3 = 0;
    let auComptant = 0;
    let enCommande = 0;
    // Sciages verts qu'un sécheur du dehors prend faute de place ici (D-0352 P3).
    let auSecheur = 0;
    let energie = 0;
    const vendreAuComptant = (tas: TasDeSciages) => {
      comptantM3 += tas.volumeM3;
      auComptant += tas.volumeM3 * prixDuSciage(sciages)(tas);
    };
    if (carnet !== null) {
      const servi = reglesDuCarnet(sciages).servirDepuisLeStock(carnet, jourDeJeu, capaciteEnSciagesM3(scierie));
      ({ carnet } = servi);
      enCommande += servi.valeur;
      servi.auComptant.forEach(vendreAuComptant);
    }
    for (const { lot, volume } of grumes) {
      const scie = monde().essences[lot.essence].scie!;
      const qualite = lot.qualite as QualiteSciable;
      const sciagesM3 = versM3(volume) * scie.partSciee;
      const certifie = sciagesCertifies(scierie, lot.venuDehors ? null : lot, contexte);
      const tas: TasDeSciages = { essence: lot.essence, qualite, certifie, volumeM3: sciagesM3 };
      if (lot.venuDehors) venuDehors += volume;
      const { prixM3, prixDeVenteM3, horsDuBassin } = marche.debouche(scie, qualite, certifie, sciages);
      auPrix += sciagesM3 * prixDeVenteM3;
      auDepart += sciagesM3 * prixDeReferenceDuProduit(scie, qualite);
      let libreM3 = sciagesM3;
      let vertsM3 = 0;
      // Sécher à l'air ne coûte pas d'énergie.
      let aLAirM3 = 0;
      if (carnet !== null && scie.seVendSec[qualite]) {
        const auSechoir = mettreAuSechoir(noterLaProduction(carnet, tas), tas, jourDeJeu + scie.sechage.cycleJours, capaciteDesSechoirsM3(scierie));
        const dehors = mettreALAir(auSechoir.carnet, { ...tas, volumeM3: sciagesM3 - auSechoir.entreM3 }, jourDeJeu + sechoirs.dureeALAirJours(monde().essences[lot.essence].groupe, jourDeJeu), capaciteEnSciagesM3(scierie));
        ({ carnet, entreM3: aLAirM3 } = dehors);
        vertsM3 = sciagesM3 - auSechoir.entreM3 - aLAirM3;
        auSecheur += vertsM3 * prixM3;
        libreM3 = 0;
      } else if (carnet !== null) {
        const mis = mettreDeCote(noterLaProduction(carnet, tas), scie.familles[qualite], tas);
        enCommande += mis.valeur;
        const range = ranger(mis.carnet, { ...tas, volumeM3: sciagesM3 - mis.reserveM3 }, capaciteEnSciagesM3(scierie));
        ({ carnet, auComptantM3: libreM3 } = range);
      }
      vendreAuComptant({ ...tas, volumeM3: libreM3 });
      // Un bot a les séchoirs qu'il lui faut : il encaisse ses sciages secs le jour du sciage.
      if (scie.seVendSec[qualite]) energie += (sciagesM3 - vertsM3 - aLAirM3) * scie.sechage.energieM3;
      const dansLeBassinM3 = horsDuBassin ? 0 : sciagesM3 - vertsM3;
      if (dansLeBassinM3 < sciagesM3) exportes = ajouterALaFamille(exportes, scie.familles[qualite], sciagesM3 - dansLeBassinM3);
      if (dansLeBassinM3 > 0) produitCeMois = ajouterALaFamille(produitCeMois, scie.familles[qualite], dansLeBassinM3);
      if (dansLeBassinM3 > 0 && certifie) certifieCeMois = ajouterALaFamille(certifieCeMois, scie.familles[qualite], dansLeBassinM3);
      if (certifie) certifiesM3 += sciagesM3;
      connexes += versM3(volume) * scie.connexesM3;
      transforme += versM3(volume) * scie.partTransformee;
      sciagesM3Total += sciagesM3;
      bois += versM3(volume) * (lot.coutM3 ?? 0);
    }
    const scieM3 = versM3(scie);
    const transformation = Math.round(transforme * scierie.coutVariableM3);
    const sechage = Math.round(energie);
    // Les petits lots sur commande portent sur les mêmes sciages, payés plus cher que le jour même.
    const surMesureVendus = volumeSurMesureVendu(comptantM3, surMesureM3);
    const prixMoyen = comptantM3 === 0 ? 0 : Math.round(auComptant / comptantM3);
    // D-0344 P2 : le joueur brade ce qu'il n'a pas vendu en commande. Un bot n'a pas de carnet, il vend au prix du marché.
    const prixBrade = carnet === null ? prixMoyen : prixAuComptant(prixMoyen, decoteComptant);
    const surMesure = prixSurMesure(prixMoyen, scierie.ligne, primes) ?? prixBrade;
    const recette = auComptant + surMesureVendus * (surMesure - prixMoyen) - (comptantM3 - surMesureVendus) * (prixMoyen - prixBrade) + auSecheur;
    const bilan: BilanDuSciage = {
      scieM3, sciagesM3: sciagesM3Total, certifiesM3, connexesM3: scieM3 - transforme,
      boisCentimes: Math.round(bois), transformationCentimes: transformation + sechage, ventesCentimes: Math.round(recette + enCommande), connexesCentimes: Math.round(connexes),
    };
    if (grumes.length === 0 && recette === 0 && enCommande === 0) return { scie: 0, venuDehors, annee: RIEN_SCIE, auPrix, auDepart, produitCeMois, certifieCeMois, exportes, bilan, carnet };
    if (grumes.length > 0) contexte.ordonner('stocks', { type: 'scier', prises: grumes.map(({ lot, volume }) => ({ lot: lot.id, volume })) });
    payer(contexte, { de: exploitant, vers: EXTERIEUR, montant: transformation, motif: { poste: 'sciage' } });
    if (sechage > 0) payer(contexte, { de: exploitant, vers: EXTERIEUR, montant: sechage, motif: { poste: 'sechage' } });
    payerPlusTard(contexte, delaiDePaiement, { de: EXTERIEUR, vers: exploitant, montant: Math.round(recette), motif: { poste: 'vente_de_sciages' } });
    // D-0288 P7 : les acheteurs d'industrie prennent aussi les connexes.
    payerPlusTard(contexte, delaiDePaiement, { de: monde().industriels[scierie.rang % monde().industriels.length], vers: exploitant, montant: Math.round(connexes), motif: { poste: 'vente_de_connexes' } });
    const contributions = appliquerTaux(Math.round(recette + connexes), monde().tauxCvo.scierie);
    payerPlusTard(contexte, delaiDePaiement, { de: exploitant, vers: EXTERIEUR, montant: contributions, motif: { poste: 'cvo_de_la_scierie' } });
    const annee = { marge: Math.round(recette + enCommande + connexes - bois) - transformation - sechage - contributions, chiffreDAffaires: Math.round(recette + enCommande + connexes), sciagesM3: sciagesM3Total };
    return { scie, venuDehors, annee, auPrix, auDepart, produitCeMois, certifieCeMois, exportes, bilan, carnet };
  }

  // Une commande part dès qu'elle est prête, au plus tard à l'échéance (D-0344 P4).
  function livrerLesCommandes(carnet: EtatDuCarnet, scierie: Scierie, contexte: ContexteDePas): EtatDuCarnet {
    const { jourDeJeu } = contexte;
    const { joueur } = monde();
    const finies = carnet.acceptees.filter((c) => estPrete(c) || c.echeance <= jourDeJeu);
    const enRetard = finies.filter((c) => !estPrete(c));
    encaisser(finies, contexte);
    for (const { volumeM3, pretM3, prixM3 } of enRetard) {
      const montant = clotureALEcheance(volumeM3, pretM3, prixM3, penaliteDeRetard).penaliteCentimes;
      payer(contexte, { de: joueur, vers: EXTERIEUR, montant, motif: { poste: 'penalite_de_commande' } });
      annoncer(contexte, { unite: null, scierie: scierie.rang, nom: 'commande_en_retard', montant });
    }
    return { ...carnet, acceptees: carnet.acceptees.filter((c) => !finies.includes(c)), retards: [...carnet.retards, ...enRetard.map(() => jourDeJeu)] };
  }

  function encaisser(commandes: CommandeDeSciages[], contexte: ContexteDePas): void {
    for (const { volumeM3, pretM3, prixM3 } of commandes) toucher(clotureALEcheance(volumeM3, pretM3, prixM3, penaliteDeRetard).payeCentimes, contexte);
  }

  function toucher(montant: Centimes, contexte: ContexteDePas): void {
    const { joueur } = monde();
    payerPlusTard(contexte, delaiDePaiement, { de: EXTERIEUR, vers: joueur, montant, motif: { poste: 'vente_de_sciages' } });
    payerPlusTard(contexte, delaiDePaiement, { de: joueur, vers: EXTERIEUR, montant: appliquerTaux(montant, monde().tauxCvo.scierie), motif: { poste: 'cvo_de_la_scierie' } });
  }

  // Il a perdu ou vendu la scierie : les clients prennent ce qui est prêt, sans pénalité, et le stock
  // part au comptant.
  function rendreLesCarnets({ carnets, sciages }: EtatDesScieries, contexte: ContexteDePas): EtatDesScieries['carnets'] {
    const siennes = new Set(scieriesDuJoueur(contexte.lire, monde()).map((s) => String(s.rang)));
    const perdus = Object.entries(carnets).filter(([rang]) => !siennes.has(rang));
    if (perdus.length === 0) return carnets;
    for (const [, carnet] of perdus) {
      encaisser(carnet.acceptees, contexte);
      toucher(reglesDuCarnet(sciages).valeurDuStock(carnet), contexte);
    }
    return Object.fromEntries(Object.entries(carnets).filter(([rang]) => siennes.has(rang)));
  }

  const haussesDuMois = (ventes: EtatDesScieries['ventesDuMois']): EtatDesScieries['hausses'] =>
    Object.fromEntries(Object.entries(ventes).map(([rang, { auPrix, auDepart }]) => [rang, auDepart === 0 ? 0 : hausseDeCadence(auPrix, auDepart, hausseMax)]));

  return {
    nom: 'scierie',
    rythme: 'jour',
    etape: 'scierie',
    etatInitial: (): EtatDesScieries => ({ deficits: {}, carnets: {}, consomme: 0, dontVenuDehors: 0, sciages: AUCUN_SCIAGE, duJoueur: {}, annees: {}, deLAnnee: {}, margeDeLaPremiereAnnee: {}, ventesDuMois: {}, hausses: {} }),
    // La veille de son anniversaire, l'année d'une scierie se ferme : elle est jugée le lendemain.
    agir(precedent, contexte) {
      const etat = sciageDuJour(precedent as EtatDesScieries, contexte);
      const demain = contexte.jourDeJeu + 1;
      const finissent = scieriesOuvertes(contexte.lire, monde()).filter((s) => estSonAnniversaire(contexte.lire, s, demain));
      if (finissent.length === 0) return etat;
      const annees = { ...etat.annees };
      const deLAnnee = { ...etat.deLAnnee };
      const deficits = { ...etat.deficits };
      for (const scierie of finissent) {
        // Un anniversaire avant la fin de la première année ne ferme qu'un morceau d'année.
        if (demain >= JOURS_PAR_AN) {
          const finie = anneeFinie(scierie, deLAnnee[scierie.rang] ?? RIEN_SCIE, contexte);
          annees[scierie.rang] = [...(annees[scierie.rang] ?? []), finie].slice(-anneesDeJugement);
          deficits[scierie.rang] = payerLImpot(scierie, finie, deficits[scierie.rang] ?? 0, contexte);
        }
        deLAnnee[scierie.rang] = RIEN_SCIE;
      }
      return { ...etat, annees, deLAnnee, deficits };
    },
    // Le contenu a été lu à la réception (lireOrdreDuCarnet).
    appliquerCommande(recu, commandeRecue: CommandeDatee, contexte) {
      const etat = recu as EtatDesScieries;
      const ordre = commandeRecue as unknown as OrdreDuCarnet;
      const refusee = refusDeReponse(ordre, contexte.lire, monde(), etat.carnets) !== null;
      if (!refusee && ordre.type === 'acheter_des_sciages') return acheterDesSciages(etat, ordre, contexte);
      if (!refusee) return { ...etat, carnets: { ...etat.carnets, [ordre.scierie]: obeir(carnetDe(etat, ordre.scierie), ordre) } };
      annoncer(contexte, { unite: null, scierie: ordre.scierie, nom: 'commande_sans_effet' });
      return etat;
    },
  };

  // U-0146 : payés comme le joueur est payé des siens, au même délai.
  function acheterDesSciages(etat: EtatDesScieries, ordre: AchatDeSciages, contexte: ContexteDePas): EtatDesScieries {
    const { scierie } = ordre;
    const carnet = carnetDe(etat, scierie);
    const montant = prixDAchat(carnet.acceptees.find((c) => c.id === ordre.commande)!, etat.sciages);
    if (montant > disponibleDuJoueur(contexte.lire, monde())) {
      annoncer(contexte, { unite: null, scierie, nom: 'commande_sans_effet' });
      return etat;
    }
    payerPlusTard(contexte, delaiDePaiement, { de: monde().joueur, vers: EXTERIEUR, montant, motif: { poste: 'achat_de_sciages' } });
    annoncer(contexte, { unite: null, scierie, nom: 'sciages_achetes', montant });
    const avant = etat.deLAnnee[scierie] ?? RIEN_SCIE;
    return { ...etat, carnets: { ...etat.carnets, [scierie]: obeir(carnet, ordre) }, deLAnnee: { ...etat.deLAnnee, [scierie]: { ...avant, marge: avant.marge - montant } } };
  }

  // D-0293 P9. Le bois d'une année ne compte qu'une fois scié : la variation des stocks est déjà
  // dans la marge. Le joueur, lui, déclare tout ensemble (impots-de-la-partie.ts).
  // Rend les pertes qu'elle pourra déduire l'an prochain.
  function payerLImpot(scierie: Scierie, { marge }: AnneeDeScierie, deficits: Centimes, contexte: ContexteDePas): Centimes {
    const { jourDeJeu: jour, lire } = contexte;
    if (exploitantDe(lire, monde(), scierie) !== scierie.id) return 0;
    const { rachat, enServiceLe } = lire<EtatDuParc>(MODULE_DU_PARC).lignes[scierie.rang];
    const debut = Math.max(jour - JOURS_PAR_AN, enServiceLe);
    const amortissements = valeurs.comptable(scierie, debut, lire) - valeurs.comptable(scierie, jour, lire);
    // Les intérêts d'une ligne rachetée à crédit, à parts égales sur la durée du prêt.
    const interets = rachat === null || jour >= rachat.jusquAu ? 0 : rachat.mensualite * MOIS_PAR_AN - Math.round(valeurs.prixDesLignesNeuves(scierie) / valeurs.dureeDAmortissement);
    const annee = impot(marge - amortissements - interets, deficits);
    payer(contexte, { de: scierie.id, vers: EXTERIEUR, montant: annee.impot });
    return annee.deficits;
  }

  function anneeFinie(scierie: Scierie, { marge, chiffreDAffaires, sciagesM3 }: AnneeEnCours, { jourDeJeu, lire }: ContexteDePas): AnneeDeScierie {
    return { avantChargesFixes: marge, marge: marge - valeurs.chargesFixesDuMois(scierie, jourDeJeu, lire) * MOIS_PAR_AN, chiffreDAffaires, sciagesM3 };
  }

  function carnetDuScenario(sciages: EtatDesSciages, jour: number): EtatDesScieries['carnets'] {
    const remise = scierieRemiseCeSoir(monde(), jour);
    if (remise === null) return {};
    const { essence } = remise;
    const { Q1, Q2, Q3 } = monde().essences[essence].qualites;
    const production = Object.entries({ Q1, Q2, Q3 }).filter(([, part]) => part > 0).map(([qualite, part]) =>
      ({ essence, qualite: qualite as QualiteSciable, certifie: false, volumeM3: (remise.commandesFermesSciagesM3 * part) / (Q1 + Q2 + Q3) }));
    return { [remise.rang]: reglesDuCarnet(sciages).carnetDejaPlein(production, remise.moisDeCommandesFermes, jour) };
  }

  // Une scierie saisie finit son bois : elle ne prend plus de commandes.
  function semaineDuCarnet(scierie: Scierie, carnet: EtatDuCarnet, sciages: EtatDesSciages, contexte: ContexteDePas): EtatDuCarnet {
    const regles = reglesDuCarnet(sciages);
    const suivant = regles.nouvelleSemaine(carnet, contexte.jourDeJeu);
    return estSaisie(contexte.lire, scierie.id) ? { ...suivant, propositions: [] } : regles.appliquerLaConsigne(suivant, sciagesDesGrumes(scierie, contexte));
  }

  function sciagesDesGrumes(scierie: Scierie, contexte: ContexteDePas): ProductionDeSciages {
    return grumesDuParc(scierie, contexte).reduce<ProductionDeSciages>((s, lot) =>
      ajouter(s, { essence: lot.essence, qualite: lot.qualite as QualiteSciable, certifie: sciagesCertifies(scierie, lot.venuDehors ? null : lot, contexte), volumeM3: versM3(lot.volume) * monde().essences[lot.essence].scie!.partSciee }), []);
  }

  function sciageDuJour(etat: EtatDesScieries, contexte: ContexteDePas): EtatDesScieries {
    const { jourDeJeu } = contexte;
    let { consomme, dontVenuDehors, sciages, duJoueur, hausses } = etat;
    const margeDeLaPremiereAnnee = { ...etat.margeDeLaPremiereAnnee };
    const deLAnnee = { ...etat.deLAnnee };
    const semainesPlanifiees = { ...etat.semainesPlanifiees };
    let ventesDuMois = { ...etat.ventesDuMois };
    const carnets = { ...rendreLesCarnets(etat, contexte), ...carnetDuScenario(sciages, jourDeJeu) };
    if (estPremierJourDuMois(jourDeJeu)) {
      sciages = marche.cloreLeMois(sciages, jourDeJeu);
      hausses = haussesDuMois(ventesDuMois);
      ventesDuMois = {};
    }
    if (jourDeLaSemaine(jourDeJeu, p) >= JOURS_OUVRES) return { ...etat, consomme, sciages, duJoueur, carnets, deLAnnee, ventesDuMois, hausses };
    const { plans } = contexte.lire<EtatDesPlans>('plans');
    const ouvertes = scieriesOuvertes(contexte.lire, monde());
    // Partagé à parts égales entre les lignes qui y ont accès ; ce que l'une ne fournit pas passe
    // aux suivantes.
    let surMesureM3 = surMesureDuJour();
    let aServir = ouvertes.filter(aAccesAuSurMesure).length;
    for (const scierie of ouvertes) {
      const sienneM3 = aAccesAuSurMesure(scierie) ? surMesureM3 / aServir : 0;
      if (aAccesAuSurMesure(scierie)) aServir -= 1;
      const auJoueur = exploitantDe(contexte.lire, monde(), scierie) === monde().joueur;
      if (auJoueur && jourDeLaSemaine(jourDeJeu, p) === 0) carnets[scierie.rang] = semaineDuCarnet(scierie, carnetDe({ carnets }, scierie.rang), sciages, contexte);
      const plan = plans.find((pl) => pl.scierie === scierie.id && pl.premierJour <= jourDeJeu && jourDeJeu <= pl.dernierJour);
      // Sans plan, la ligne du joueur s'arrête ; son stock et ses séchoirs, non.
      if (plan === undefined && !auJoueur) continue;
      const semaine = auJoueur && plan !== undefined ? semaineDuJoueur(scierie, plan.premierJour, semainesPlanifiees[scierie.rang] ?? [], contexte) : null;
      const tourne = plan !== undefined && !estALArret(contexte.lire, scierie, jourDeJeu);
      if (auJoueur && tourne && pannes.partPerdueLe(scierie, contexte) > 0) annoncer(contexte, { unite: null, scierie: scierie.rang, nom: 'panne_de_ligne' });
      const { prevu, prises } = tourne ? grumesDuJour(scierie, plan, semaine, contexte) : { prevu: 0, prises: [] };
      if (semaine !== null) semainesPlanifiees[scierie.rang] = [...(semainesPlanifiees[scierie.rang] ?? []).filter((s) => s.lundi !== semaine.lundi), noterLesPrises(semaine, prises, monde())].slice(-SEMAINES_GARDEES);
      const { scie, venuDehors, annee, auPrix, auDepart, produitCeMois, certifieCeMois, exportes, bilan, carnet } = scier(scierie, prises, sciages, sienneM3, auJoueur ? carnetDe({ carnets }, scierie.rang) : null, contexte);
      if (carnet !== null) carnets[scierie.rang] = livrerLesCommandes(carnet, scierie, contexte);
      consomme += scie;
      dontVenuDehors += venuDehors;
      surMesureM3 -= volumeSurMesureVendu(annee.sciagesM3, sienneM3);
      if (jourDeJeu < JOURS_PAR_AN) margeDeLaPremiereAnnee[scierie.rang] = (margeDeLaPremiereAnnee[scierie.rang] ?? 0) + annee.marge;
      const avant = deLAnnee[scierie.rang] ?? RIEN_SCIE;
      deLAnnee[scierie.rang] = { marge: avant.marge + annee.marge, chiffreDAffaires: avant.chiffreDAffaires + annee.chiffreDAffaires, sciagesM3: avant.sciagesM3 + annee.sciagesM3 };
      const mois = ventesDuMois[scierie.rang] ?? { auPrix: 0, auDepart: 0 };
      ventesDuMois[scierie.rang] = { auPrix: mois.auPrix + auPrix, auDepart: mois.auDepart + auDepart };
      sciages = { ...sciages, produitCeMois, certifieCeMois, exportes };
      if (auJoueur && (plan !== undefined || bilan.ventesCentimes > 0)) duJoueur = { ...duJoueur, [scierie.rang]: noter(duJoueur[scierie.rang] ?? AUCUN_JOUR, bilan, scierie.ligne, versM3(prevu), jourDeJeu) };
    }
    return { ...etat, consomme, dontVenuDehors, sciages, duJoueur, carnets, deLAnnee, margeDeLaPremiereAnnee, ventesDuMois, hausses, semainesPlanifiees };
  }
}
