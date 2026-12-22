// La fonction d'ensemble d'une scierie bot (D-0184, I-0061 §2 à §5 et §11).
//
// Elle ne lit que la vue de l'acteur (R1), rend des commandes du même type que celles
// d'un joueur, et assemble les règles déjà testées une à une :
// - limite par lot, sur ses comptes de sciage et l'urgence de son stock (B2) ;
// - en séance, offre sous pli P0 + (L − P0)(n − 1)/n, lots par marge espérée dans la
//   limite du disponible (I-0061 §5, §11) ;
// - au gré à gré, réponse du moule commun : accord, contre-proposition au prix du
//   moment, ou refus au-delà de la limite (S-0238) ;
// - sous le plancher de trésorerie, plus d'achat tant que le stock ne menace pas l'arrêt.

import { auCentime, borner, espoir, repondre, type Reponse, type Tirage } from './moule';
import {
  coutArretEvite,
  limiteProprietaire,
  limiteScierie,
  limiteTransporteur,
  urgenceETF,
  urgenceProprietaire,
  urgenceStock,
  valeurDUsage,
  type ComptesDeSciage,
  type Couverture,
} from './limites';
import { choisirLots, offreSousPli, prixDeRetrait, type LotCandidat } from './seance';
import { disponible, peutAcheter } from './comptes';

export interface LotVu {
  lot: number;
  volumeEstimeM3: number;
  surPied: boolean;
  transportM3: number;
  exploitationM3: number;
}

export interface LotVuEnSeance extends LotVu {
  plancherObserveM3: number;
  concurrentsAttendus: number;
}

export interface PropositionRecue extends LotVu {
  negociation: number;
  prixM3: number;
}

export interface VueDeScierie {
  acteur: number;
  jour: number;
  tresorerie: number;
  plancherTresorerie: number;
  engagementsReserves: number;
  caractere: number;
  couverture: Couverture;
  sciage: Pick<ComptesDeSciage, 'rendementSciage' | 'prixSciagesM3' | 'valeurConnexesM3' | 'coutSciageM3'>;
  fraisFixesJour: number;
  indiceGrumesM3: number | null;
  prixDeDepartM3: number;
  lotsEnSeance: LotVuEnSeance[];
  propositionsRecues: PropositionRecue[];
}

export interface RegleDeScierie {
  margeCibleM3: number;
  joursStockCible: number;
  ecartEspoir: number;
}

export type CommandeDeJoueur =
  | { type: 'offre_sous_pli'; acteur: number; lot: number; prixM3: number }
  | { type: 'repondre_gre_a_gre'; acteur: number; negociation: number; reponse: Reponse }
  | { type: 'mettre_en_vente'; acteur: number; lot: number; prixDeRetraitM3: number };

export interface LotDuProprietaire {
  lot: number;
  estimationM3: number;
  pourLaSeance: boolean;
}

export interface OffreAuProprietaire {
  negociation: number;
  lot: number;
  prixM3: number;
}

export interface VueDeProprietaire {
  acteur: number;
  jour: number;
  caractere: number;
  besoinArgent: number;
  boisMenace: boolean;
  degradation: number;
  indiceM3: number | null;
  prixDeDepartM3: number;
  lots: LotDuProprietaire[];
  offresRecues: OffreAuProprietaire[];
}

export interface VueDAcheteurIndustriel {
  acteur: number;
  jour: number;
  tresorerie: number;
  plancherTresorerie: number;
  engagementsReserves: number;
  caractere: number;
  couverture: Couverture;
  valeurUsageM3: number;
  fraisFixesJour: number;
  indiceM3: number | null;
  prixDeDepartM3: number;
  lotsEnSeance: LotVuEnSeance[];
  propositionsRecues: PropositionRecue[];
}

export interface DemandeDePrestation {
  negociation: number;
  client: number;
  prixPropose: number;
  distanceKm?: number;
  volumeM3?: number;
}

export interface VueDeTransporteur {
  acteur: number;
  jour: number;
  caractere: number;
  coutFixeVoyage: number;
  coutKm: number;
  camions: number;
  camionsLibres: number;
  annulationsParClient: Record<number, number>;
  indiceVoyage: number | null;
  prixDeDepartVoyage: number;
  demandes: DemandeDePrestation[];
}

export interface VueDETF {
  acteur: number;
  jour: number;
  caractere: number;
  limiteM3: number;
  fileDAttente: number;
  fileCible: number;
  indiceM3: number | null;
  prixDeDepartM3: number;
  demandes: DemandeDePrestation[];
}

export interface RegleDeProprietaire {
  remiseMax: number;
  ecartEspoir: number;
}

// Le caractère est déjà tiré à la création du bot et figure dans sa vue : cette
// fonction ne tire rien, le tirage est réservé aux règles qui en auront besoin.
export function scierie(vue: VueDeScierie, regle: RegleDeScierie, _tirage: Tirage): CommandeDeJoueur[] {
  const urgence = urgenceStock(regle.joursStockCible, vue.couverture);
  const arretEvite = coutArretEvite(vue.fraisFixesJour, vue.couverture.consommationJourM3);
  const limiteDuLot = (lot: LotVu) =>
    limiteScierie(valeurDUsage({ ...vue.sciage, ...lot }), regle.margeCibleM3, arretEvite, urgence);
  return acheter({ ...vue, indiceM3: vue.indiceGrumesM3 }, regle, limiteDuLot, urgence);
}

// Ce que les acheteurs de bois rond (scierie, industrie, énergie) lisent pour acheter.
type VueDAcheteur = Pick<
  VueDeScierie,
  'acteur' | 'tresorerie' | 'plancherTresorerie' | 'engagementsReserves' | 'caractere' | 'prixDeDepartM3' | 'lotsEnSeance' | 'propositionsRecues'
> & { indiceM3: number | null };

function acheter(vue: VueDAcheteur, regle: RegleDeScierie, limiteDuLot: (lot: LotVu) => number, urgence: number): CommandeDeJoueur[] {
  const achatPermis = peutAcheter(vue.tresorerie, vue.plancherTresorerie, urgence);
  return [...offresEnSeance(vue, limiteDuLot, achatPermis), ...reponsesAuGreAGre(vue, regle, limiteDuLot, urgence, achatPermis)];
}

function offresEnSeance(vue: VueDAcheteur, limiteDuLot: (lot: LotVu) => number, achatPermis: boolean): CommandeDeJoueur[] {
  if (!achatPermis) return [];
  const offresAuM3 = new Map<number, number>();
  const candidats: LotCandidat[] = [];
  for (const lot of vue.lotsEnSeance) {
    const limite = limiteDuLot(lot);
    const offre = offreSousPli(limite, lot.plancherObserveM3, lot.concurrentsAttendus);
    if (offre === null) continue;
    offresAuM3.set(lot.lot, offre);
    // Montants du lot entier : le disponible se compare à ce qu'on paierait.
    candidats.push({ lot: lot.lot, limite: auCentime(limite * lot.volumeEstimeM3), offre: auCentime(offre * lot.volumeEstimeM3) });
  }
  const choisis = choisirLots(candidats, disponible(vue.tresorerie, vue.plancherTresorerie, vue.engagementsReserves));
  return choisis.map((lot) => ({ type: 'offre_sous_pli', acteur: vue.acteur, lot, prixM3: offresAuM3.get(lot)! }));
}

// Sous le plancher, sans urgence d'arrêt, le bot refuse toute proposition.
function reponsesAuGreAGre(
  vue: VueDAcheteur,
  regle: RegleDeScierie,
  limiteDuLot: (lot: LotVu) => number,
  urgence: number,
  achatPermis: boolean,
): CommandeDeJoueur[] {
  const espoirAuM3 = espoir('acheteur', vue.indiceM3, vue.prixDeDepartM3, regle.ecartEspoir);
  return vue.propositionsRecues.map((p) => {
    const position = { espoir: espoirAuM3, limite: limiteDuLot(p), urgence, caractere: vue.caractere };
    const reponse: Reponse = achatPermis ? repondre('acheteur', position, p.prixM3) : { action: 'refuse' };
    return { type: 'repondre_gre_a_gre', acteur: vue.acteur, negociation: p.negociation, reponse };
  });
}

// Propriétaire bot (I-0061 §3 B1, §5) : limite = estimation baissée selon son urgence ;
// les lots de la séance partent en vente publique avec un prix de retrait caché égal à
// cette limite ; chaque offre reçue a sa réponse du moule commun. Une offre sur un lot
// qu'il ne possède pas est refusée.
export function proprietaire(vue: VueDeProprietaire, regle: RegleDeProprietaire, _tirage: Tirage): CommandeDeJoueur[] {
  const urgence = urgenceProprietaire({ besoinArgent: vue.besoinArgent, boisMenace: vue.boisMenace, degradation: vue.degradation });
  const limites = new Map(vue.lots.map((l) => [l.lot, limiteProprietaire(l.estimationM3, regle.remiseMax, urgence)]));
  const ventes: CommandeDeJoueur[] = vue.lots
    .filter((l) => l.pourLaSeance)
    .map((l) => ({ type: 'mettre_en_vente', acteur: vue.acteur, lot: l.lot, prixDeRetraitM3: prixDeRetrait(limites.get(l.lot)!) }));
  const espoirAuM3 = espoir('vendeur', vue.indiceM3, vue.prixDeDepartM3, regle.ecartEspoir);
  const reponses: CommandeDeJoueur[] = vue.offresRecues.map((o) => {
    const limite = limites.get(o.lot);
    const reponse: Reponse =
      limite === undefined
        ? { action: 'refuse' }
        : repondre('vendeur', { espoir: espoirAuM3, limite, urgence, caractere: vue.caractere }, o.prixM3);
    return { type: 'repondre_gre_a_gre', acteur: vue.acteur, negociation: o.negociation, reponse };
  });
  return [...ventes, ...reponses];
}

// B5 : acheteur de bois d'industrie ou d'énergie. Même forme que la scierie, mais sa
// valeur d'usage (`valeur_usage_bi`) est donnée telle quelle, sans comptes de sciage.
export function acheteurIndustriel(vue: VueDAcheteurIndustriel, regle: RegleDeScierie, _tirage: Tirage): CommandeDeJoueur[] {
  const urgence = urgenceStock(regle.joursStockCible, vue.couverture);
  const arretEvite = coutArretEvite(vue.fraisFixesJour, vue.couverture.consommationJourM3);
  const limite = limiteScierie(vue.valeurUsageM3, regle.margeCibleM3, arretEvite, urgence);
  return acheter(vue, regle, () => limite, urgence);
}

// B6 : transporteur externe. Limite = coût de revient du voyage plus sa marge minimale ;
// urgence = part de sa flotte libre dans les jours qui viennent.
// Non construit : la mémoire de relation (R05-15, I-0061 B6), faute de règle chiffrée
// sur la baisse d'urgence envers un client qui annule (remontée R-12).
export function transporteur(vue: VueDeTransporteur, regle: { margeMin: number; ecartEspoir: number }, _tirage: Tirage): CommandeDeJoueur[] {
  if (!(vue.camions > 0)) throw new RangeError(`flotte refusée : ${vue.camions} camions`);
  const urgence = borner(vue.camionsLibres / vue.camions);
  const espoirDuVoyage = espoir('vendeur', vue.indiceVoyage, vue.prixDeDepartVoyage, regle.ecartEspoir);
  return vue.demandes.map((d) => {
    if (d.distanceKm === undefined) throw new RangeError(`demande ${d.negociation} : distance absente`);
    const limite = limiteTransporteur(vue.coutFixeVoyage, vue.coutKm, d.distanceKm, regle.margeMin);
    const reponse = repondre('vendeur', { espoir: espoirDuVoyage, limite, urgence, caractere: vue.caractere }, d.prixPropose);
    return { type: 'repondre_gre_a_gre', acteur: vue.acteur, negociation: d.negociation, reponse };
  });
}

// B7 : entreprise de travaux forestiers. Une file courte la presse ; une file longue lui
// permet d'être chère et de faire attendre.
export function etf(vue: VueDETF, regle: { ecartEspoir: number }, _tirage: Tirage): CommandeDeJoueur[] {
  const urgence = urgenceETF(vue.fileDAttente, vue.fileCible);
  const espoirAuM3 = espoir('vendeur', vue.indiceM3, vue.prixDeDepartM3, regle.ecartEspoir);
  return vue.demandes.map((d) => ({
    type: 'repondre_gre_a_gre',
    acteur: vue.acteur,
    negociation: d.negociation,
    reponse: repondre('vendeur', { espoir: espoirAuM3, limite: vue.limiteM3, urgence, caractere: vue.caractere }, d.prixPropose),
  }));
}
