// Le carnet de commandes des scieries du joueur (D-0338, U-0140), tenu avec le sciage : des clients du
// dehors proposent chaque semaine des commandes fermes, à livrer à une date promise.
//
// Seuls les sciages d'une commande acceptée attendent au parc ; le reste part au comptant.

import type { Centimes } from '../argent/argent';
import type { FamilleDeSciage } from '../marche/prix-des-produits';
import { lireNombre, lireTable, type Parametres } from '../parametres';
import { echeanceDUneCommande, facteurDeReputation, facteurSaisonnierDeLaDemande, prixDUneCommande, volumeProposeEnCommandes, type SaisonnaliteDeLaDemande } from '../scierie/carnet';
import { positionDansLAnnee } from '../temps/calendrier';
import type { LireModule } from './commandes-de-foret';
import { estSaisie, scieriesDuJoueur } from './exploitants';
import type { Monde } from './monde';
import type { EtatDesScieries } from './sciage';
import type { QualiteSciable } from './valeurs';

export interface CommandeDeSciages {
  id: number;
  famille: FamilleDeSciage;
  essence: string;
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
  // Sciages de la semaine en cours et de la précédente, en m³, par essence et par qualité.
  enCours: ProductionDeSciages;
  semainePassee: ProductionDeSciages;
  // Ce qui n'a pas rempli une commande entière compte pour la semaine d'après, par famille et essence.
  reliquatsM3: Record<string, number>;
}
type ProductionDeSciages = Record<string, Partial<Record<QualiteSciable, number>>>;

export const CARNET_VIDE: EtatDuCarnet = { prochaine: 1, propositions: [], acceptees: [], retards: [], enCours: {}, semainePassee: {}, reliquatsM3: {} };

export interface ReponseAUneCommande {
  type: 'repondre_a_une_commande';
  scierie: number;
  commande: number;
  accepter: boolean;
}
export type RefusDeReponse = 'scierie_inconnue' | 'commande_inconnue';

const JOURS_PAR_AN = 365; // constante : année de jeu, D-0183
const MOIS_PAR_AN = 12; // constante : calendrier

// Réduit la demande reçue à ce qui est attendu ; null si elle est illisible.
export function lireReponseAUneCommande(recu: unknown): ReponseAUneCommande | null {
  const { type, scierie, commande, accepter } = (recu ?? {}) as Record<string, unknown>;
  if (type !== 'repondre_a_une_commande' || typeof accepter !== 'boolean') return null;
  return Number.isSafeInteger(scierie) && Number.isSafeInteger(commande) ? { type, scierie: scierie as number, commande: commande as number, accepter } : null;
}

export const carnetDe = ({ carnets }: Pick<EtatDesScieries, 'carnets'>, rang: number): EtatDuCarnet => carnets[rang] ?? CARNET_VIDE;

export function refusDeReponse({ scierie, commande }: ReponseAUneCommande, lire: LireModule, monde: Monde, carnets: EtatDesScieries['carnets']): RefusDeReponse | null {
  const sienne = scieriesDuJoueur(lire, monde).find((s) => s.rang === scierie);
  if (sienne === undefined || estSaisie(lire, sienne.id)) return 'scierie_inconnue';
  return carnetDe({ carnets }, scierie).propositions.some((c) => c.id === commande) ? null : 'commande_inconnue';
}

export function repondre(carnet: EtatDuCarnet, { commande: id, accepter }: ReponseAUneCommande): EtatDuCarnet {
  const choisie = carnet.propositions.find((c) => c.id === id)!;
  const acceptees = [...carnet.acceptees, choisie].sort((a, b) => a.echeance - b.echeance || a.id - b.id);
  return { ...carnet, propositions: carnet.propositions.filter((c) => c !== choisie), acceptees: accepter ? acceptees : carnet.acceptees };
}

export function noterLaProduction(carnet: EtatDuCarnet, essence: string, qualite: QualiteSciable, volumeM3: number): EtatDuCarnet {
  const deLEssence = carnet.enCours[essence] ?? {};
  return { ...carnet, enCours: { ...carnet.enCours, [essence]: { ...deLEssence, [qualite]: (deLEssence[qualite] ?? 0) + volumeM3 } } };
}

// Les sciages du jour servent d'abord la commande qui presse le plus.
export function mettreDeCote(carnet: EtatDuCarnet, famille: FamilleDeSciage, essence: string, sciagesM3: number): { carnet: EtatDuCarnet; reserveM3: number; valeur: number } {
  let reste = sciagesM3;
  let valeur = 0;
  const acceptees = carnet.acceptees.map((c) => {
    const manqueM3 = c.famille === famille && c.essence === essence ? c.volumeM3 - c.pretM3 : 0;
    if (manqueM3 === 0 || reste === 0) return c;
    const pris = Math.min(reste, manqueM3);
    reste -= pris;
    valeur += pris * c.prixM3;
    return { ...c, pretM3: pris === manqueM3 ? c.volumeM3 : c.pretM3 + pris };
  });
  return { carnet: { ...carnet, acceptees }, reserveM3: sciagesM3 - reste, valeur };
}

export const estPrete = ({ volumeM3, pretM3 }: CommandeDeSciages): boolean => pretM3 === volumeM3;

const cleDuProduit = (famille: string, essence: string): string => `${famille}:${essence}`;

interface ProduitScie {
  famille: FamilleDeSciage;
  essence: string;
  volumeM3: number;
  // Moyenne des qualités sciées, au prix du jour.
  prixM3: number;
}

export function creerCarnetDeCommandes(monde: () => Monde, p: Parametres, prixDuJour: (essence: string, qualite: QualiteSciable) => number) {
  const part = lireNombre(p, 'part_production_en_commandes');
  const taille = lireNombre(p, 'taille_commande_m3');
  const delai = lireNombre(p, 'delai_commande_semaines');
  const prime = lireNombre(p, 'prime_commande');
  const baisse = lireNombre(p, 'baisse_commandes_par_retard');
  const memoireMois = lireNombre(p, 'duree_memoire_retards_mois');
  const saisons = lireTable(p, 'saisonnalite_demande_sciages') as unknown as SaisonnaliteDeLaDemande;

  // Un produit est une famille d'une essence ; il peut mêler deux qualités.
  function produits(production: ProductionDeSciages): ProduitScie[] {
    const parProduit = new Map<string, ProduitScie>();
    for (const [essence, qualites] of Object.entries(production)) {
      for (const [nom, volumeM3] of Object.entries(qualites)) {
        const qualite = nom as QualiteSciable;
        const famille = monde().essences[essence].scie!.familles[qualite];
        const deja = parProduit.get(cleDuProduit(famille, essence)) ?? { famille, essence, volumeM3: 0, prixM3: 0 };
        const totalM3 = deja.volumeM3 + volumeM3;
        parProduit.set(cleDuProduit(famille, essence), { ...deja, volumeM3: totalM3, prixM3: (deja.prixM3 * deja.volumeM3 + prixDuJour(essence, qualite) * volumeM3) / totalM3 });
      }
    }
    return [...parProduit.values()];
  }

  return {
    // Le premier jour de la semaine : les propositions suivent ce que la scierie a scié la semaine passée.
    nouvelleSemaine(carnet: EtatDuCarnet, jour: number): EtatDuCarnet {
      const { enCours: semainePassee, retards } = carnet;
      const agesMois = retards.map((r) => ((jour - r) * MOIS_PAR_AN) / JOURS_PAR_AN);
      const reputation = facteurDeReputation(agesMois, baisse, memoireMois);
      const saison = facteurSaisonnierDeLaDemande(positionDansLAnnee(jour).mois, saisons);
      const reliquatsM3: Record<string, number> = {};
      const propositions: CommandeDeSciages[] = [];
      let { prochaine } = carnet;
      for (const { famille, essence, volumeM3, prixM3 } of produits(semainePassee)) {
        const cle = cleDuProduit(famille, essence);
        const proposeM3 = volumeProposeEnCommandes(volumeM3, part, reputation) * saison + (carnet.reliquatsM3[cle] ?? 0);
        const nombre = Math.floor(proposeM3 / taille);
        reliquatsM3[cle] = proposeM3 - nombre * taille;
        for (let n = 0; n < nombre; n++) {
          propositions.push({ id: prochaine, famille, essence, volumeM3: taille, prixM3: prixDUneCommande(Math.round(prixM3), prime), proposeeLe: jour, echeance: echeanceDUneCommande(jour, delai), pretM3: 0 });
          prochaine += 1;
        }
      }
      return { ...carnet, prochaine, propositions, enCours: {}, semainePassee, reliquatsM3: { ...carnet.reliquatsM3, ...reliquatsM3 }, retards: retards.filter((_, rang) => agesMois[rang] <= memoireMois) };
    },
  };
}
