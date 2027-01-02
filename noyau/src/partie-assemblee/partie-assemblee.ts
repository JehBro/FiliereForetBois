// La partie complète : tous les modules du noyau branchés ensemble (ARCHITECTURE §5.2,
// §5.3, D-0215), et les bilans qui prouvent que rien ne se perd.
//
// Le monde ne se construit qu'au premier besoin : la liste des modules se lit sans bassin.

import type { Centimes } from '../argent/argent';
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
import { creerCartesDuJoueur, creerReglesDesCartes, type CommandeDeCarte } from './cartes-du-joueur';
import type { Notion } from '../encyclopedie/encyclopedie';
import { creerContratsDAppro, creerVerificationDesContrats, type CommandeDeContrat } from './contrats-d-appro';
import { consignesDeLaScierie, consignesDuJoueur, creerConsignes, type EtatDesConsignes } from './consignes-du-joueur';
import { creerEmprunts, creerVerificationDesPrets, type CommandeDePret } from './emprunts';
import { disponibleDuJoueur, type LireModule } from './commandes-de-foret';
import { creerScierieDuJoueur, creerVerificationDesScieries, type CommandeDeScierie, type RemplacementDeLigne } from './scierie-du-joueur';
import { creerExploitation, creerReglesDeChantier, type CommandeDeChantier, type EtatDeLExploitation } from './chantiers';
import { creerEquipesDuJoueur, creerVerificationDesEquipes, type CommandeDEquipe } from './equipes-du-joueur';
import { creerFlotteDuJoueur, creerVerificationDesCamions, type CommandeDeCamion } from './flotte-du-joueur';
import { creerDepotsDuJoueur, creerVerificationDuDepot, type CommandeDeDepot } from './depots-de-la-partie';
import { creerReglesDeVoyage, creerVoyagesReserves, type CommandeDeVoyage } from './voyages-reserves';
import { creerVueDeLaFlotte } from './vue-de-la-flotte';
import { creerCoupesAcheteesParLeJoueur, creerVerificationDesCoupes, type CommandeDeCoupe } from './coupes-achetees-par-le-joueur';
import { parcellesAvecDuBoisAuSol, creerVueDesBoisExposes } from './vue-de-l-absence';
import { creerVueDuDepot } from './vue-du-depot';
import { creerVueDuMarche } from './vue-du-marche';
import { creerVueDesPrevisions } from './vue-des-previsions';
import { creerVentesAuBordDeLaRoute, type CommandeDeVente } from './ventes-au-bord-de-la-route';
import { creerPatrimoineDuJoueur } from './patrimoine-du-joueur';
import type { EtatDesForets } from './proprietes';
import { creerImpots } from './impots-de-la-partie';
import { creerForets } from './marche-des-forets';
import { creerMarche, type EtatDuMarche } from './marche-du-bois';
import { creerMonde, JOUEUR, type BassinDeLaPartie } from './monde';
import { parametresDuScenario } from './argent-du-scenario';
import { creerMondeDuJour, situerLeModule, situerLesVues } from './monde-du-jour';
import { mondeDuScenario } from './depart-du-scenario';
import { creerSuiviDuScenario, MODULE_DU_SCENARIO, vueDuScenario, type EtatDuSuivi, type VueDuScenario } from './suivi-du-scenario';
import type { FichierDePartie } from '../scenarios/scenarios';
import { creerNegociants } from './negociants';
import type { EtatDeLEconomie } from './ordres';
import { creerParcDesScieries } from './parc-des-scieries';
import { creerChaineDeControle, creerReglesDuCertificat, type CommandeDeCertificat } from './chaine-de-controle';
import { avecLOrdre, creerPlans, creerScieries, creerVerificationDesPlans, type EtatDesPlans, type EtatDesScieries } from './sciage';
import type { OrdreDeProduction } from './plan-de-production';
import type { OrdreDePlan } from './plans-du-joueur';
import { creerVueDesEquipes } from './vue-des-equipes';
import { creerVueDesFinances } from './vue-des-finances';
import { creerVueDesScieries } from './vue-des-scieries';
import { creerAchatDeSciages } from './achat-de-sciages';
import { refusDeReponse, type OrdreDuCarnet } from './carnet-de-commandes';
import { refusDeTransfert, type CommandeDeTransfert } from './transferts-entre-parcs';
import { creerVueDesParcelles } from './vue-des-parcelles';
import { positionDansLAnnee } from '../temps/calendrier';
import { delaiAvantPerte } from '../supply/delai-avant-perte';
import { creerStocks, degradationDuMonde, type EtatDesStocks } from './stocks-et-transport';

export type { ForetAGerer, ForetAVendre, SituationDuJoueur, VueDeParcelle } from './vue-des-parcelles';

export type { BassinDeLaPartie } from './monde';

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

export function assemblerLaPartie(bassin: () => BassinDeLaPartie, duJeu: Parametres, notions: () => Notion[] = () => [], scenario: FichierDePartie | null = null) {
  const parametres = scenario === null ? duJeu : parametresDuScenario(scenario, duJeu);
  const { monde, situer } = creerMondeDuJour(() => (scenario === null ? creerMonde(bassin(), parametres) : mondeDuScenario(scenario, bassin(), parametres)));

  const finances = creerVueDesFinances(monde, parametres);
  const prets = creerVerificationDesPrets(monde, parametres);
  const refusDeScierie = creerVerificationDesScieries(monde, parametres, (lire) => disponibleDuJoueur(lire, monde()));
  const refusDEquipe = creerVerificationDesEquipes(monde, parametres, (lire) => disponibleDuJoueur(lire, monde()));
  const refusDeCamion = creerVerificationDesCamions(monde, parametres, (lire) => disponibleDuJoueur(lire, monde()));
  const { refus: refusDeDepot } = creerVerificationDuDepot(monde, parametres, (lire) => disponibleDuJoueur(lire, monde()));
  const coupes = creerVerificationDesCoupes(monde, parametres);
  const refusDePlan = creerVerificationDesPlans(monde, parametres);
  const cartes = creerReglesDesCartes(notions, parametres, (lire) => disponibleDuJoueur(lire, monde()));
  const refusDeContrat = creerVerificationDesContrats(monde, parametres);
  const reglementation = creerReglementation(monde, parametres);
  const negociants = creerNegociants(monde, parametres);
  const bots = creerBots(monde, parametres, negociants);
  const modules = ([
    creerConsignes(parametres),
    creerCroissance(() => foretDeDepart(bassin().paquet, bassin().region, parametres)),
    creerPlans(monde, parametres),
    creerAleasDeLaPartie(monde, parametres),
    creerParcDesScieries(monde, parametres, refusDeScierie),
    creerChaineDeControle(monde, parametres, (lire) => disponibleDuJoueur(lire, monde())),
    creerScierieDuJoueur(monde, parametres, refusDeScierie),
    creerEquipesDuJoueur(monde, parametres, refusDEquipe),
    creerFlotteDuJoueur(monde, parametres, refusDeCamion),
    creerDepotsDuJoueur(monde, parametres, refusDeDepot),
    creerVoyagesReserves(monde, parametres),
    creerForets(monde, parametres),
    creerCoupesAcheteesParLeJoueur(monde, parametres, coupes),
    creerContratsDAppro(monde, parametres),
    creerCartesDuJoueur(monde, parametres, cartes),
    negociants.module,
    bots.module,
    reglementation,
    creerMarche(monde, parametres),
    creerContrats(),
    creerExploitation(monde, parametres),
    creerStocks(monde, parametres),
    creerScieries(monde, parametres),
    creerEconomie(monde, parametres),
    creerEmprunts(monde, parametres),
    creerImpots(monde, negociants.valeurAuDepart, parametres),
    creerJournalDuMois(monde, finances.valeurNette),
    ...(scenario === null ? [] : [creerSuiviDuScenario(scenario.id, monde, finances.valeurNette, parametres)]),
  ] satisfies ModuleDuNoyau[]).map((module) => situerLeModule(module, situer));

  const lecteur = (etat: EtatPartie): LireModule => <T>(module: string) => etat.modules[module] as T;
  const parcelles = creerVueDesParcelles(monde, parametres, reglementation);

  let previsions: ReturnType<typeof creerVueDesPrevisions> | undefined;

  return situerLesVues({
    monde,
    // Ceux de la partie : un scénario daté a ses prix et son année.
    parametres,
    vueDuScenario: (etat: EtatPartie): VueDuScenario | null => (scenario === null ? null : vueDuScenario(monde(), etat.modules[MODULE_DU_SCENARIO] as EtatDuSuivi)),
    modules: () => modules,
    boisDuBassin: (): BoisDuBassin => ({ essences: Object.keys(monde().essences), classesDeDiametre: monde().classesDeDiametre }),
    consignes: (etat: EtatPartie): Consigne[] => consignesDuJoueur(etat.modules.consignes as EtatDesConsignes, JOUEUR, parametres),
    consignesDeLaScierie: (etat: EtatPartie, rang: number): Consigne[] => consignesDeLaScierie(etat.modules.consignes as EtatDesConsignes, JOUEUR, { rang }, parametres),
    // D-0299 P5 : ce que vaut aujourd'hui le délai « automatique » de C1, essence par essence.
    delaisDeVente: (etat: EtatPartie): Record<string, number> => {
      const lois = degradationDuMonde(monde(), parametres);
      return Object.fromEntries(Object.keys(monde().essences).map((essence) => [essence, delaiAvantPerte(essence, positionDansLAnnee(etat.jourCourant).mois, lois)]));
    },
    ...parcelles,
    valeurNette: (etat: EtatPartie) => finances.valeurNette(lecteur(etat), etat.jourCourant),
    finances: (etat: EtatPartie) => finances.vueDesFinances(etat, parcelles.situationDuJoueur(etat).disponibleCentimes),
    refusDuPret: (etat: EtatPartie, commande: CommandeDePret) => prets.refus(commande, etat.jourCourant, lecteur(etat)),
    refusDeScierie: (etat: EtatPartie, commande: CommandeDeScierie | RemplacementDeLigne) => refusDeScierie(commande, etat.jourCourant, lecteur(etat)),
    refusDeCertificat: (etat: EtatPartie, commande: CommandeDeCertificat) => creerReglesDuCertificat(parametres).refus(commande, disponibleDuJoueur(lecteur(etat), monde()), lecteur(etat)),
    vueDuCertificat: (etat: EtatPartie) => creerReglesDuCertificat(parametres).vue(lecteur(etat)),
    refusDEquipe: (etat: EtatPartie, commande: CommandeDEquipe) => refusDEquipe(commande, etat.jourCourant, lecteur(etat)),
    refusDeCamion: (etat: EtatPartie, commande: CommandeDeCamion) => refusDeCamion(commande, etat.jourCourant, lecteur(etat)),
    refusDeDepot: (etat: EtatPartie, commande: CommandeDeDepot) => refusDeDepot(commande, etat.jourCourant, lecteur(etat)),
    refusDeVoyage: (etat: EtatPartie, commande: CommandeDeVoyage) => creerReglesDeVoyage(monde, parametres).refus(commande, etat.jourCourant, lecteur(etat)),
    refusDeCarte: (etat: EtatPartie, commande: CommandeDeCarte) => cartes.refus(commande, lecteur(etat)),
    vueDesCartes: (etat: EtatPartie) => cartes.vue(lecteur(etat)),
    refusDeContrat: (etat: EtatPartie, commande: CommandeDeContrat) => refusDeContrat(commande, { lire: lecteur(etat), jourDeJeu: etat.jourCourant, graine: etat.graine }),
    refusDeVente: (etat: EtatPartie, commande: CommandeDeVente) => creerVentesAuBordDeLaRoute(monde, parametres).refus(commande, etat.jourCourant, lecteur(etat)),
    refusDeTransfert: (etat: EtatPartie, commande: CommandeDeTransfert) => refusDeTransfert(commande, lecteur(etat), monde(), etat.modules.stocks as EtatDesStocks),
    refusDeReponse: (etat: EtatPartie, ordre: OrdreDuCarnet) => {
      const { carnets, sciages } = etat.modules.scierie as EtatDesScieries;
      const refus = refusDeReponse(ordre, lecteur(etat), monde(), carnets);
      if (refus !== null || ordre.type !== 'acheter_des_sciages') return refus;
      const commande = carnets[ordre.scierie].acceptees.find((c) => c.id === ordre.commande)!;
      return creerAchatDeSciages(monde, parametres)(commande, sciages) > disponibleDuJoueur(lecteur(etat), monde()) ? 'tresorerie_insuffisante' : null;
    },
    refusDePlan: (etat: EtatPartie, ordre: OrdreDeProduction | OrdreDePlan) => refusDePlan(ordre, etat.jourCourant, lecteur(etat)),
    // Ce que ses plans deviendront une fois ces ordres suivis.
    avecLesPlans: (etat: EtatPartie, ordres: (OrdreDeProduction | OrdreDePlan)[]): EtatPartie => ({ ...etat, modules: { ...etat.modules, plans: ordres.reduce(avecLOrdre, etat.modules.plans as EtatDesPlans) } }),
    refusDeCoupe: (etat: EtatPartie, commande: CommandeDeCoupe) => coupes.refus(commande, etat.jourCourant, lecteur(etat)),
    refusDeChantier: (etat: EtatPartie, commande: CommandeDeChantier) => creerReglesDeChantier(monde, parametres).refus(commande, lecteur(etat)),
    ...creerVueDesScieries(monde, parametres, bots.proposerLesAchats),
    // Le monde se construit au premier appel.
    vueDesEquipes: (etat: EtatPartie) => creerVueDesEquipes(monde, parametres)(etat),
    vueDeLaFlotte: (etat: EtatPartie) => creerVueDeLaFlotte(monde, parametres)(etat),
    vueDuDepot: (etat: EtatPartie) => creerVueDuDepot(monde, parametres)(etat),
    boisExposes: (etat: EtatPartie) => creerVueDesBoisExposes(monde, parametres)(etat),
    parcellesAvecDuBoisAuSol: (etat: EtatPartie) => parcellesAvecDuBoisAuSol(etat, creerPatrimoineDuJoueur(monde, parametres).foretsDuJoueur(etat.modules.forets as EtatDesForets)),
    vueDuMarche: (etat: EtatPartie) => creerVueDuMarche(monde, parametres)(etat),
    // Gardée d'un appel à l'autre : elle retient les coupes déjà cherchées.
    vueDesPrevisions: (etat: EtatPartie) => (previsions ??= creerVueDesPrevisions(monde, parametres))(etat),
    simulerUnPret: finances.simulerUnPret,
    journalDuJoueur: finances.vueDuJournal,
    nouvellePartie: (graine: number, jourDeDepart = 0): EtatPartie => etatInitial(modules, graine, jourDeDepart),

    bilanMatiere(etat: EtatPartie): BilanMatiere {
      const stocks = etat.modules.stocks as EtatDesStocks;
      const exploitation = etat.modules.exploitation as EtatDeLExploitation;
      const { consomme } = etat.modules.scierie as EtatDesScieries;
      return {
        stockInitial: stocks.stockInitial,
        abattu: exploitation.abattu,
        entre: stocks.entre,
        enStock: [...stocks.lots, ...exploitation.enAttente].reduce((s, l) => s + l.volume, 0),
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
  }, situer);
}
