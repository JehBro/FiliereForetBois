// Le carnet de commandes des scieries du joueur (D-0338, U-0140), tenu avec le sciage : des clients du
// dehors proposent chaque semaine des commandes fermes, à livrer à une date promise.
//
// Les sciages d'une commande acceptée attendent au stock de sciages. Le reste part au comptant, un peu moins cher,
// ou attend une commande si le joueur le demande (D-0338 P3, D-0344).

import type { Centimes } from '../argent/argent';
import { peutServirLaCommande } from '../marche/certification';
import type { FamilleDeSciage } from '../marche/prix-des-produits';
import { lireNombre, type Parametres } from '../parametres';
import { accepterCeQueLaScieriePeutTenir, echeanceDUneCommande, entreeAuStockDeSciages, facteurDeReputation, prixAuComptant, prixDUneCommande, volumeProposeEnCommandes } from '../scierie/carnet';
import type { LireModule } from './commandes-de-foret';
import { estSaisie, scieriesDuJoueur } from './exploitants';
import type { Monde } from './monde';
import type { EtatDesScieries } from './sciage';
import type { QualiteSciable } from './valeurs';

export interface CommandeDeSciages {
  id: number;
  famille: FamilleDeSciage;
  essence: string;
  // Son client n'accepte que du certifié (U-0138).
  certifie: boolean;
  volumeM3: number;
  prixM3: Centimes;
  proposeeLe: number;
  echeance: number;
  // Déjà scié et mis de côté pour elle.
  pretM3: number;
}

export interface EtatDuCarnet {
  prochaine: number;
  // Elles tiennent jusqu'aux propositions de la semaine suivante.
  propositions: CommandeDeSciages[];
  acceptees: CommandeDeSciages[];
  // Jours des commandes non tenues.
  retards: number[];
  // Sciages de la semaine en cours et de la précédente, en m³.
  enCours: ProductionDeSciages;
  semainePassee: ProductionDeSciages;
  // Sciages en stock sans commande, en m³.
  stock: ProductionDeSciages;
  // Au séchoir ou à l'air, du premier entré au dernier (D-0352 P4).
  enSechage: LotEnSechage[];
  reglages: ReglagesDuCarnet;
  // Ce qui n'a pas rempli une commande entière compte pour la semaine d'après, par famille, essence et mention.
  reliquatsM3: Record<string, number>;
}
export interface LotEnSechage extends TasDeSciages {
  sortLe: number;
  // Dehors, dans le stock de sciages, et non au séchoir (D-0354 P1).
  aLAir?: true;
}
export interface ReglagesDuCarnet {
  // Chaque semaine, prend les commandes que la scierie peut tenir (D-0344 P3).
  accepterCeQuiTient: boolean;
  // Ce qui n'est pas commandé attend en stock au lieu de partir au comptant (D-0338 P3).
  garderEnStock: boolean;
  // Ce que le séchoir ne prend pas sèche à l'air au lieu de partir vert chez un sécheur (D-0362 P5).
  secherALAir: boolean;
}
// Un tas par essence, qualité et mention.
export type ProductionDeSciages = TasDeSciages[];

export const CARNET_VIDE: EtatDuCarnet = { prochaine: 1, propositions: [], acceptees: [], retards: [], enCours: [], semainePassee: [], stock: [], enSechage: [], reglages: { accepterCeQuiTient: false, garderEnStock: false, secherALAir: false }, reliquatsM3: {} };

export interface ReponseAUneCommande {
  type: 'repondre_a_une_commande';
  scierie: number;
  commande: number;
  accepter: boolean;
}
export interface ReglageDuCarnet extends ReglagesDuCarnet {
  type: 'regler_le_carnet';
  scierie: number;
}
// Ce qui manque à une commande acceptée vient d'un négociant (U-0146).
export interface AchatDeSciages {
  type: 'acheter_des_sciages';
  scierie: number;
  commande: number;
}
export type OrdreDuCarnet = ReponseAUneCommande | ReglageDuCarnet | AchatDeSciages;
export type RefusDeReponse = 'scierie_inconnue' | 'commande_inconnue' | 'tresorerie_insuffisante';

const JOURS_PAR_AN = 365; // constante : année de jeu, D-0183
const MOIS_PAR_AN = 12; // constante : calendrier

// Réduit la demande reçue à ce qui est attendu ; null si elle est illisible.
export function lireOrdreDuCarnet(recu: unknown): OrdreDuCarnet | null {
  const { type, scierie, commande, accepter, accepterCeQuiTient, garderEnStock, secherALAir } = (recu ?? {}) as Record<string, unknown>;
  if (type === 'regler_le_carnet') {
    const lisible = Number.isSafeInteger(scierie) && typeof accepterCeQuiTient === 'boolean' && typeof garderEnStock === 'boolean' && typeof secherALAir === 'boolean';
    return lisible ? { type, scierie: scierie as number, accepterCeQuiTient, garderEnStock, secherALAir } : null;
  }
  if (type === 'acheter_des_sciages') return Number.isSafeInteger(scierie) && Number.isSafeInteger(commande) ? { type, scierie: scierie as number, commande: commande as number } : null;
  if (type !== 'repondre_a_une_commande' || typeof accepter !== 'boolean') return null;
  return Number.isSafeInteger(scierie) && Number.isSafeInteger(commande) ? { type, scierie: scierie as number, commande: commande as number, accepter } : null;
}

export const carnetDe = ({ carnets }: Pick<EtatDesScieries, 'carnets'>, rang: number): EtatDuCarnet => carnets[rang] ?? CARNET_VIDE;

export function refusDeReponse(ordre: OrdreDuCarnet, lire: LireModule, monde: Monde, carnets: EtatDesScieries['carnets']): RefusDeReponse | null {
  const { scierie } = ordre;
  const sienne = scieriesDuJoueur(lire, monde).find((s) => s.rang === scierie);
  if (sienne === undefined || estSaisie(lire, sienne.id)) return 'scierie_inconnue';
  if (ordre.type === 'regler_le_carnet') return null;
  const { propositions, acceptees } = carnetDe({ carnets }, scierie);
  const possibles = ordre.type === 'acheter_des_sciages' ? acceptees.filter((c) => !estPrete(c)) : propositions;
  return possibles.some((c) => c.id === ordre.commande) ? null : 'commande_inconnue';
}

export function obeir(carnet: EtatDuCarnet, ordre: OrdreDuCarnet): EtatDuCarnet {
  if (ordre.type === 'repondre_a_une_commande') return repondre(carnet, ordre);
  if (ordre.type === 'acheter_des_sciages') return { ...carnet, acceptees: carnet.acceptees.map((c) => (c.id === ordre.commande ? { ...c, pretM3: c.volumeM3 } : c)) };
  const { accepterCeQuiTient, garderEnStock, secherALAir } = ordre;
  return { ...carnet, reglages: { accepterCeQuiTient, garderEnStock, secherALAir } };
}

function repondre(carnet: EtatDuCarnet, { commande: id, accepter }: Pick<ReponseAUneCommande, 'commande' | 'accepter'>): EtatDuCarnet {
  const choisie = carnet.propositions.find((c) => c.id === id)!;
  const acceptees = [...carnet.acceptees, choisie].sort((a, b) => a.echeance - b.echeance || a.id - b.id);
  return { ...carnet, propositions: carnet.propositions.filter((c) => c !== choisie), acceptees: accepter ? acceptees : carnet.acceptees };
}

export interface TasDeSciages {
  essence: string;
  qualite: QualiteSciable;
  // Il porte la mention « certifié » (U-0137).
  certifie: boolean;
  volumeM3: number;
}

export function ajouter(sciages: ProductionDeSciages, tas: TasDeSciages): ProductionDeSciages {
  const deja = sciages.findIndex((t) => t.essence === tas.essence && t.qualite === tas.qualite && t.certifie === tas.certifie);
  return deja < 0 ? [...sciages, tas] : sciages.map((t, rang) => (rang === deja ? { ...t, volumeM3: t.volumeM3 + tas.volumeM3 } : t));
}

export const noterLaProduction = (carnet: EtatDuCarnet, tas: TasDeSciages): EtatDuCarnet => ({ ...carnet, enCours: ajouter(carnet.enCours, tas) });

const totalM3 = (tas: { volumeM3: number }[]): number => tas.reduce((s, { volumeM3 }) => s + volumeM3, 0);

export const auSechoirM3 = ({ enSechage }: EtatDuCarnet): number => totalM3(enSechage.filter((l) => !l.aLAir));
export const aLAirM3 = ({ enSechage }: EtatDuCarnet): number => totalM3(enSechage.filter((l) => l.aLAir));

// Tout ce qui occupe le stock de sciages : ce qui est libre, ce qui y sèche, et ce qui est prêt pour une commande.
export const enStockM3 = (carnet: EtatDuCarnet): number => totalM3(carnet.stock) + aLAirM3(carnet) + carnet.acceptees.reduce((s, c) => s + c.pretM3, 0);

// Le séchoir prend ce que ses cellules peuvent encore contenir. Rend ce qui reste dehors, encore vert.
export function mettreAuSechoir(carnet: EtatDuCarnet, tas: TasDeSciages, sortLe: number, capaciteM3: number): { carnet: EtatDuCarnet; entreM3: number } {
  const entreM3 = Math.min(tas.volumeM3, Math.max(0, capaciteM3 - auSechoirM3(carnet)));
  return { carnet: entreM3 === 0 ? carnet : { ...carnet, enSechage: [...carnet.enSechage, { ...tas, volumeM3: entreM3, sortLe }] }, entreM3 };
}

// Ce qui tient encore dans le stock y sèche. Les sciages d'un même jour font un seul tas : il y reste des mois.
export function mettreALAir(carnet: EtatDuCarnet, tas: TasDeSciages, sortLe: number, capaciteM3: number): { carnet: EtatDuCarnet; entreM3: number } {
  const entreM3 = carnet.reglages.secherALAir ? Math.min(tas.volumeM3, Math.max(0, capaciteM3 - enStockM3(carnet))) : 0;
  if (entreM3 === 0) return { carnet, entreM3 };
  const estLeMeme = (l: LotEnSechage) => l.aLAir === true && l.sortLe === sortLe && l.essence === tas.essence && l.qualite === tas.qualite && l.certifie === tas.certifie;
  const dejaLa = carnet.enSechage.find(estLeMeme);
  const lot: LotEnSechage = { ...tas, volumeM3: entreM3 + (dejaLa?.volumeM3 ?? 0), sortLe, aLAir: true };
  return { carnet: { ...carnet, enSechage: [...carnet.enSechage.filter((l) => l !== dejaLa), lot] }, entreM3 };
}

// Range ce qui n'est pas commandé, si le joueur le garde et s'il reste de la place. Rend ce qui
// part au comptant.
export function ranger(carnet: EtatDuCarnet, tas: TasDeSciages, capaciteM3: number): { carnet: EtatDuCarnet; auComptantM3: number } {
  const { volumeM3 } = tas;
  if (!carnet.reglages.garderEnStock) return { carnet, auComptantM3: volumeM3 };
  const auComptantM3 = Math.min(volumeM3, entreeAuStockDeSciages(enStockM3(carnet), volumeM3, capaciteM3).surplusVenduAuComptantM3);
  return { carnet: auComptantM3 === volumeM3 ? carnet : { ...carnet, stock: ajouter(carnet.stock, { ...tas, volumeM3: volumeM3 - auComptantM3 }) }, auComptantM3 };
}

// Les sciages du jour servent d'abord la commande qui presse le plus. Du certifié sert les clients qui
// l'exigent, puis les autres.
export function mettreDeCote(carnet: EtatDuCarnet, famille: FamilleDeSciage, { essence, certifie, volumeM3 }: TasDeSciages): { carnet: EtatDuCarnet; reserveM3: number; valeur: number } {
  let reste = volumeM3;
  let valeur = 0;
  const servir = (acceptees: CommandeDeSciages[], exigeDuCertifie: boolean) => acceptees.map((c) => {
    const manqueM3 = c.famille === famille && c.essence === essence && c.certifie === exigeDuCertifie ? c.volumeM3 - c.pretM3 : 0;
    if (manqueM3 === 0 || reste === 0) return c;
    const pris = Math.min(reste, manqueM3);
    reste -= pris;
    valeur += pris * c.prixM3;
    return { ...c, pretM3: pris === manqueM3 ? c.volumeM3 : c.pretM3 + pris };
  });
  const acceptees = servir(peutServirLaCommande(certifie, true) ? servir(carnet.acceptees, true) : carnet.acceptees, false);
  return { carnet: { ...carnet, acceptees }, reserveM3: volumeM3 - reste, valeur };
}

export const estPrete = ({ volumeM3, pretM3 }: CommandeDeSciages): boolean => pretM3 === volumeM3;

export const cleDuProduit = ({ famille, essence, certifie }: Produit): string => `${famille}:${essence}${certifie ? ':certifie' : ''}`;

export type Produit = Pick<CommandeDeSciages, 'famille' | 'essence' | 'certifie'>;

interface ProduitScie extends Produit {
  volumeM3: number;
  // Moyenne des qualités sciées, au prix du jour.
  prixM3: number;
}

export function creerCarnetDeCommandes(monde: () => Monde, p: Parametres, prixDuJour: (tas: TasDeSciages) => number) {
  const decote = lireNombre(p, 'decote_comptant');
  const part = lireNombre(p, 'part_production_en_commandes');
  const taille = lireNombre(p, 'taille_commande_m3');
  const delai = lireNombre(p, 'delai_commande_semaines');
  const prime = lireNombre(p, 'prime_commande');
  const baisse = lireNombre(p, 'baisse_commandes_par_retard');
  const memoireMois = lireNombre(p, 'duree_memoire_retards_mois');

  // Un produit est une famille d'une essence, certifiée ou non ; il peut mêler deux qualités.
  function produits(production: ProductionDeSciages): ProduitScie[] {
    const parProduit = new Map<string, ProduitScie>();
    for (const tas of production) {
      const { essence, qualite, certifie, volumeM3 } = tas;
      const produit = { famille: monde().essences[essence].scie!.familles[qualite], essence, certifie };
      const cle = cleDuProduit(produit);
      const deja = parProduit.get(cle) ?? { ...produit, volumeM3: 0, prixM3: 0 };
      const ensembleM3 = deja.volumeM3 + volumeM3;
      parProduit.set(cle, { ...deja, volumeM3: ensembleM3, prixM3: (deja.prixM3 * deja.volumeM3 + prixDuJour(tas) * volumeM3) / ensembleM3 });
    }
    return [...parProduit.values()];
  }

  const estDuProduit = ({ famille, essence, certifie }: Produit) => (tas: TasDeSciages): boolean =>
    tas.essence === essence && tas.certifie === certifie && monde().essences[essence].scie!.familles[tas.qualite] === famille;

  const seVendSeche = ({ famille, essence }: Pick<CommandeDeSciages, 'famille' | 'essence'>): boolean => {
    const { familles, seVendSec } = monde().essences[essence].scie!;
    return (Object.keys(familles) as QualiteSciable[]).some((q) => familles[q] === famille && seVendSec[q]);
  };

  // Produit par produit : du chêne ne livre pas une commande de sapin.
  function peutTenir(carnet: EtatDuCarnet, commande: CommandeDeSciages, grumes: ProductionDeSciages): boolean {
    const duProduit = estDuProduit(commande);
    const memes = carnet.acceptees.filter((c) => cleDuProduit(c) === cleDuProduit(commande));
    const enStock = totalM3(carnet.stock.filter(duProduit)) + memes.reduce((s, c) => s + c.pretM3, 0);
    const deLaLigneM3 = totalM3(grumes.filter(duProduit));
    if (!seVendSeche(commande)) return accepterCeQueLaScieriePeutTenir(totalM3(memes), { volumeM3: commande.volumeM3, sorte: 'vert' }, deLaLigneM3, { vertM3: enStock, secM3: 0 });
    const secsATempsM3 = totalM3(carnet.enSechage.filter((l) => l.sortLe <= commande.echeance).filter(duProduit));
    const sechagePossibleAvantLaLivraison = commande.proposeeLe + monde().essences[commande.essence].scie!.sechage.cycleJours <= commande.echeance;
    return accepterCeQueLaScieriePeutTenir(totalM3(memes), { volumeM3: commande.volumeM3, sorte: 'sec', sechagePossibleAvantLaLivraison }, deLaLigneM3, { vertM3: 0, secM3: enStock + secsATempsM3 });
  }

  const commande = (id: number, { prixM3, ...produit }: Produit & { prixM3: number }, jour: number): CommandeDeSciages =>
    ({ id, ...produit, volumeM3: taille, prixM3: prixDUneCommande(Math.round(prixM3), prime), proposeeLe: jour, echeance: echeanceDUneCommande(jour, delai), pretM3: 0 });

  return {
    // D-0216 P2 : des commandes déjà fermes, réparties sur `mois` mois, au délai ordinaire.
    carnetDejaPlein(production: ProductionDeSciages, mois: number, jour: number): EtatDuCarnet {
      const acceptees = produits(production).flatMap(({ famille, essence, certifie, prixM3, volumeM3 }) => {
        const nombre = Math.round(volumeM3 / taille);
        const pas = (mois * JOURS_PAR_AN) / MOIS_PAR_AN / nombre;
        return Array.from({ length: nombre }, (_, n) => commande(0, { famille, essence, certifie, prixM3 }, jour + Math.floor(n * pas)));
      }).sort((a, b) => a.echeance - b.echeance).map((c, rang) => ({ ...c, id: rang + 1 }));
      return { ...CARNET_VIDE, prochaine: acceptees.length + 1, acceptees };
    },

    // Les commandes acceptées prennent d'abord ce qui attend en stock et ce qui a fini de sécher.
    // Le reste se range si le joueur le garde et s'il y a de la place, ou part au comptant.
    servirDepuisLeStock(depart: EtatDuCarnet, jour: number, capaciteM3: number): { carnet: EtatDuCarnet; valeur: number; auComptant: TasDeSciages[] } {
      let carnet: EtatDuCarnet = { ...depart, stock: [], enSechage: depart.enSechage.filter((l) => l.sortLe > jour) };
      let valeur = 0;
      const sortis = depart.enSechage.filter((l) => l.sortLe <= jour);
      const auComptant: TasDeSciages[] = [];
      for (const { essence, qualite, certifie, volumeM3 } of [...depart.stock, ...sortis]) {
        const mis = mettreDeCote(carnet, monde().essences[essence].scie!.familles[qualite], { essence, qualite, certifie, volumeM3 });
        carnet = mis.carnet;
        valeur += mis.valeur;
        if (mis.reserveM3 === volumeM3) continue;
        const range = ranger(carnet, { essence, qualite, certifie, volumeM3: volumeM3 - mis.reserveM3 }, capaciteM3);
        ({ carnet } = range);
        if (range.auComptantM3 > 0) auComptant.push({ essence, qualite, certifie, volumeM3: range.auComptantM3 });
      }
      return { carnet, valeur, auComptant };
    },

    // Le stock libre et ce qui sèche, à ce qu'ils rapporteraient au comptant aujourd'hui.
    valeurDuStock: ({ stock, enSechage }: EtatDuCarnet): Centimes =>
      [...stock, ...enSechage].reduce((s, tas) => s + Math.round(tas.volumeM3 * prixAuComptant(prixDuJour(tas), decote)), 0),

    // `grumes` : ce que donnera, une fois scié, le bois déjà sur le parc (D-0354 P3).
    appliquerLaConsigne: (carnet: EtatDuCarnet, grumes: ProductionDeSciages): EtatDuCarnet =>
      (carnet.reglages.accepterCeQuiTient ? carnet.propositions.reduce((suivant, c) => (peutTenir(suivant, c, grumes) ? repondre(suivant, { commande: c.id, accepter: true }) : suivant), carnet) : carnet),

    // Le premier jour de la semaine : les propositions suivent ce que la scierie a scié la semaine passée.
    nouvelleSemaine(carnet: EtatDuCarnet, jour: number): EtatDuCarnet {
      const { enCours: semainePassee, retards } = carnet;
      const agesMois = retards.map((r) => ((jour - r) * MOIS_PAR_AN) / JOURS_PAR_AN);
      const reputation = facteurDeReputation(agesMois, baisse, memoireMois);
      const reliquatsM3: Record<string, number> = {};
      const propositions: CommandeDeSciages[] = [];
      let { prochaine } = carnet;
      for (const { famille, essence, certifie, volumeM3, prixM3 } of produits(semainePassee)) {
        const cle = cleDuProduit({ famille, essence, certifie });
        const proposeM3 = volumeProposeEnCommandes(volumeM3, part, reputation) + (carnet.reliquatsM3[cle] ?? 0);
        const nombre = Math.floor(proposeM3 / taille);
        reliquatsM3[cle] = proposeM3 - nombre * taille;
        for (let n = 0; n < nombre; n++) {
          propositions.push(commande(prochaine, { famille, essence, certifie, prixM3 }, jour));
          prochaine += 1;
        }
      }
      return { ...carnet, prochaine, propositions, enCours: [], semainePassee, reliquatsM3: { ...carnet.reliquatsM3, ...reliquatsM3 }, retards: retards.filter((_, rang) => agesMois[rang] <= memoireMois) };
    },
  };
}
