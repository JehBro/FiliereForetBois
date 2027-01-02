// Module « stocks » : le bois rond du bord de route au parc des scieries.
//
// D-0215 J2 : les arrivées du jour, puis la dégradation, puis les camions. D-0014, D-0242
// P3 : flotte limitée selon le jour de la semaine ; D-0037 C4 : les plus anciens d'abord.

import { appliquerTaux, depuisEuros, tauxEnDixMilliemes, type Centimes } from '../argent/argent';
import { depuisM3, versM3, type Volume } from '../foret/grandeurs';
import type { CommandeDatee, ContexteDePas, ModuleDuNoyau, Ordre } from '../ordonnanceur/ordonnanceur';
import { lireNombre, lireTable, type Parametres } from '../parametres';
import { parametresDeDegradation } from '../supply/degradation';
import { commencerLeMois, type SuiviDeLAttente } from '../supply/attente';
import { degraderUnJour, type ClasseQualite, type LotEnStock, type ParametresDegradation } from '../supply/stocks';
import { camionsDuJour, enlevementParGrumierPossible, voyagesParJour } from '../supply/transport';
import { enPeriodeHumide } from './arrets-de-chantier';
import type { BoisEnAttente } from './chantiers';
import type { LireModule } from './commandes-de-foret';
import { creerReglesDuDepot, depotDuLot, depotsDuJoueur, distanceVersLaScierieM, estAuDepot, MODULE_DU_DEPOT, type EtatDesDepots } from './depot-du-joueur';
import { creerDepartDuBassin } from '../bots/depart-du-bassin';
import { estPremierJourDuMois, jourDeLaSemaine, positionDansLAnnee } from '../temps/calendrier';
import { scierieActuelle, estPourLaScierie, exploitantDe, scieCetteEssence, scierieDestinataire, scieriesDuJoueur, scieriesOuvertes } from './exploitants';
import { creerJourneeDeLaFlotte, MODULE_DE_LA_FLOTTE, type Course } from './flotte-du-joueur';
import { scierieRemiseCeSoir } from './depart-des-scolytes';
import { coutDuTrajet, distanceDeLaForetM, enKm, profilHebdomadaire, type Monde, type Scierie } from './monde';
import { annoncer, EXTERIEUR, payer, tirage } from './ordres';
import { creerParcAGrumes } from './parc-a-grumes';
import { creerEnlevements } from './enlevements';
import { creerExterieurDuBassin } from './exterieur-du-bassin';
import { lignesDeLaSemaine, lundiDe } from './programme';
import { creerDepose } from './places-de-depot';
import { JOURS_OUVRES, volumeParJour, type EtatDesPlans } from './sciage';
import { distanceDuTransfertM, refusDeTransfert, sansTransfert, transferer, type CommandeDeTransfert } from './transferts-entre-parcs';
import { MILIEU_DE_LA_PLAGE } from './valeur-des-forets';
import { MODULE_DES_VOYAGES, reservationsAVenir, reservationsDuJour, voyagesDuLot } from './voyages-reserves';

export interface LotDeBois extends LotEnStock {
  proprietaire: string;
  unite: number;
  // Ce qu'il a coûté jusqu'ici à la scierie, par m³.
  coutM3?: Centimes;
  // Aucune place à portée au bord d'une route empierrée : il attend sur une piste (D-0332).
  surPiste?: true;
  // Jour d'arrivée dans un dépôt du joueur. Arrosé, le bois n'y vieillit pas (D-0105, D-0206).
  auDepotDepuis?: number;
  // Acheté hors du bassin (D-0321 P2) ; son unité ne dit alors rien.
  venuDehors?: true;
  // Rang de la scierie du joueur à laquelle il le destine (D-0329 P5).
  pour?: number;
  // Diamètre moyen des arbres d'où il vient ; inconnu pour le bois du premier jour et celui du dehors.
  diametreCm?: number;
  // Il porte la mention « certifié » (U-0137) : sa forêt l'était, et ceux qui l'ont revendu depuis aussi.
  certifie?: true;
  // Il attend un camion au parc, pour rejoindre celui d'une autre scierie du joueur (D-0341 P2).
  transfertVers?: number;
}

export interface EtatDesStocks {
  prochainLot: number;
  lots: LotDeBois[];
  stockInitial: Volume;
  // Bois trop dégradé pour servir, depuis le début de la partie.
  perdu: Volume;
  // Bois parti du bassin avec le vendeur d'une scierie, exporté ou volé.
  sorti: Volume;
  // Le bois d'un chantier que l'industrie paie mieux que le dehors : il lui est proposé le jour même.
  pourLIndustrie?: BoisEnAttente[];
  // Bois rond venu d'ailleurs depuis le début de la partie.
  entre: Volume;
  // Livré aujourd'hui aux scieries du joueur, par rang.
  recuParLeJoueur: Record<number, Volume>;
  // Par rang de scierie du joueur, ses dernières semaines de transport, de la plus ancienne à celle en cours.
  livraisons?: Record<number, SemaineDeLivraisons[]>;
  // Le bois des autres au bord des routes, mois après mois (D-0392 P3).
  attente?: SuiviDeLAttente;
}

// D-0159 : le transport ne livre pas toujours ce que le parc attendait de lui.
export interface SemaineDeLivraisons {
  lundi: number;
  // Le bois qui attendait un camion, dans la limite de ce que le parc pouvait recevoir en sciant à son rythme.
  prevu: Volume;
  recu: Volume;
}

export interface Arrivage {
  proprietaire: string;
  unite: number;
  essence: string;
  volume: Volume;
  qualite: ClasseQualite;
  coutM3?: Centimes;
  // Arbre mort avant la coupe : son bois se dégrade depuis ce jour.
  mortLe?: number;
  attaque?: true;
  pour?: number;
  diametreCm?: number;
  certifie?: true;
}

export type OrdreDesStocks =
  | { type: 'deposer_au_bord_de_route'; arrivages: Arrivage[] }
  // D-0404 P2 : le bois qu'une scierie ne scie pas repart dès qu'il sort de forêt.
  | { type: 'revendre'; arrivages: Arrivage[] }
  | { type: 'livrer_de_l_exterieur'; scierie: number; arrivages: Omit<Arrivage, 'unite'>[] }
  | { type: 'scier'; prises: { lot: number; volume: Volume }[] }
  | { type: 'ceder_le_parc'; scierie: number; vers: string }
  // Un joueur exploitant vend son bois au bord de la route (D-0326 P4).
  | { type: 'vendre'; lot: number; vers: string; pour?: number; coutM3: Centimes; certifie: boolean }
  // Un négociant envoie son bois hors du bassin (D-0220).
  | { type: 'expedier'; prises: { lot: number; volume: Volume }[] }
  | { type: 'retirer'; lots: number[] }
  // Une parcelle vendue garde sa place de dépôt, la banque garde le bois d'un dépôt saisi.
  | { type: 'vider_les_depots'; depots: number[]; saisis: boolean }
  // D-0238 V3 : de quoi remplir un camion, au plus, dans chaque lot.
  | { type: 'voler'; lots: number[] };

const HORS_DU_BASSIN = -1; // constante : rang d'une unité qui n'existe pas
const SEMAINES_GARDEES = 8; // constante : technique, deux mois de transport
const SANS_DEGAT = { installe: false, intensite: 0, vitesse: 0 };

export const estAuParc = ({ emplacement }: LotDeBois, { rang }: Scierie): boolean => emplacement.type === 'stock_entree' && emplacement.scierie === rang;

export function lotsDuParc(etat: EtatDesStocks, scierie: Scierie): LotDeBois[] {
  return etat.lots.filter((l) => estAuParc(l, scierie)).sort(plusAncienDAbord);
}

export const plusAncienDAbord = (a: LotDeBois, b: LotDeBois): number => a.jourAbattage - b.jourAbattage || a.id - b.id;

// Son bois : au parc, à un dépôt et au bord des routes.
export function lotsDeLaScierie(lire: LireModule, monde: Monde, scierie: Scierie): LotDeBois[] {
  const estPourElle = estPourLaScierie(lire, monde, scierie);
  return lire<EtatDesStocks>('stocks').lots.filter((l) => (l.emplacement.type === 'stock_entree' ? estAuParc(l, scierie) : estPourElle(l.proprietaire, l)));
}

export function degradationDuMonde(monde: Monde, p: Parametres): ParametresDegradation {
  return parametresDeDegradation(p, Object.fromEntries(Object.entries(monde.essences).map(([e, v]) => [e, v.correspondance.degradation])));
}

function vendu({ certifie: _, ...lot }: LotDeBois, { vers, pour, coutM3, certifie }: OrdreDesStocks & { type: 'vendre' }): LotDeBois {
  return { ...lot, proprietaire: vers, ...(pour === undefined ? {} : { pour }), coutM3, ...(certifie ? { certifie } : {}) };
}

export function creerStocks(monde: () => Monde, p: Parametres): ModuleDuNoyau {
  let lois: ParametresDegradation | undefined;
  const parcs = creerParcAGrumes(monde, p);
  const exterieur = creerExterieurDuBassin(monde, p);
  const { lesDepots, lotsPromis, lotsReserves, ordreDesEnlevements } = creerEnlevements(monde, p);
  const degradation = () => (lois ??= degradationDuMonde(monde(), p));

  function nouveauLot(id: number, arrivage: Arrivage, jourAbattage: number): LotDeBois {
    const { proprietaire, unite, essence, volume, qualite, coutM3 } = arrivage;
    return {
      id, proprietaire, unite, essence, volume, qualite, qualiteALAbattage: qualite, jourAbattage,
      emplacement: { type: 'bord_de_route', parcelle: unite },
      degats: { coloration: SANS_DEGAT, pourriture: SANS_DEGAT },
      attaque: arrivage.attaque === true,
      sec: false,
      ...(coutM3 === undefined ? {} : { coutM3 }),
      ...(arrivage.pour === undefined ? {} : { pour: arrivage.pour }),
      ...(arrivage.diametreCm === undefined ? {} : { diametreCm: arrivage.diametreCm }),
      ...(arrivage.certifie ? { certifie: true } : {}),
    };
  }

  // Le bois d'un arbre mort arrive déjà abîmé par le temps passé en forêt.
  function lotArrive(id: number, arrivage: Arrivage, contexte: ContexteDePas): LotDeBois {
    const { jourDeJeu } = contexte;
    let lots: LotEnStock[] = [nouveauLot(id, arrivage, arrivage.mortLe ?? jourDeJeu)];
    for (let jour = arrivage.mortLe ?? jourDeJeu; jour < jourDeJeu; jour++) {
      ({ lots } = degraderUnJour({ lots, depots: [], arrosages: [] }, jour, positionDansLAnnee(jour).mois - 1, degradation(), tirage(contexte)));
    }
    return lots[0] as LotDeBois;
  }

  // D-0285 P5 : trente jours de bois au départ, le parc plein et le reste au bord des
  // routes les plus proches. Un lot par jour de consommation, dans les essences que la
  // scierie peut scier, en proportion de leur volume dans le bassin. Il a coûté son prix de
  // référence et ses travaux, sinon la première année paraîtrait trop belle (D-0317 P5).
  function stocksDeDepart(jourDeDepart: number): EtatDesStocks {
    const lots: LotDeBois[] = [];
    // Le joueur n'a encore rien aménagé.
    const poser = creerDepose([], monde(), { depots: [], renforcements: [] }, jourDeDepart);
    const joursDeStock = lireNombre(p, 'stock_depart_scierie_jours');
    const prixSurPied = lireTable(p, 'prix_reference_sur_pied');
    const coutAuBordDeLaRoute = (essence: string, unite: number): Centimes => {
      const { terrain, desserte } = monde().unites[unite];
      return depuisEuros(prixSurPied[monde().essences[essence].scie!.prixSurPied] + monde().recolte.coutAbattageDebardageM3(terrain, MILIEU_DE_LA_PLAGE, desserte));
    };
    for (const scierie of monde().scieries) {
      const { parcM3 } = creerDepartDuBassin(p).stockDeDepartDeLaScierie(versM3(scierie.consommationJour), versM3(scierie.capaciteParc));
      const proches = scierie.distancesM.map((metres, unite) => ({ metres, unite })).sort((a, b) => a.metres - b.metres || a.unite - b.unite);
      const essences = Object.keys(monde().essences).filter((e) => scieCetteEssence(scierie, e, monde()));
      let auParc = 0;
      for (let jour = 0; jour < joursDeStock; jour++) {
        const essence = essences[jour % essences.length];
        const { unite } = proches[jour % proches.length];
        const lot = nouveauLot(lots.length + 1, { proprietaire: scierie.id, unite, essence, volume: scierie.consommationJour, qualite: 'Q2', coutM3: coutAuBordDeLaRoute(essence, unite) }, jourDeDepart - jour);
        const tientAuParc = auParc + lot.volume <= depuisM3(parcM3);
        if (tientAuParc) auParc += lot.volume;
        lots.push(tientAuParc ? { ...lot, emplacement: { type: 'stock_entree', scierie: scierie.rang } } : poser(lot));
      }
    }
    return { prochainLot: lots.length + 1, lots, stockInitial: lots.reduce((s, l) => s + l.volume, 0), perdu: 0, sorti: 0, entre: 0, recuParLeJoueur: {} };
  }

  function degrader(etat: EtatDesStocks, contexte: ContexteDePas): EtatDesStocks {
    const mois = positionDansLAnnee(contexte.jourDeJeu).mois - 1;
    const { jourDeJeu } = contexte;
    const arroses = new Set(depotsDuJoueur(contexte.lire).filter((d) => d.sorte === 'arrose').map((d) => d.id));
    const suspendu = (lot: LotDeBois) => arroses.has(depotDuLot(lot)!) && jourDeJeu - lot.auDepotDepuis! < degradation().dureeSuspensionArroseJours;
    const { lots } = degraderUnJour({ lots: etat.lots.filter((l) => !suspendu(l)), depots: [], arrosages: [] }, jourDeJeu, mois, degradation(), tirage(contexte));
    const vieillis = new Map((lots as LotDeBois[]).map((l) => [l.id, l]));
    const suivants = etat.lots.map((l) => vieillis.get(l.id) ?? l);
    const rebut = suivants.filter((l) => l.qualite === 'rebut').reduce((s, l) => s + l.volume, 0);
    return { ...etat, lots: suivants.filter((l) => l.qualite !== 'rebut'), perdu: etat.perdu + rebut };
  }

  // D-0314 P6 : qui vend ou ferme sa scierie part avec son bois, celui du parc comme celui qui arrive encore
  // de ses coupes. Il le revend hors du bassin. Le joueur, lui, garde ce qui est au bord de la route
  // et à son dépôt (D-0326 P4, D-0330 P3), comme une forêt publique celui qu'elle a fait couper (D-0336 P1).
  function sortirLeBoisSansScierie(etat: EtatDesStocks, exploitants: Set<string>): EtatDesStocks {
    const estUneScierie = (id: string) => monde().scieries.some((s) => s.id === id);
    const reste = (l: LotDeBois) => exploitants.has(l.proprietaire) || (!estUneScierie(l.proprietaire) && l.emplacement.type !== 'stock_entree');
    const partent = etat.lots.filter((l) => !reste(l));
    if (partent.length === 0) return etat;
    return { ...etat, lots: etat.lots.filter(reste), sorti: etat.sorti + partent.reduce((s, l) => s + l.volume, 0) };
  }

  function suivreLAttente(etat: EtatDesStocks, { jourDeJeu }: ContexteDePas): EtatDesStocks {
    if (!estPremierJourDuMois(jourDeJeu)) return etat;
    const enAttente = etat.lots.filter((l) => l.emplacement.type === 'bord_de_route' && l.unite >= 0 && l.proprietaire !== monde().joueur);
    return { ...etat, attente: commencerLeMois(etat.attente, enAttente) };
  }

  let flotte: ReturnType<typeof creerJourneeDeLaFlotte> | undefined;

  // Un lot part avec les camions du joueur ou avec ceux du transporteur du bassin. Le tarif est le même :
  // un client va chez qui a la plus grande part de camions libres. Le joueur se sert d'abord des siens.
  function livrer(tous: EtatDesStocks, contexte: ContexteDePas): EtatDesStocks {
    const ouvertes = scieriesOuvertes(contexte.lire, monde());
    const scieries = new Map(ouvertes.map((s) => [exploitantDe(contexte.lire, monde(), s), s]));
    const etat = sortirLeBoisSansScierie(tous, new Set(scieries.keys()));
    const { joueur } = monde();
    const siennes = scieriesDuJoueur(contexte.lire, monde());
    const quiLAttend = (lot: LotDeBois) => (lot.transfertVers !== undefined ? siennes.find((s) => s.rang === lot.transfertVers) ?? null : lot.proprietaire === joueur ? scierieDestinataire(siennes, lot, monde()) : scieries.get(lot.proprietaire) ?? null);
    const flotteDuJoueur = (flotte ??= creerJourneeDeLaFlotte(monde, p))(contexte.lire, contexte.jourDeJeu);
    const camionsLeMatin = camionsDuJour(jourDeLaSemaine(contexte.jourDeJeu, p), { camionsParJour: monde().camionsParJour, profilHebdomadaire: profilHebdomadaire(p) });
    let camions = camionsLeMatin;
    const parcDe = new Map(ouvertes.map((s) => [s, parcs.trier(s, lotsDuParc(etat, s))]));
    const parId = new Map(etat.lots.map((l) => [l.id, l]));
    const depots = lesDepots(etat, contexte);
    const manutention: Centimes[] = [];
    const humide = enPeriodeHumide(contexte.lire, monde(), contexte.jourDeJeu);
    const factures = new Map<string, Centimes>();
    const recuParLeJoueur: Record<number, Volume> = {};
    const reservations = reservationsDuJour(contexte.lire, contexte.jourDeJeu).map((r) => ({ ...r, vides: r.voyages }));
    const partis = new Set<number>();
    const ordre = ordreDesEnlevements(etat, contexte);
    // U-0147 : une semaine que le joueur a fixée, le transporteur ne vient prendre en forêt que ce qui est réservé.
    const semaineFixee = lignesDeLaSemaine(contexte.lire<EtatDesPlans>('plans').camions, lundiDe(contexte.jourDeJeu, p)) !== null;
    const enAttenteDeSesCamions = lotsPromis(reservationsAVenir(contexte.lire, contexte.jourDeJeu), ordre, parId);
    for (const { id, reservation } of [...lotsReserves(reservations, ordre, parId), ...ordre.map((id) => ({ id, reservation: null }))]) {
      if (camions <= 0 && flotteDuJoueur.partLibre() === 0) break;
      if (partis.has(id) || (reservation === null && enAttenteDeSesCamions.has(id))) continue;
      const lot = parId.get(id)!;
      const { proprietaire } = lot;
      const origine = depots.parId.get(depotDuLot(lot)!) ?? null;
      const arrivee = origine === null && proprietaire === joueur && lot.transfertVers === undefined ? depots.lePlusProche(lot) : null;
      const scierie = quiLAttend(lot);
      if (arrivee === null && scierie === null) continue;
      // D-0330 P1 : une piste ne porte pas un grumier quand le sol est mouillé.
      if (!enlevementParGrumierPossible(origine !== null || lot.transfertVers !== undefined ? 'depot' : lot.surPiste === true ? 'piste' : 'route_empierree', humide)) continue;
      const distanceM = arrivee !== null ? arrivee.distanceM : lot.transfertVers !== undefined ? distanceDuTransfertM(lot, monde()) : origine !== null ? distanceVersLaScierieM(origine.depot, scierie!.rang, monde()) : distanceDeLaForetM(monde(), scierie!, lot.unite);
      const voyages = voyagesDuLot(lot, monde());
      if (reservation !== null && voyages > reservation.vides) continue;
      const toursParJour = voyagesParJour(enKm(distanceM), monde().journeeDeCamion);
      const tarifDuVoyage = coutDuTrajet(monde(), distanceM);
      const joursDeCamion = voyages / toursParJour;
      // Un lot voyage entier (A-0003) : il attend s'il manque de la place ou des camions.
      if (arrivee === null && parcs.refus(lot, parcDe.get(scierie!)!) !== null) continue;
      const aTransporter = { client: proprietaire, voyages, toursParJour, tarifDuVoyage };
      const horsDuPlan = semaineFixee && proprietaire === joueur && lot.emplacement.type === 'bord_de_route';
      const parLeService = reservation !== null || (!horsDuPlan && joursDeCamion <= camions && !(proprietaire === joueur && flotteDuJoueur.attendSesCamions(aTransporter)));
      const chezLeJoueur = reservation === null && (proprietaire === joueur || !parLeService || flotteDuJoueur.partLibre() > camions / camionsLeMatin);
      const courses = chezLeJoueur ? flotteDuJoueur.prendre(aTransporter) : null;
      if (courses === null && !parLeService) continue;
      partis.add(id);
      if (reservation !== null) reservation.vides -= voyages;
      if (courses === null) camions -= joursDeCamion;
      if (arrivee !== null) arrivee.vers.place -= lot.volume;
      else {
        parcDe.set(scierie!, parcs.decharger(lot.volume, parcDe.get(scierie!)!));
        // Le parc qu'il quitte retrouve sa place.
        const quittee = lot.emplacement.type === 'stock_entree' ? scierieActuelle(contexte.lire, monde(), lot.emplacement.scierie) : undefined;
        if (quittee !== undefined) parcDe.set(quittee, parcs.trier(quittee, [...parId.values()].filter((l) => estAuParc(l, quittee) && l.id !== id)));
      }
      const aSesFrais = courses !== null && proprietaire === joueur;
      const montant = aSesFrais ? courses.reduce((s, c) => s + c.cout, 0) : voyages * tarifDuVoyage;
      // D-0330 P4 : la grue, à l'entrée comme à la sortie. Qui achète au dépôt laisse la sortie au vendeur.
      const grueM3 = arrivee !== null ? arrivee.parM3.entree : origine !== null && proprietaire === joueur ? origine.parM3.sortie : 0;
      if (grueM3 > 0) manutention.push(Math.round(grueM3 * versM3(lot.volume)));
      const cout = lot.coutM3 === undefined ? {} : { coutM3: lot.coutM3 + Math.round(montant / versM3(lot.volume)) + grueM3 };
      const { auDepotDepuis: _, surPiste: __, transfertVers: ___, ...nu } = lot;
      if (arrivee !== null) parId.set(id, { ...nu, ...cout, emplacement: { type: 'depot', depot: arrivee.depot.id }, auDepotDepuis: contexte.jourDeJeu });
      else {
        if (proprietaire === joueur) recuParLeJoueur[scierie!.rang] = (recuParLeJoueur[scierie!.rang] ?? 0) + lot.volume;
        // Sorti de l'eau, le bois recommence à vieillir (D-0206).
        const reparti = origine !== null && origine.arrose ? { jourAbattage: contexte.jourDeJeu } : {};
        parId.set(id, { ...nu, ...cout, ...reparti, emplacement: { type: 'stock_entree', scierie: scierie!.rang } });
      }
      if (courses === null) factures.set(proprietaire, (factures.get(proprietaire) ?? 0) + montant);
    }
    for (const [exploitant, montant] of factures) {
      payer(contexte, { de: exploitant, vers: monde().transporteur, montant, motif: { poste: 'transport' } });
      // Carburant, conducteur et péages (part variable du tarif, D-0259).
      payer(contexte, { de: monde().transporteur, vers: EXTERIEUR, montant: appliquerTaux(montant, tauxEnDixMilliemes(lireNombre(p, 'part_variable_camion_propre'))) });
    }
    if (manutention.length > 0) payer(contexte, { de: joueur, vers: EXTERIEUR, montant: manutention.reduce((s, m) => s + m, 0), motif: { poste: 'depot' } });
    payerLesCourses(flotteDuJoueur.courses, contexte);
    if (reservations.length > 0) contexte.ordonner(MODULE_DES_VOYAGES, { type: 'solder', vides: Object.fromEntries(reservations.map((r) => [r.id, r.vides])) });
    // Un lot arrivé dans un parc n'attend plus de camion, sauf pour rejoindre celui d'une autre scierie.
    const enChemin = etat.lots.filter((l) => l.emplacement.type !== 'stock_entree' || l.transfertVers !== undefined);
    const attendent = (scierie: Scierie) => enChemin.filter((l) => quiLAttend(l) === scierie).reduce((v, l) => v + l.volume, 0);
    const livraisons = Object.fromEntries(siennes.map((s) => [s.rang, noterLesLivraisons(etat, s, attendent(s), recuParLeJoueur[s.rang] ?? 0, contexte)]));
    return { ...etat, recuParLeJoueur, lots: [...parId.values()], livraisons };
  }

  // Le plan de la semaine se fige à son premier jour ; il compte le bois présent ce matin-là.
  function noterLesLivraisons(matin: EtatDesStocks, scierie: Scierie, attendent: Volume, recu: Volume, { jourDeJeu, lire }: ContexteDePas): SemaineDeLivraisons[] {
    const rangDuJour = jourDeLaSemaine(jourDeJeu, p);
    const lundi = jourDeJeu - rangDuJour;
    const connues = matin.livraisons?.[scierie.rang] ?? [];
    const enCours = connues.at(-1);
    if (enCours?.lundi === lundi) return [...connues.slice(0, -1), { ...enCours, recu: enCours.recu + recu }];
    const aScier = (volumeParJour(lire<EtatDesPlans>('plans'), scierie, jourDeJeu) ?? 0) * Math.max(0, JOURS_OUVRES - rangDuJour);
    const place = scierie.capaciteParc - lotsDuParc(matin, scierie).reduce((v, l) => v + l.volume, 0);
    return [...connues, { lundi, prevu: Math.min(attendent, Math.max(0, place + aScier)), recu }].slice(-SEMAINES_GARDEES);
  }

  // Le client paie au tarif du service (U-0047) ; les frais de route sont au joueur (D-0259).
  function payerLesCourses(courses: Course[], contexte: ContexteDePas): void {
    if (courses.length === 0) return;
    const { joueur } = monde();
    for (const { client, recette } of courses) payer(contexte, { de: client, vers: joueur, montant: recette, motif: { poste: 'vente_de_voyages' } });
    payer(contexte, { de: joueur, vers: EXTERIEUR, montant: courses.reduce((s, c) => s + c.cout, 0), motif: { poste: 'frais_des_camions' } });
    contexte.ordonner(MODULE_DE_LA_FLOTTE, { type: 'rouler', courses });
  }

  // Ce qui n'est pas saisi retourne attendre près de la forêt d'où il vient.
  function viderLesDepots(etat: EtatDesStocks, vides: number[], saisis: boolean, { lire, jourDeJeu }: ContexteDePas): EtatDesStocks {
    const concerne = (l: LotDeBois) => vides.includes(depotDuLot(l)!);
    const partent = etat.lots.filter((l) => concerne(l) && saisis && l.proprietaire === monde().joueur);
    const { depots, renforcements } = lire<EtatDesDepots>(MODULE_DU_DEPOT);
    const poser = creerDepose(etat.lots.filter((l) => !concerne(l)), monde(), { depots: depots.filter((d) => !vides.includes(d.id)), renforcements }, jourDeJeu);
    const lots = etat.lots.filter((l) => !partent.includes(l)).map((lot) => {
      if (!concerne(lot)) return lot;
      const { auDepotDepuis: _, ...nu } = lot;
      return poser(nu);
    });
    return { ...etat, lots, sorti: etat.sorti + partent.reduce((s, l) => s + l.volume, 0) };
  }

  // Le camion vient de loin et va droit au parc ; la flotte du bassin n'y est pour rien.
  function entrerAuParc(etat: EtatDesStocks, scierie: number, arrivages: Omit<Arrivage, 'unite'>[], jour: number): EtatDesStocks {
    const lots = arrivages.map((arrivage, i): LotDeBois => ({ ...nouveauLot(etat.prochainLot + i, { ...arrivage, unite: HORS_DU_BASSIN }, jour), emplacement: { type: 'stock_entree', scierie }, venuDehors: true }));
    return { ...etat, prochainLot: etat.prochainLot + lots.length, lots: [...etat.lots, ...lots], entre: etat.entre + lots.reduce((s, l) => s + l.volume, 0) };
  }

  // D-0216 P2 : le parc plein de la scierie d'un scénario. Son ancien exploitant est parti avec son bois. Un
  // lot par jour de consommation, dans les qualités de l'essence du scénario.
  function remettreLeStock(etat: EtatDesStocks, { jourDeJeu }: ContexteDePas): EtatDesStocks {
    const remise = scierieRemiseCeSoir(monde(), jourDeJeu);
    if (remise === null) return etat;
    const { joueur, essences } = monde();
    const { essence } = remise;
    const nombre = Math.round(remise.stockM3 / versM3(monde().scieries[remise.rang].consommationJour));
    const { Q1, Q2, Q3 } = essences[essence].qualites;
    const sciable = Q1 + Q2 + Q3;
    const arrivages = Array.from({ length: nombre }, () => Object.entries({ Q1, Q2, Q3 }).map(([qualite, part]) =>
      ({ proprietaire: joueur, essence, qualite: qualite as ClasseQualite, volume: depuisM3((remise.stockM3 * part) / sciable / nombre), coutM3: remise.prixGrumesM3 }))).flat();
    return entrerAuParc(etat, remise.rang, arrivages.filter(({ volume }) => volume > 0), jourDeJeu);
  }

  // D-0407 P4 : au meilleur des deux prix. Un arbre mort depuis longtemps ne donne parfois plus que du rebut, perdu comme
  // au bord de la route.
  function revendre(etat: EtatDesStocks, arrivages: Arrivage[], contexte: ContexteDePas): EtatDesStocks {
    const volume = (lots: LotDeBois[]) => lots.reduce((s, l) => s + l.volume, 0);
    const lots = arrivages.map((a, i) => lotArrive(etat.prochainLot + i, a, contexte));
    const vendus = lots.filter((l) => l.qualite !== 'rebut');
    const pourLIndustrie = vendus.filter((l) => exterieur.recetteM3(l, contexte.jourDeJeu) < monde().essences[l.essence].prixIndustrieM3);
    const dehors = vendus.filter((l) => !pourLIndustrie.includes(l));
    for (const lot of dehors) {
      const montant = Math.round(versM3(lot.volume) * exterieur.recetteM3(lot, contexte.jourDeJeu));
      payer(contexte, { de: EXTERIEUR, vers: lot.proprietaire, montant, motif: { poste: 'vente_de_bois_abattu', unite: lot.unite } });
    }
    const proposes = pourLIndustrie.map(({ proprietaire, essence, volume: m3 }) => ({ proprietaire, essence, volume: m3 }));
    return { ...etat, ...(proposes.length > 0 ? { pourLIndustrie: [...(etat.pourLIndustrie ?? []), ...proposes] } : {}), prochainLot: etat.prochainLot + lots.length, sorti: etat.sorti + volume(dehors), perdu: etat.perdu + volume(lots) - volume(vendus) };
  }

  // L'ordre de revendre vient des chantiers, qui ne peuvent rien recevoir tant qu'ils agissent : on leur répond à notre tour.
  function proposerALIndustrie(etat: EtatDesStocks, contexte: ContexteDePas): EtatDesStocks {
    const { pourLIndustrie: bois, ...reste } = etat;
    if (bois === undefined) return etat;
    contexte.ordonner('exploitation', { type: 'proposer_a_l_industrie', bois });
    return reste;
  }

  function executer(etat: EtatDesStocks, ordre: OrdreDesStocks, contexte: ContexteDePas): EtatDesStocks {
    if (ordre.type === 'deposer_au_bord_de_route') {
      const poser = creerDepose(etat.lots, monde(), contexte.lire<EtatDesDepots>(MODULE_DU_DEPOT), contexte.jourDeJeu);
      const nouveaux = ordre.arrivages.map((a, i) => poser(lotArrive(etat.prochainLot + i, a, contexte)));
      return { ...etat, prochainLot: etat.prochainLot + nouveaux.length, lots: [...etat.lots, ...nouveaux] };
    }
    if (ordre.type === 'revendre') return revendre(etat, ordre.arrivages, contexte);
    if (ordre.type === 'livrer_de_l_exterieur') return entrerAuParc(etat, ordre.scierie, ordre.arrivages, contexte.jourDeJeu);
    if (ordre.type === 'ceder_le_parc') {
      return { ...etat, lots: etat.lots.map((l) => (l.emplacement.type === 'stock_entree' && l.emplacement.scierie === ordre.scierie ? { ...sansTransfert(l), proprietaire: ordre.vers } : l)) };
    }
    if (ordre.type === 'vendre') return { ...etat, lots: etat.lots.map((l) => (l.id === ordre.lot ? vendu(l, ordre) : l)) };
    if (ordre.type === 'retirer') return { ...etat, lots: etat.lots.filter((l) => !ordre.lots.includes(l.id)) };
    if (ordre.type === 'vider_les_depots') return viderLesDepots(etat, ordre.depots, ordre.saisis, contexte);
    if (ordre.type === 'voler') {
      const vises = new Set(ordre.lots);
      const vole = (l: LotDeBois) => (vises.has(l.id) ? Math.min(l.volume, depuisM3(monde().essences[l.essence].chargeCamionM3)) : 0);
      const sorti = etat.sorti + etat.lots.reduce((s, l) => s + vole(l), 0);
      return { ...etat, sorti, lots: etat.lots.map((l) => (vises.has(l.id) ? { ...l, volume: l.volume - vole(l) } : l)).filter((l) => l.volume > 0) };
    }
    const pris = new Map(ordre.prises.map((prise) => [prise.lot, prise.volume]));
    const lots = etat.lots.map((l) => ({ ...l, volume: l.volume - (pris.get(l.id) ?? 0) }));
    if (lots.some((l) => l.volume < 0)) throw new RangeError('prise supérieure au volume du lot');
    const sorti = ordre.type === 'expedier' ? ordre.prises.reduce((s, prise) => s + prise.volume, 0) : 0;
    return { ...etat, sorti: etat.sorti + sorti, lots: lots.filter((l) => l.volume > 0) };
  }

  return {
    nom: 'stocks',
    rythme: 'jour',
    etape: 'transport_et_stocks',
    etatInitial: stocksDeDepart,
    agir: (etat, contexte) => remettreLeStock(livrer(degrader(suivreLAttente(proposerALIndustrie(etat as EtatDesStocks, contexte), contexte), contexte), contexte), contexte),
    // Le contenu a été lu à la réception (lireCommandeDeTransfert).
    appliquerCommande(recu, commandeRecue: CommandeDatee, contexte) {
      const etat = recu as EtatDesStocks;
      const commande = commandeRecue as unknown as CommandeDeTransfert;
      if (refusDeTransfert(commande, contexte.lire, monde(), etat) === null) return transferer(etat, commande, monde());
      annoncer(contexte, { unite: null, scierie: commande.de, nom: 'commande_sans_effet' });
      return etat;
    },
    executerOrdre: (etat, ordre: Ordre, contexte) => executer(etat as EtatDesStocks, ordre as unknown as OrdreDesStocks, contexte),
  };
}
