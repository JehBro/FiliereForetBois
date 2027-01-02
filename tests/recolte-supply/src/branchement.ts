/**
 * Branchement des tests de la récolte et de la supply sur le code du jeu : le SEUL
 * fichier à modifier. Remplacer chaque module « non construit » par l'import réel.
 * Tant qu'il ne l'est pas, ses tests échouent avec « pas encore construit ».
 */
import type {
  ModulePilotage,
  ModuleQualiteIGN,
  ModuleTransformation,
  ModuleBillonnage,
  ModuleConsignes,
  ModuleConversions,
  ModuleEstimation,
  ModuleExploitation,
  ModuleGrandeurs,
  ModuleHiver,
  ModuleOperations,
  ModuleScierie,
  ModuleStocks,
  ModuleTransport,
  ModuleRecolte,
  ModuleCarnet,
} from './contrat';
import * as grandeurs from '../../../noyau/src/foret/grandeurs';
import * as conversions from '../../../noyau/src/recolte/conversions';
import * as billonnage from '../../../noyau/src/recolte/billonnage';
import * as operations from '../../../noyau/src/recolte/operations';
import * as exploitation from '../../../noyau/src/recolte/exploitation';
import { datesAffichees } from '../../../noyau/src/partie-assemblee/arrets-de-chantier';
import * as hiver from '../../../noyau/src/recolte/hiver';
import * as estimation from '../../../noyau/src/recolte/estimation';
import * as reception from '../../../noyau/src/scierie/reception';
import * as carnet from '../../../noyau/src/scierie/carnet';
import * as stocks from '../../../noyau/src/supply/stocks';
import * as depot from '../../../noyau/src/supply/depot';
import * as transport from '../../../noyau/src/supply/transport';
import { delaiAvantPerte } from '../../../noyau/src/supply/delai-avant-perte';
import { parametresDeDegradation } from '../../../noyau/src/supply/degradation';
import * as consignes from '../../../noyau/src/supply/consignes';
import * as transformation from '../../../noyau/src/scierie/transformation';
import { partDesLotsPresentesQuiSeVend } from '../../../noyau/src/marche/part-vendue-en-seance';
import { avecLOrdreDePlan, type PlansDuJoueur } from '../../../noyau/src/partie-assemblee/plans-du-joueur';
import { AUTOMATIQUE, fixerLaSemaine, lignesDeLaSemaine, semainePeutEtreFixee, type Programme } from '../../../noyau/src/partie-assemblee/programme';
import { dansLOrdreDeLaFile } from '../../../noyau/src/recolte/exploitation';
import { partQuiPartEnUnMois, partRetireeEnUnMois } from '../../../noyau/src/supply/attente';
import * as pilotage from '../../../noyau/src/supply/pilotage';
import { creerRecolte } from '../../../noyau/src/recolte/valeurs';
import { creerEquipes } from '../../../noyau/src/recolte/equipes';
import { lireTable } from '../../../noyau/src/parametres';
import { classeDuJeu, qualiteJugee, repartitionRetenue } from '../../../outils/preparation-scenario/qualite-ign.mjs';
import { PARAMETRES_DU_JEU } from '../../commun/parametres-du-jeu';
import { lotsBordDeRouteDeLExploitant } from '../../../noyau/src/recolte/bord-de-route';

export const Grandeurs: ModuleGrandeurs = grandeurs;
export const Conversions: ModuleConversions = conversions;
export const QualiteIGN: ModuleQualiteIGN = { classeDuJeu, qualiteJugee, repartitionRetenue };
export const Billonnage: ModuleBillonnage = billonnage;
export const Scierie: ModuleScierie = reception;
export const Operations: ModuleOperations = operations;
export const Exploitation: ModuleExploitation = exploitation;
export const Hiver: ModuleHiver = hiver;
export const Estimation: ModuleEstimation = { ...estimation, ...estimation.creerEstimation(PARAMETRES_DU_JEU) };

/** Valeur que le contrat de test ne passe pas : plancher_coloration, décidé à Q3 par D-0206 J2. */
const COMPLEMENTS_DE_DEGRADATION = { plancherColoration: 'Q3' as const };

export const Stocks: ModuleStocks = {
  deplacer: stocks.deplacer,
  facteurChaleurDuMois: (groupe, sorte, mois, parametres) =>
    stocks.facteurChaleurDuMois(groupe, sorte, mois, { ...parametres, ...COMPLEMENTS_DE_DEGRADATION }),
  installerArrosage: stocks.installerArrosage,
  arreterArrosage: stocks.arreterArrosage,
  ...depot,
  degraderUnJour: (etat, jour, mois, parametres, tirage) =>
    stocks.degraderUnJour(etat, jour, mois, { ...parametres, ...COMPLEMENTS_DE_DEGRADATION }, tirage),
  journeeDesStocks: (etat, arrivees, jour, mois, parametres, tirage) =>
    stocks.journeeDesStocks(etat, arrivees, jour, mois, { ...parametres, ...COMPLEMENTS_DE_DEGRADATION }, tirage),
};
const JOURNEE_DE_CAMION = transport.journeeDeCamionDepuis(PARAMETRES_DU_JEU);
export const Transport: ModuleTransport = { ...transport, voyagesParJour: (distanceAllerKm) => transport.voyagesParJour(distanceAllerKm, JOURNEE_DE_CAMION) };
const EPICEA = parametresDeDegradation(PARAMETRES_DU_JEU, { epicea: 'epicea_sapin' });
// Le contrat parle de saisons, le jeu compte à partir du mois : chaque saison part de son premier mois.
const PREMIER_MOIS = { hiver: 12, printemps: 3, ete: 6, automne: 9 };
export const Consignes: ModuleConsignes = {
  reglerUneConsigneDeScierie: consignes.reglerUneConsigneDeScierie,
  destinationsDeC4: consignes.destinationsDeC4,
  scierieDuBoisSansDestination: consignes.scierieDuBoisSansDestination,
  consignesParDefaut: () => consignes.consignesParDefaut(PARAMETRES_DU_JEU),
  delaiC1ParDefaut: (essence, saison) => ({ automatique: true, jours: delaiAvantPerte(essence, PREMIER_MOIS[saison], EPICEA) }),
};
// delai_mise_en_service_icpe_mois vient du fichier : le contrat ne le passe pas.
const DELAIS_ICPE = lireTable(PARAMETRES_DU_JEU, 'delai_mise_en_service_icpe_mois');
export const Transformation: ModuleTransformation = {
  ...transformation,
  partQuiPartEnUnMois,
  partDesLotsPresentesQuiSeVend,
  partDuBoisRetireDeLaVente: (mois) => partRetireeEnUnMois(mois.map((m) => ({ enAttenteAuDebutM3: m.presenteM3, partiDansLeMoisM3: 0, retireDansLeMoisM3: m.retireM3 }))),
  delaiICPEMois: (regime, tirage, chanceCoderst) =>
    transformation.delaiICPEMois(regime, tirage, chanceCoderst, {
      declaration: DELAIS_ICPE.declaration,
      enregistrement: DELAIS_ICPE.enregistrement,
      enregistrementCoderst: DELAIS_ICPE.enregistrement_coderst,
    }),
};
// Prix d'essai : le vrai n'est pas publié (D-0355 P5).
const AVEC_UN_PRIX_DESSAI = { ...PARAMETRES_DU_JEU, valeurs: { ...PARAMETRES_DU_JEU.valeurs, prix_bois_industrie_t: 40 } };
export const Recolte: ModuleRecolte = { ...creerRecolte(AVEC_UN_PRIX_DESSAI), ...creerEquipes(PARAMETRES_DU_JEU), lotsBordDeRouteDeLExploitant };
// Une équipe absente de la liste travaille ailleurs : le jeu la connaît, elle n'est pas libre.
function equipeQuiPrend(affectee: string, semaineTerminee: boolean, libres: string[]): string | null {
  const noms = [...new Set([...libres, affectee])];
  const equipes = noms.map((_, rang) => ({ id: rang + 1, chaine: 'mecanisee' as const }));
  const ailleurs = { id: -1, chaine: 'mecanisee' as const, region: '', volumeRestant: 1, entreEnFile: 0 };
  const chantiers = [{ ...ailleurs, id: 1 }, ...(libres.includes(affectee) ? [] : [{ ...ailleurs, equipe: noms.indexOf(affectee) + 1 }])] as unknown as Parameters<typeof exploitation.affecterMesEquipes>[0];
  const reserves = semaineTerminee ? new Map<number, number>() : new Map([[1, noms.indexOf(affectee) + 1]]);
  const { equipe } = exploitation.affecterMesEquipes(chantiers, equipes, () => true, reserves).find((c) => c.id === 1)!;
  if (equipe !== undefined) return noms[equipe - 1];
  // Sans équipe ce jour-là, il attend celle qui lui est réservée, ou n'importe laquelle.
  return semaineTerminee ? null : affectee;
}

export const Pilotage: ModulePilotage = {
  ...pilotage,
  semainePeutEtreFixee,
  // La semaine d'avant a demandé ce qu'elle n'a pas trouvé : elle ne change rien à celle-ci.
  achatsVoulusDeLaSemaine(semaineFixeeM3, volumeSelonC2M3, nonTrouvesM3) {
    const avant = fixerLaSemaine(AUTOMATIQUE as Programme<number>, 0, [nonTrouvesM3]);
    const programme = semaineFixeeM3 === null ? avant : fixerLaSemaine(avant, 7, [semaineFixeeM3]);
    return lignesDeLaSemaine(programme, 7)?.reduce((s, m3) => s + m3, 0) ?? volumeSelonC2M3;
  },
  // Comme dans la journée : ceux qui ne sont pas cochés sont mis de côté, puis remis dans la file.
  ordreDeLaFileDesChantiers(file) {
    const chantiers = file.map((c, rang) => ({ ...c, id: rang, nom: c.id, entreEnFile: rang }));
    return dansLOrdreDeLaFile([...chantiers.filter((c) => c.coche), ...chantiers.filter((c) => !c.coche)]).map((c) => c.nom);
  },
  equipeDuChantier: ({ equipeAffectee, semaineTerminee, equipesLibres }) => equipeQuiPrend(equipeAffectee, semaineTerminee, equipesLibres),
  machinesDuChantier: (equipe, machinesParEquipe) => machinesParEquipe[equipeQuiPrend(equipe, false, Object.keys(machinesParEquipe))!],
  tableauDesQuatreSemainesVisible: datesAffichees,
  camionsApresRetourEnAutomatique: (reservations) => avecLOrdreDePlan<PlansDuJoueur & { reservations: typeof reservations }>({ reservations }, { type: 'choisir_le_niveau_des_camions', niveau: 'automatique' }).reservations,
};
export const Carnet: ModuleCarnet = carnet;
