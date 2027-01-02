/**
 * Branchement des tests du marché, de l'argent et des règles publiques sur le code du jeu :
 * le SEUL fichier à modifier. Tant qu'un module n'est pas construit, ses tests échouent
 * avec « pas encore construit ».
 */
import type {
  ModuleActifs,
  ModuleAssurance,
  ModuleCartes,
  ModuleCertification,
  ModuleEconomie,
  ModuleEtat,
  ModuleForets,
  ModuleGestion,
  ModuleMarche,
  ModuleReglementation,
  ModuleTaxes,
  ModuleTeledetection,
} from './contrat';
import * as seances from '../../../noyau/src/marche/seances';
import * as indice from '../../../noyau/src/marche/indice';
import * as greAGre from '../../../noyau/src/marche/gre-a-gre';
import * as exterieur from '../../../noyau/src/marche/exterieur';
import { creerCalendrierDesVentes } from '../../../noyau/src/marche/calendrier-des-ventes';
import { lotsDUneCoupe } from '../../../noyau/src/marche/lots-d-une-coupe';
import { prixDemandeApresInvendus, prixMinimumParDefaut, seanceSansAcheteur } from '../../../noyau/src/marche/invendus';
import * as contrats from '../../../noyau/src/marche/contrats';
import * as reservation from '../../../noyau/src/marche/reservation';
import { creerCoupeNonExploitee } from '../../../noyau/src/marche/coupe-non-exploitee';
import * as sechage from '../../../noyau/src/marche/sechage';
import { creerPrixDesProduits, demandeDeSciagesApresPrix, familleDeSciage, offreDeCoupesApresPrix, prixAvecImportations, prixSurMesure, sciagesImportes, volumeSurMesureDuBassin, volumeSurMesureVendu } from '../../../noyau/src/marche/prix-des-produits';
import * as tresorerie from '../../../noyau/src/economie/tresorerie';
import * as valeur from '../../../noyau/src/economie/valeur';
import * as patrimoine from '../../../noyau/src/economie/patrimoine';
import * as encheres from '../../../noyau/src/economie/encheres';
import * as licenciement from '../../../noyau/src/economie/licenciement';
import * as preteurs from '../../../noyau/src/economie/preteurs';
import { montantPourLeClassement, partsDuScore } from '../../../noyau/src/economie/parts-du-score';
import * as dette from '../../../noyau/src/economie/dette';
import * as taxes from '../../../noyau/src/etat/taxes';
import * as reglementation from '../../../noyau/src/etat/reglementation';
import * as forets from '../../../noyau/src/marche/forets';
import { creerDiametreMinDeSciage, usageDuBoisPourLaValeur } from '../../../noyau/src/scierie/bois-sciable';
import * as assurance from '../../../noyau/src/economie/assurance';
import * as gestion from '../../../noyau/src/economie/gestion';
import * as depot from '../../../noyau/src/economie/depot';
import * as actifs from '../../../noyau/src/economie/actifs';
import { creerCatalogue } from '../../../noyau/src/economie/catalogue';
import * as aides from '../../../noyau/src/etat/aides-et-cotisations';
import * as debroussaillement from '../../../noyau/src/etat/debroussaillement';
import * as protection from '../../../noyau/src/etat/forets-de-protection';
import * as vol from '../../../noyau/src/etat/vol';
import * as teledetection from '../../../noyau/src/geographie/teledetection';
import { jourDeLaCarte } from '../../../serveur/src/partie/jour-de-la-carte';
import * as cartes from '../../../noyau/src/cartes/cartes';
import * as certification from '../../../noyau/src/marche/certification';
import * as valeursDeLEtat from '../../../noyau/src/etat/valeurs';
import { coutDuScenarioHistorique, jourDeJeuDe, sc1 } from '../../../noyau/src/scenarios/scenarios';
import { ouvertureDesAides } from '../../../noyau/src/partie-assemblee/depart-apres-klaus';
import { creerReglesDuDepot } from '../../../noyau/src/partie-assemblee/depot-du-joueur';
import { prixDeLaSerie } from '../../../noyau/src/partie-assemblee/prix-du-dehors';
import * as carnet from '../../../noyau/src/partie-assemblee/carnet-de-commandes';
import { estUneCoupeDEntretien } from '../../../noyau/src/partie-assemblee/coupes-du-joueur';
import * as jardinage from '../../../noyau/src/foret/jardinage';
import { voieDeVenteDUnLot } from '../../../noyau/src/marche/voie-de-vente';
import * as coupes from '../../../noyau/src/partie-assemblee/coupes';
import * as calendrier from '../../../noyau/src/partie-assemblee/calendrier-de-coupes';
import type { EtatDesForets } from '../../../noyau/src/partie-assemblee/proprietes';
import { anneeDe, moisPlusTard } from '../../../noyau/src/temps/calendrier';
import { depuisEuros } from '../../../noyau/src/argent/argent';
import { cleDuJeu, lireNombre, lireTable } from '../../../noyau/src/parametres';
import { PARAMETRES_DU_JEU } from '../../commun/parametres-du-jeu';

const MS_PAR_JOUR = 86_400_000;
const enIso = (date: Date) => date.toISOString().slice(0, 10);
const joursDuMois = (annee: number, mois: number) => Array.from({ length: 28 }, (_, i) => new Date(Date.UTC(annee, mois - 1, i + 1)));
const ventes = creerCalendrierDesVentes(PARAMETRES_DU_JEU);

// « Après Klaus » compte en jours de jeu ; le contrat donne des dates.
const klaus = sc1(lireNombre(PARAMETRES_DU_JEU, 'surface_joueur_sc1'));
function jourDeKlaus(date: string): number {
  const [annee, mois, jour] = date.split('-').map(Number);
  return jourDeJeuDe({ annee, mois, jour }, klaus);
}

export const Marche: ModuleMarche = {
  depouiller: seances.depouiller,
  lotsDUneCoupe,
  prixDemandeApresInvendus,
  prixMinimumParDefaut,
  seanceSansAcheteur,
  ouvrirGreAGre: greAGre.ouvrirGreAGre,
  repondre: greAGre.repondre,
  indice: indice.indice,
  venteAberrante: indice.venteAberrante,
  signerContrat: contrats.signerContrat,
  prixDuContrat: contrats.prixDuContrat,
  contratLivreSurLAnnee: contrats.contratLivreSurLAnnee,
  boisFaconnePublic: contrats.boisFaconnePublic,
  dureeDeContratAdmise: contrats.dureeDeContratAdmise,
  deposerPropositions: reservation.deposerPropositions,
  partVendueEnSeance: ventes.partVendueEnSeance,
  canalDUnInvendu: ventes.canalDUnInvendu,
  estUneGrandeSeance: ventes.estUneGrandeSeance,
  lotPublicAdmis: ventes.lotPublicAdmis,
  // Le jeu compte en jours depuis le début de la partie ; le contrat attend des dates réelles.
  dateDeLaSeance: (annee, mois) => enIso(joursDuMois(annee, mois).find((d) => ventes.estLeJourDeLaSeance(d.getUTCDate(), (d.getUTCDay() + 6) % 7))!),
  lotRetire: ventes.lotRetire,
  moisDeRepresentation: (retrait) => {
    const date = new Date(Date.parse(retrait));
    return enIso(new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + ventes.moisAvantRepresentation, 1)));
  },
  dateDePublicationDuCatalogue: (seance) => enIso(new Date(Date.parse(seance) - ventes.joursDePublication * MS_PAR_JOUR)),
  familleDeSciage,
  demandeDeSciagesApresPrix,
  offreDeCoupesApresPrix,
  prixAvecImportations,
  sciagesImportes,
  prixSurMesure,
  volumeSurMesureVendu,
  volumeSurMesureDuBassin,
  ...sechage,
  sechageALAirActifAuDepart: () => carnet.CARNET_VIDE.reglages.secherALAir,
  // Un m³ à sécher, et la place d'un m³ ou rien.
  destinationDUnSciageASecher({ sechoirPlein, consigneAirActive, stockDeSciagesPlein }) {
    const tas = { essence: 'epicea', qualite: 'Q2' as const, certifie: false, volumeM3: 1 };
    const place = (plein: boolean) => (plein ? 0 : 1);
    const depart = { ...carnet.CARNET_VIDE, reglages: { ...carnet.CARNET_VIDE.reglages, secherALAir: consigneAirActive } };
    const auSechoir = carnet.mettreAuSechoir(depart, tas, 1, place(sechoirPlein));
    if (auSechoir.entreM3 > 0) return 'sechoir';
    return carnet.mettreALAir(auSechoir.carnet, tas, 1, place(stockDeSciagesPlein)).entreM3 > 0 ? 'air' : 'secheur_du_dehors';
  },
  voieDeVenteDUnLot,
  ...exterieur,
  coutDuScenarioHistorique,
  ...creerPrixDesProduits(PARAMETRES_DU_JEU),
  ...creerCoupeNonExploitee(PARAMETRES_DU_JEU),
  prixDuDehorsPinMaritimeSC1: (serie, jour, jourDeLaTempete) => {
    const parametres = { ...PARAMETRES_DU_JEU, valeurs: { ...PARAMETRES_DU_JEU.valeurs, serie_prix_pin_maritime_sc1: serie } };
    return depuisEuros(prixDeLaSerie({ nom: 'klaus', fichier: klaus, tempete: { le: jourDeKlaus(jourDeLaTempete) } }, jourDeKlaus(jour), parametres));
  },
  prixDuDehorsEpiceaSC2: (serie, jour) => depuisEuros(exterieur.prixDuDehorsParAnnee(serie, Number(jour.slice(0, 4)))),
  prixDuDehorsBordDeRoute: (prixSurPied, abattage, debardage) => exterieur.prixDAchatALExterieur(prixSurPied, abattage + debardage, 0),
};

export const Economie: ModuleEconomie = {
  valeurDUnActif: valeur.valeurDUnActif,
  valeurNette: valeur.valeurNette,
  peutEnchererSurUneScierie: encheres.peutEnchererSurUneScierie,
  joueurPeutInstallerUneGrandeLigne: encheres.joueurPeutInstallerUneGrandeLigne,
  prixDuTerrainDUneGrandeLigne: encheres.prixDuTerrainDUneGrandeLigne,
  paiementsDesTravauxDUneGrandeLigne: encheres.paiementsDesTravauxDUneGrandeLigne,
  joueurPeutAcheterUneAutreScierie: encheres.joueurPeutAcheterUneAutreScierie,
  joueurPeutAcheterDOccasion: encheres.joueurPeutAcheterDOccasion,
  indemniteDeLicenciement: licenciement.indemniteDeLicenciement,
  coutDUnLicenciement: licenciement.coutDUnLicenciement,
  reventeDUnCamionGage: dette.reventeDUnCamionGage,
  emprunter: dette.emprunter,
  emprunterPourAcheter: dette.emprunterPourAcheter,
  saisir: dette.saisir,
  relancePossible: dette.relancePossible,
  jourDePaiement: dette.jourDePaiement,
  echeancesReservees: tresorerie.echeancesReservees,
  tresorerieDisponible: tresorerie.tresorerieDisponible,
  ...patrimoine,
  ficheDuPreteur: preteurs.ficheDuPreteur,
  emprunterAupres: preteurs.emprunterAupres,
  dureeAcceptee: preteurs.dureeAcceptee,
  creditDeTresorerieScierie: preteurs.creditDeTresorerieScierie,
  encheresDUneScierieSaisie: encheres.encheresDUneScierieSaisie,
  encheresDUneForetSaisie: encheres.encheresDUneForetSaisie,
  partsDuScore,
  montantPourLeClassement,
  ...dette.creerFinances(PARAMETRES_DU_JEU),
};

export const Taxes: ModuleTaxes = {
  ...taxes,
  // La période se renouvelle d'elle-même : le noyau n'en lit que la part.
  partExonereeDeLaTaxeFonciere: (peuplement, exonerationAnnees, irreguliere) => taxes.partExonereeDeLaTaxeFonciere(peuplement, exonerationAnnees, irreguliere),
};

export const Reglementation: ModuleReglementation = {
  verifierCoupe: (coupe, seuils) => reglementation.verifierCoupe(coupe, seuils, valeursDeLEtat.amendeDepuis(PARAMETRES_DU_JEU)),
  surfaceDUnSeulTenant: ({ date, ...coupe }, precedentes, voisines, fenetreMois) =>
    reglementation.surfaceDUnSeulTenant(
      { ...coupe, le: jourDeKlaus(date) },
      precedentes.map(({ date: faiteLe, ...c }) => ({ ...c, le: jourDeKlaus(faiteLe) })),
      (foret) => voisines.flatMap(([a, b]) => (a === foret ? [b] : b === foret ? [a] : [])),
      fenetreMois,
    ),
  obligeDeReconstituer: reglementation.obligeDeReconstituer,
  controlerReconstitution: reglementation.controlerReconstitution,
  titulaireTireAuSort: forets.titulaireTireAuSort,
};

// D-0397 : le calendrier de coupes, sur une seule forêt, le premier jour de l'année 0.
const FORET = 0;
const MOIS_DU_CALENDRIER = calendrier.moisDuCalendrier(0);
const auCalendrier = (mois: number): calendrier.CoupeAuCalendrier => ({ mois, demande: { type: 'vendre_une_coupe', unite: FORET, coupe: 'finale', enSeance: true, prixMinimum: 1 } });

export const Forets: ModuleForets = {
  ...forets,
  intensitesDEclaircie: () => coupes.intensitesDEclaircie(PARAMETRES_DU_JEU),
  // Tous les types se choisissent, à l'une des trois intensités.
  eclaircieProgrammable: (type, intensite) => coupes.eclairciesAuChoix(PARAMETRES_DU_JEU).some(({ mode, taux }) => mode === type && taux === intensite),
  eclaircieDesSeriesEtDuGestionnaire() {
    const { mode, taux } = coupes.eclaircieParDefaut(PARAMETRES_DU_JEU);
    return { type: mode as 'par_le_bas', intensite: taux };
  },
  partQuiGagneUneClasse: (type, table) => coupes.gainDeQualite(type, { ...PARAMETRES_DU_JEU, valeurs: { ...PARAMETRES_DU_JEU.valeurs, effet_qualite_eclaircie: table } }),
  usageDuBoisPourLaValeur,
  diametreMinDeSciage: creerDiametreMinDeSciage(PARAMETRES_DU_JEU),
  // Une coupe de plus sur la même forêt remplace l'ancienne : elle ne s'ajoute pas.
  peutProgrammerUneCoupe(dejaProgrammees, moisDAvance) {
    const avant = { calendrier: Array.from({ length: dejaProgrammees }, () => auCalendrier(MOIS_DU_CALENDRIER[0])) } as unknown as EtatDesForets;
    const mois = moisPlusTard(0, moisDAvance);
    return calendrier.refusDuMois(mois, 0) === null && calendrier.calendrierDuJoueur(calendrier.avecLaCoupe(avant, auCalendrier(mois))).length > dejaProgrammees;
  },
  moisProposePourLaCoupe(ventesM3) {
    const volumes = new Map(MOIS_DU_CALENDRIER.map((mois, rang) => [mois, ventesM3[rang]]));
    return MOIS_DU_CALENDRIER.indexOf(calendrier.moisPropose({ annee: anneeDe(0) }, volumes, 0, PARAMETRES_DU_JEU)!);
  },
  coupesInscritesParLAutomatique({ actif, jour, annee, coupes }) {
    // Le module des forêts n'appelle l'automatique que ces jours-là (marche-des-forets.ts).
    const lit = jour !== 'autre';
    const avecLeSort = (voulu: 'inscrite' | 'attend_un_prix') => coupes
      .filter((c) => lit && calendrier.sortDeLaCoupe(actif, { auPlan: c.duPlanAgree, anneePrevue: c.anneePrevue, retireeParLeJoueur: c.retireeParLeJoueur, foretExpertisee: c.foretAvecExpertise, foretConfiee: c.foretConfieeAUnGestionnaire }, annee) === voulu)
      .map((c) => c.id);
    return { inscrites: avecLeSort('inscrite'), enAttenteDUnPrix: avecLeSort('attend_un_prix') };
  },
  eclairciePrevueMaintenue: (foretMure) => estUneCoupeDEntretien({ repartDeZero: foretMure }),
  // Le noyau compte en jour du prochain passage : ici, celui d'une rotation nulle.
  anneesDepuisLaDerniereIntervention: (jour, derniere, premierJour, joursParAn) => (jour - jardinage.prochainPassageLe(derniere ?? premierJour, 0)) / joursParAn,
  reglageIrregulierParDefaut() {
    const { rotationAnnees, prelevementMax } = jardinage.jardinageParDefaut(PARAMETRES_DU_JEU);
    return { rotationAns: rotationAnnees, partEnlevee: prelevementMax };
  },
  reglageIrregulierAdmis: (rotationAnnees, prelevementMax) => jardinage.reglageDuJardinagePermis({ rotationAnnees, prelevementMax, ordre: 'gros_d_abord' }, PARAMETRES_DU_JEU),
  // Aucun refus du noyau ne lit la rotation : vérifié dans la partie, par outils/preparation-scenario (conduite-des-forets).
  coupeIrregulierePermise: () => true,
  voieDeLaCoupeProgrammee: ({ rattacheeAUneScierieDuJoueur }) => calendrier.voieProposee(rattacheeAUneScierieDuJoueur),
  automatiqueDesCoupesAuDepart: () => calendrier.automatiqueEstActif({}),
  coupesMisesEnVenteParLAutomatique: (actif, coupes, annee) => coupes.filter((c) => calendrier.inscriteParLAutomatique(actif, { auPlan: c.duPlanAgree, anneePrevue: c.anneePrevue }, annee)).map((c) => c.id),
};
export const Assurance: ModuleAssurance = { ...assurance, ...assurance.creerPrimes(PARAMETRES_DU_JEU) };
export const Gestion: ModuleGestion = { ...gestion, ...gestion.creerExpertise(PARAMETRES_DU_JEU) };

const CENTIMES_PAR_EURO = 100;
const PRIX_DES_CARTES = Object.fromEntries(
  Object.entries(lireTable(PARAMETRES_DU_JEU, 'prix_carte')).map(([rarete, euros]) => [cleDuJeu(rarete), euros * CENTIMES_PAR_EURO]),
) as cartes.PrixDesCartes;
const AMENDE_DEBROUSSAILLEMENT_PAR_M2 = lireNombre(PARAMETRES_DU_JEU, 'amende_old_m2') * CENTIMES_PAR_EURO;
const PROTECTION: protection.ParametresProtection = { prelevementMaxJardinage: lireNombre(PARAMETRES_DU_JEU, 'prelevement_max_jardinage') };

export const Actifs: ModuleActifs = {
  departDuJoueur: actifs.departDuJoueur,
  entretienDeLaPeriode: actifs.entretienDeLaPeriode,
  entretienMensuelDeLaDesserte: actifs.entretienMensuelDeLaDesserte,
  ...actifs.creerAmortissement(actifs.dureesDepuis(PARAMETRES_DU_JEU)),
  ...actifs.creerEntretien(PARAMETRES_DU_JEU),
  ...creerCatalogue(PARAMETRES_DU_JEU),
  valeurComptable: actifs.valeurComptable,
  ...depot,
  prixDemandePourUneScierie: actifs.prixDemandePourUneScierie,
  entretienAvecLAge: actifs.entretienAvecLAge,
  ageDeDepartDUneLigne: actifs.ageDeDepartDUneLigne,
  ageDeDepartDuSite: actifs.ageDeDepartDuSite,
  partDeCadenceAvecLAge: actifs.partDeCadenceAvecLAge,
  prixDOccasion: actifs.prixDOccasion,
  plusValue: actifs.plusValue,
};

export const Etat: ModuleEtat = {
  ...aides,
  aidesChablisEnVigueur: (jourDeLaTempete, jour, dureeAns) =>
    aides.aidesChablisEnVigueur({ tempeteLe: jourDeKlaus(jourDeLaTempete), ouvertesLe: jourDeJeuDe(ouvertureDesAides(klaus), klaus) }, jourDeKlaus(jour), dureeAns),
  valeurDuDepot: ({ coutAmenagement, coutTerrain }, aide) => {
    const depot = { id: 1, sorte: 'arrose' as const, lieu: { site: 0 }, terrainM2: 1, foncier: coutTerrain, amenagements: [{ surfaceM2: 1, achete: { jour: 0, prix: coutAmenagement }, aide, ouvreLe: 0 }] };
    return depot.foncier + creerReglesDuDepot(PARAMETRES_DU_JEU).equipementComptable(depot, 0);
  },
  achetable: protection.achetable,
  probabiliteDeVol: vol.probabiliteDeVol,
  reussiteDeLaRegeneration: valeursDeLEtat.reussiteDeLaRegeneration,
  ...valeursDeLEtat.creerRegleDeLEtat(PARAMETRES_DU_JEU),
  largeurADebroussailler: debroussaillement.largeurADebroussailler,
  largeurLeLongDesAcces: debroussaillement.largeurLeLongDesAcces,
  sanctionDebroussaillement: (surface, coutCatalogue) =>
    debroussaillement.sanctionDebroussaillement(surface, coutCatalogue, AMENDE_DEBROUSSAILLEMENT_PAR_M2),
  reglesDeProtectionDepassees: (coupe) => protection.reglesDeProtectionDepassees(coupe, PROTECTION),
  infractionEnMission: protection.infractionEnMission,
  volumeDUnVolSurPied: vol.volumeDUnVolSurPied,
  depassementDeContrat: vol.depassementDeContrat,
  depassementVu: vol.depassementVu,
  volAssurable: vol.volAssurable,
};

export const Teledetection: ModuleTeledetection = teledetection;
export const Cartes: ModuleCartes = { ...cartes, jourDeLaCarte, ...cartes.creerCartes(PRIX_DES_CARTES) };
export const Certification: ModuleCertification = certification;
