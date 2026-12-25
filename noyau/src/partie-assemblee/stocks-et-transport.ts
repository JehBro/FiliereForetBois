// Module « stocks » : le bois rond du bord de route au parc des scieries.
//
// D-0215 J2 : les arrivées du jour, puis la dégradation, puis les camions. D-0014, D-0242
// P3 : flotte limitée selon le jour de la semaine ; D-0037 C4 : les plus anciens d'abord.

import { appliquerTaux, depuisEuros, tauxEnDixMilliemes, type Centimes } from '../argent/argent';
import { depuisM3, versM3, type Volume } from '../foret/grandeurs';
import type { ContexteDePas, ModuleDuNoyau, Ordre } from '../ordonnanceur/ordonnanceur';
import { lireNombre, lireTable, type Parametres } from '../parametres';
import { parametresDeDegradation } from '../supply/degradation';
import { degraderUnJour, type ClasseQualite, type LotEnStock, type ParametresDegradation } from '../supply/stocks';
import { enRalentissement } from '../recolte/hiver';
import type { NiveauDeDesserte } from '../recolte/valeurs';
import { camionsDuJour, choisirLesEnlevements, enlevementParGrumierPossible, voyagesParJour, type AccesDuCamion } from '../supply/transport';
import type { EtatDesAleas } from './aleas-de-la-partie';
import { creerDepartDuBassin } from '../bots/depart-du-bassin';
import { jourDeLaSemaine, positionDansLAnnee } from '../temps/calendrier';
import { exploitantDe, scieriesOuvertes } from './exploitants';
import { creerJourneeDeLaFlotte, MODULE_DE_LA_FLOTTE, type Course } from './flotte-du-joueur';
import { coutDuTrajet, enKm, profilHebdomadaire, type Monde, type Scierie } from './monde';
import { EXTERIEUR, payer, tirage } from './ordres';
import { MILIEU_DE_LA_PLAGE } from './valeur-des-forets';

export interface LotDeBois extends LotEnStock {
  proprietaire: string;
  unite: number;
  // Ce qu'il a coûté jusqu'ici à la scierie, par m³.
  coutM3?: Centimes;
  // Acheté hors du bassin (D-0321 P2) ; son unité ne dit alors rien.
  venuDehors?: true;
}

export interface EtatDesStocks {
  prochainLot: number;
  lots: LotDeBois[];
  stockInitial: Volume;
  // Bois trop dégradé pour servir, depuis le début de la partie.
  perdu: Volume;
  // Bois parti du bassin avec le vendeur d'une scierie, ou volé.
  sorti: Volume;
  // Bois rond venu d'ailleurs depuis le début de la partie.
  entre: Volume;
  // Livré aujourd'hui à la scierie du joueur.
  recuParLeJoueur: Volume;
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
}

export type OrdreDesStocks =
  | { type: 'deposer_au_bord_de_route'; arrivages: Arrivage[] }
  | { type: 'livrer_de_l_exterieur'; scierie: number; arrivages: Omit<Arrivage, 'unite'>[] }
  | { type: 'scier'; prises: { lot: number; volume: Volume }[] }
  | { type: 'ceder_le_parc'; de: string; vers: string }
  // Un joueur exploitant vend son bois au bord de la route (D-0326 P4).
  | { type: 'vendre'; lot: number; vers: string; coutM3: Centimes }
  | { type: 'retirer'; lots: number[] }
  // D-0238 V3 : de quoi remplir un camion, au plus, dans chaque lot.
  | { type: 'voler'; lots: number[] };

const HORS_DU_BASSIN = -1; // constante : rang d'une unité qui n'existe pas
const ACCES: Record<NiveauDeDesserte, AccesDuCamion> = { route_empierree: 'route_empierree', piste: 'piste', sans_desserte: 'aucune' };
const SANS_DEGAT = { installe: false, intensite: 0, vitesse: 0 };

export function lotsDuParc(etat: EtatDesStocks, exploitant: string): LotDeBois[] {
  return etat.lots
    .filter((l) => l.proprietaire === exploitant && l.emplacement.type === 'stock_entree')
    .sort((a, b) => a.jourAbattage - b.jourAbattage || a.id - b.id);
}

export function degradationDuMonde(monde: Monde, p: Parametres): ParametresDegradation {
  return parametresDeDegradation(p, Object.fromEntries(Object.entries(monde.essences).map(([e, v]) => [e, v.correspondance.degradation])));
}

export function creerStocks(monde: () => Monde, p: Parametres): ModuleDuNoyau {
  let lois: ParametresDegradation | undefined;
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
    const joursDeStock = lireNombre(p, 'stock_depart_scierie_jours');
    const prixSurPied = lireTable(p, 'prix_reference_sur_pied');
    const coutAuBordDeLaRoute = (essence: string, unite: number): Centimes => {
      const { terrain, desserte } = monde().unites[unite];
      return depuisEuros(prixSurPied[monde().essences[essence].scie!.prixSurPied] + monde().recolte.coutAbattageDebardageM3(terrain, MILIEU_DE_LA_PLAGE, desserte));
    };
    for (const scierie of monde().scieries) {
      const { parcM3 } = creerDepartDuBassin(p).stockDeDepartDeLaScierie(versM3(scierie.consommationJour), versM3(scierie.capaciteParc));
      const proches = scierie.distancesM.map((metres, unite) => ({ metres, unite })).sort((a, b) => a.metres - b.metres || a.unite - b.unite);
      const essences = Object.keys(monde().essences).filter((e) => {
        const { scie, groupe } = monde().essences[e];
        return scie !== undefined && (scierie.ligne !== 'grande_canter' || groupe === 'resineux');
      });
      let auParc = 0;
      for (let jour = 0; jour < joursDeStock; jour++) {
        const essence = essences[jour % essences.length];
        const { unite } = proches[jour % proches.length];
        const lot = nouveauLot(lots.length + 1, { proprietaire: scierie.id, unite, essence, volume: scierie.consommationJour, qualite: 'Q2', coutM3: coutAuBordDeLaRoute(essence, unite) }, jourDeDepart - jour);
        const tientAuParc = auParc + lot.volume <= depuisM3(parcM3);
        if (tientAuParc) auParc += lot.volume;
        lots.push(tientAuParc ? { ...lot, emplacement: { type: 'stock_entree', scierie: scierie.rang } } : lot);
      }
    }
    return { prochainLot: lots.length + 1, lots, stockInitial: lots.reduce((s, l) => s + l.volume, 0), perdu: 0, sorti: 0, entre: 0, recuParLeJoueur: 0 };
  }

  function degrader(etat: EtatDesStocks, contexte: ContexteDePas): EtatDesStocks {
    const mois = positionDansLAnnee(contexte.jourDeJeu).mois - 1;
    const { lots } = degraderUnJour({ lots: etat.lots, depots: [], arrosages: [] }, contexte.jourDeJeu, mois, degradation(), tirage(contexte));
    const suivants = lots as LotDeBois[];
    const rebut = suivants.filter((l) => l.qualite === 'rebut').reduce((s, l) => s + l.volume, 0);
    return { ...etat, lots: suivants.filter((l) => l.qualite !== 'rebut'), perdu: etat.perdu + rebut };
  }

  // D-0314 P6 : qui vend ou ferme sa scierie part avec son bois, celui du parc comme celui qui arrive encore
  // de ses coupes. Il le revend hors du bassin. Le joueur, lui, garde ce qui est au bord de la route (D-0326 P4).
  function sortirLeBoisSansScierie(etat: EtatDesStocks, exploitants: Set<string>): EtatDesStocks {
    const reste = (l: LotDeBois) => exploitants.has(l.proprietaire) || (l.proprietaire === monde().joueur && l.emplacement.type === 'bord_de_route');
    const partent = etat.lots.filter((l) => !reste(l));
    if (partent.length === 0) return etat;
    return { ...etat, lots: etat.lots.filter(reste), sorti: etat.sorti + partent.reduce((s, l) => s + l.volume, 0) };
  }

  let flotte: ReturnType<typeof creerJourneeDeLaFlotte> | undefined;

  // Un lot part avec les camions du joueur ou avec ceux du transporteur du bassin. Le tarif est le même :
  // un client va chez qui a la plus grande part de camions libres. Le joueur se sert d'abord des siens.
  function livrer(tous: EtatDesStocks, contexte: ContexteDePas): EtatDesStocks {
    const scieries = new Map(scieriesOuvertes(contexte.lire, monde()).map((s) => [exploitantDe(contexte.lire, monde(), s), s]));
    const etat = sortirLeBoisSansScierie(tous, new Set(scieries.keys()));
    const { joueur } = monde();
    const flotteDuJoueur = (flotte ??= creerJourneeDeLaFlotte(monde, p))(contexte.lire, contexte.jourDeJeu);
    const camionsLeMatin = camionsDuJour(jourDeLaSemaine(contexte.jourDeJeu, p), { camionsParJour: monde().camionsParJour, profilHebdomadaire: profilHebdomadaire(p) });
    let camions = camionsLeMatin;
    const place = new Map([...scieries].map(([exploitant, s]) => [exploitant, s.capaciteParc - lotsDuParc(etat, exploitant).reduce((v, l) => v + l.volume, 0)]));
    const parId = new Map(etat.lots.map((l) => [l.id, l]));
    const attente = etat.lots
      .filter((l) => l.emplacement.type === 'bord_de_route' && scieries.has(l.proprietaire))
      .map((l) => ({ id: l.id, jourAbattage: l.jourAbattage, distanceKm: 0 }));
    const humide = monde().recolte.estEnPeriodeHumide(enRalentissement(contexte.jourDeJeu, contexte.lire<EtatDesAleas>('aleas').hiver));
    const factures = new Map<string, Centimes>();
    let recuParLeJoueur = 0;
    for (const id of choisirLesEnlevements(attente, 'plus_anciens', attente.length)) {
      if (camions <= 0 && flotteDuJoueur.partLibre() === 0) break;
      const lot = parId.get(id)!;
      const { proprietaire } = lot;
      const scierie = scieries.get(proprietaire)!;
      // D-0330 P1 : une piste ou un terrain sans desserte ne porte pas un grumier quand le sol est mouillé.
      if (!enlevementParGrumierPossible(ACCES[monde().unites[lot.unite].desserte], humide)) continue;
      const voyages = Math.ceil(versM3(lot.volume) / monde().essences[lot.essence].chargeCamionM3);
      const toursParJour = voyagesParJour(enKm(scierie.distancesM[lot.unite]), monde().journeeDeCamion);
      const tarifDuVoyage = coutDuTrajet(monde(), scierie.distancesM[lot.unite]);
      const joursDeCamion = voyages / toursParJour;
      // Un lot voyage entier (A-0003) : il attend s'il manque de la place ou des camions.
      if (lot.volume > place.get(proprietaire)!) continue;
      const aTransporter = { client: proprietaire, voyages, toursParJour, tarifDuVoyage };
      const parLeService = joursDeCamion <= camions && !(proprietaire === joueur && flotteDuJoueur.attendSesCamions(aTransporter));
      const chezLeJoueur = proprietaire === joueur || !parLeService || flotteDuJoueur.partLibre() > camions / camionsLeMatin;
      const courses = chezLeJoueur ? flotteDuJoueur.prendre(aTransporter) : null;
      if (courses === null && !parLeService) continue;
      if (courses === null) camions -= joursDeCamion;
      place.set(proprietaire, place.get(proprietaire)! - lot.volume);
      const aSesFrais = courses !== null && proprietaire === joueur;
      const montant = aSesFrais ? courses.reduce((s, c) => s + c.cout, 0) : voyages * tarifDuVoyage;
      const cout = lot.coutM3 === undefined ? {} : { coutM3: lot.coutM3 + Math.round(montant / versM3(lot.volume)) };
      if (proprietaire === joueur) recuParLeJoueur += lot.volume;
      parId.set(id, { ...lot, ...cout, emplacement: { type: 'stock_entree', scierie: scierie.rang } });
      if (courses === null) factures.set(proprietaire, (factures.get(proprietaire) ?? 0) + montant);
    }
    for (const [exploitant, montant] of factures) {
      payer(contexte, { de: exploitant, vers: monde().transporteur, montant, motif: { poste: 'transport' } });
      // Carburant, conducteur et péages (part variable du tarif, D-0259).
      payer(contexte, { de: monde().transporteur, vers: EXTERIEUR, montant: appliquerTaux(montant, tauxEnDixMilliemes(lireNombre(p, 'part_variable_camion_propre'))) });
    }
    payerLesCourses(flotteDuJoueur.courses, contexte);
    return { ...etat, recuParLeJoueur, lots: [...parId.values()] };
  }

  // Le client paie au tarif du service (U-0047) ; les frais de route sont au joueur (D-0259).
  function payerLesCourses(courses: Course[], contexte: ContexteDePas): void {
    if (courses.length === 0) return;
    const { joueur } = monde();
    for (const { client, recette } of courses) payer(contexte, { de: client, vers: joueur, montant: recette, motif: { poste: 'vente_de_voyages' } });
    payer(contexte, { de: joueur, vers: EXTERIEUR, montant: courses.reduce((s, c) => s + c.cout, 0), motif: { poste: 'frais_des_camions' } });
    contexte.ordonner(MODULE_DE_LA_FLOTTE, { type: 'rouler', courses });
  }

  function executer(etat: EtatDesStocks, ordre: OrdreDesStocks, contexte: ContexteDePas): EtatDesStocks {
    if (ordre.type === 'deposer_au_bord_de_route') {
      const nouveaux = ordre.arrivages.map((a, i) => lotArrive(etat.prochainLot + i, a, contexte));
      return { ...etat, prochainLot: etat.prochainLot + nouveaux.length, lots: [...etat.lots, ...nouveaux] };
    }
    // Le camion vient de loin et va droit au parc ; la flotte du bassin n'y est pour rien.
    if (ordre.type === 'livrer_de_l_exterieur') {
      const lots = ordre.arrivages.map((arrivage, i): LotDeBois => ({
        ...nouveauLot(etat.prochainLot + i, { ...arrivage, unite: HORS_DU_BASSIN }, contexte.jourDeJeu), emplacement: { type: 'stock_entree', scierie: ordre.scierie }, venuDehors: true,
      }));
      return { ...etat, prochainLot: etat.prochainLot + lots.length, lots: [...etat.lots, ...lots], entre: etat.entre + lots.reduce((s, l) => s + l.volume, 0) };
    }
    if (ordre.type === 'ceder_le_parc') {
      return { ...etat, lots: etat.lots.map((l) => (l.proprietaire === ordre.de && l.emplacement.type === 'stock_entree' ? { ...l, proprietaire: ordre.vers } : l)) };
    }
    if (ordre.type === 'vendre') return { ...etat, lots: etat.lots.map((l) => (l.id === ordre.lot ? { ...l, proprietaire: ordre.vers, coutM3: ordre.coutM3 } : l)) };
    if (ordre.type === 'retirer') return { ...etat, lots: etat.lots.filter((l) => !ordre.lots.includes(l.id)) };
    if (ordre.type === 'voler') {
      const vises = new Set(ordre.lots);
      const vole = (l: LotDeBois) => (vises.has(l.id) ? Math.min(l.volume, depuisM3(monde().essences[l.essence].chargeCamionM3)) : 0);
      const sorti = etat.sorti + etat.lots.reduce((s, l) => s + vole(l), 0);
      return { ...etat, sorti, lots: etat.lots.map((l) => (vises.has(l.id) ? { ...l, volume: l.volume - vole(l) } : l)).filter((l) => l.volume > 0) };
    }
    const pris = new Map(ordre.prises.map((prise) => [prise.lot, prise.volume]));
    const lots = etat.lots.map((l) => ({ ...l, volume: l.volume - (pris.get(l.id) ?? 0) }));
    if (lots.some((l) => l.volume < 0)) throw new RangeError('scierie : prise supérieure au volume du lot');
    return { ...etat, lots: lots.filter((l) => l.volume > 0) };
  }

  return {
    nom: 'stocks',
    rythme: 'jour',
    etape: 'transport_et_stocks',
    etatInitial: stocksDeDepart,
    agir: (etat, contexte) => livrer(degrader(etat as EtatDesStocks, contexte), contexte),
    executerOrdre: (etat, ordre: Ordre, contexte) => executer(etat as EtatDesStocks, ordre as unknown as OrdreDesStocks, contexte),
  };
}
