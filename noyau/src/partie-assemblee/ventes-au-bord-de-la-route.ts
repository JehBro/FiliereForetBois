// Un joueur exploitant, sans scierie, vend le bois qu'il a fait couper (D-0326 P4). Avec ou sans
// scierie, il vend aussi celui de son dépôt (D-0330 P3).
//
// De gré à gré au prix du jour, par essence et qualité, aux scieries du bassin ou aux acheteurs
// d'industrie. D-0127 : le prix au bord de la route est le prix sur pied plus la coupe et le
// débardage.

import type { Centimes } from '../argent/argent';
import { versM3, type Volume } from '../foret/grandeurs';
import { groupeDeLEssence } from '../foret/lois-du-fichier';
import type { ContexteDePas } from '../ordonnanceur/ordonnanceur';
import type { Parametres } from '../parametres';
import type { ClasseQualite } from '../supply/stocks';
import type { LireModule } from './commandes-de-foret';
import type { ChoisirUnePreneuse } from './bois-faconne';
import { scieriesDuJoueur } from './exploitants';
import type { EtatDuMarche } from './marche-du-bois';
import { creerBoisCertifie } from './bois-certifie';
import { coutDuTrajet, type Monde, type Scierie } from './monde';
import { creerReglesDuDepot, depotDuLot, depotsDuJoueur, distanceVersLaScierieM, parcelleDuDepot } from './depot-du-joueur';
import { annoncer, EXTERIEUR, payer } from './ordres';
import type { EtatDesStocks, LotDeBois } from './stocks-et-transport';
import { MILIEU_DE_LA_PLAGE } from './valeur-des-forets';
import type { QualiteSciable } from './valeurs';

const CENTIMES_PAR_EURO = 100; // constante : unité de monnaie
const QUALITES: QualiteSciable[] = ['Q1', 'Q2', 'Q3'];
const ACHETEURS = ['scieries', 'industrie'] as const;

export interface CommandeDeVente {
  type: 'vendre_au_bord_de_la_route';
  essence: string;
  qualite: QualiteSciable;
  acheteurs: (typeof ACHETEURS)[number];
  lieu: LieuDeVente;
}
export type LieuDeVente = 'bord_de_route' | 'depot';
export type RefusDeVente = 'rien_a_vendre' | 'bois_reserve_a_la_scierie';

// Réduit la demande reçue à ce qui est attendu ; null si elle est illisible.
export function lireCommandeDeVente(recu: unknown): CommandeDeVente | null {
  const { type, essence, qualite, acheteurs, lieu } = (recu ?? {}) as Record<string, unknown>;
  if (type !== 'vendre_au_bord_de_la_route' || typeof essence !== 'string') return null;
  if (!QUALITES.includes(qualite as QualiteSciable) || !ACHETEURS.includes(acheteurs as CommandeDeVente['acheteurs'])) return null;
  if (lieu !== 'bord_de_route' && lieu !== 'depot') return null;
  return { type, essence, lieu, qualite: qualite as QualiteSciable, acheteurs: acheteurs as CommandeDeVente['acheteurs'] };
}

// Un lot de vente : tout le bois d'une essence et d'une qualité.
export interface BoisAuBordDeLaRoute {
  essence: string;
  qualite: QualiteSciable;
  volumeM3: number;
  prixAuxScieriesCentimes: Centimes;
  prixALIndustrieCentimes: Centimes;
}

export function creerVentesAuBordDeLaRoute(monde: () => Monde, p: Parametres) {
  const boisCertifie = creerBoisCertifie(monde, p);
  const reserveALaScierie = (lieu: LieuDeVente, lire: LireModule) => lieu === 'bord_de_route' && scieriesDuJoueur(lire, monde()).length > 0;
  const lotsAVendre = (lieu: LieuDeVente, lire: LireModule): LotDeBois[] =>
    (reserveALaScierie(lieu, lire) ? [] : lire<EtatDesStocks>('stocks').lots.filter((l) => l.proprietaire === monde().joueur && l.emplacement.type === lieu));

  function prixDuJour({ essence, qualite, unite, volume }: LotDeBois, lire: LireModule): Centimes {
    const { terrain, desserte } = monde().unites[unite];
    const { recolte } = monde();
    const surPied = recolte.prixDeReferenceDeLaClasse(lire<EtatDuMarche>('marche').indices[monde().essences[essence].scie!.prixSurPied], qualite as ClasseQualite, groupeDeLEssence(essence));
    return Math.round(versM3(volume) * (surPied + recolte.coutAbattageDebardageM3(terrain, MILIEU_DE_LA_PLAGE, desserte) * CENTIMES_PAR_EURO));
  }
  const prixALIndustrie = ({ essence, volume }: LotDeBois): Centimes => Math.round(versM3(volume) * monde().essences[essence].prixIndustrieM3);

  // D-0330 P4 : au dépôt, le vendeur paie la grue qui recharge le bois.
  function payerLaSortie(vendus: LotDeBois[], contexte: ContexteDePas): void {
    const regles = creerReglesDuDepot(p);
    const montant = vendus.reduce((s, lot) => {
      const depot = sonDepot(lot, contexte.lire);
      return depot === null ? s : s + regles.parM3(depot.sorte, parcelleDuDepot(depot) !== null).sortie * versM3(lot.volume);
    }, 0);
    if (montant > 0) payer(contexte, { de: monde().joueur, vers: EXTERIEUR, montant: Math.round(montant), motif: { poste: 'depot' } });
  }

  const sonDepot = (lot: LotDeBois, lire: LireModule) => depotsDuJoueur(lire).find((d) => d.id === depotDuLot(lot)) ?? null;

  function distanceM(lot: LotDeBois, scierie: Scierie, lire: LireModule): number {
    const depot = sonDepot(lot, lire);
    return depot === null ? scierie.distancesM[lot.unite] : distanceVersLaScierieM(depot, scierie.rang, monde());
  }

  return {
    prixDuJour,

    refus({ essence, qualite, lieu }: CommandeDeVente, lire: LireModule): RefusDeVente | null {
      if (reserveALaScierie(lieu, lire)) return 'bois_reserve_a_la_scierie';
      return lotsAVendre(lieu, lire).some((l) => l.essence === essence && l.qualite === qualite) ? null : 'rien_a_vendre';
    },

    // D-0326 P4 : un lot regroupe le bois de même essence et de même qualité.
    aVendre(lieu: LieuDeVente, lire: LireModule): BoisAuBordDeLaRoute[] {
      const lots = new Map<string, BoisAuBordDeLaRoute>();
      for (const lot of lotsAVendre(lieu, lire)) {
        const { essence, qualite } = lot;
        const cle = `${essence}:${qualite}`;
        const deja = lots.get(cle) ?? { essence, qualite: qualite as QualiteSciable, volumeM3: 0, prixAuxScieriesCentimes: 0, prixALIndustrieCentimes: 0 };
        lots.set(cle, {
          ...deja,
          volumeM3: deja.volumeM3 + versM3(lot.volume),
          prixAuxScieriesCentimes: deja.prixAuxScieriesCentimes + prixDuJour(lot, lire),
          prixALIndustrieCentimes: deja.prixALIndustrieCentimes + prixALIndustrie(lot),
        });
      }
      return [...lots.values()].sort((a, b) => b.volumeM3 - a.volumeM3);
    },

    vendre({ essence, qualite, acheteurs, lieu }: CommandeDeVente, choisirUnePreneuse: ChoisirUnePreneuse, contexte: ContexteDePas): void {
      const { joueur } = monde();
      const lots = lotsAVendre(lieu, contexte.lire).filter((l) => l.essence === essence && l.qualite === qualite);
      if (acheteurs === 'industrie') {
        contexte.ordonner('stocks', { type: 'retirer', lots: lots.map((l) => l.id) });
        // Livré aussitôt s'ils ont de la place, sinon il attend (D-0293 P4).
        contexte.ordonner('exploitation', { type: 'proposer_a_l_industrie', bois: lots.map((l) => ({ proprietaire: joueur, essence, volume: l.volume })) });
        payerLaSortie(lots, contexte);
        annoncer(contexte, { unite: null, nom: 'bois_propose_a_l_industrie' });
        return;
      }
      let recette = 0;
      const vendus: LotDeBois[] = [];
      for (const lot of lots) {
        const prix = prixDuJour(lot, contexte.lire);
        const preneuse = choisirUnePreneuse(lot, prix);
        if (preneuse === null) continue;
        const { acheteur, pour } = preneuse;
        contexte.ordonner('stocks', { type: 'vendre', lot: lot.id, vers: acheteur, ...(pour === undefined ? {} : { pour }), coutM3: Math.round(prix / versM3(lot.volume)), certifie: boisCertifie.porteLaMention(lot, contexte) });
        payer(contexte, { de: acheteur, vers: joueur, montant: prix, motif: { poste: 'vente_de_bois_abattu', unite: lot.unite } });
        recette += prix;
        vendus.push(lot);
      }
      payerLaSortie(vendus, contexte);
      if (vendus.length > 0) annoncer(contexte, { unite: null, nom: 'bois_abattu_vendu', montant: recette });
      if (vendus.length < lots.length) annoncer(contexte, { unite: null, nom: 'bois_abattu_sans_acheteur' });
    },

    distanceM,
    transportM3: (lot: LotDeBois, scierie: Scierie, lire: LireModule): number => coutDuTrajet(monde(), distanceM(lot, scierie, lire)) / monde().essences[lot.essence].chargeCamionM3,
  };
}
