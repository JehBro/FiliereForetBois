// Réinvestissement des bots intégrés (I-0061 §13, D-0165 R7, D-0225).

import { appliquerTaux, tauxEnDixMilliemes } from '../argent/argent';
import type { Cote } from './moule';

export interface CouvertureDuBesoin {
  maillon: string;
  actifsPropres: number;
  contratsLongs: number;
  contreparties: number;
  marche: number;
}

export type FamilleIntegree = 'scierie' | 'A4';

// D-0225 I2 et I5 : jamais de ligne de scierie par réinvestissement.
const MAILLONS: Record<FamilleIntegree, string[]> = {
  scierie: ['foret', 'contrat_approvisionnement', 'camions'],
  A4: ['foret', 'contrat_vente', 'capacite_etf'],
};

// I-0061 §13 : part_reinvestie du résultat, pour un bot intégré au résultat positif.
export function montantAReinvestir(integre: boolean, resultatAnnee: number, partReinvestie: number): number {
  if (!integre || resultatAnnee <= 0) return 0;
  return appliquerTaux(resultatAnnee, tauxEnDixMilliemes(partReinvestie));
}

// D-0225 I1 : le besoin est couvert d'abord par la source la plus sûre, le reste va au marché.
function couvrir(maillon: string, besoin: number, actifsPropresDisponibles: number, contratsLongsDisponibles: number): CouvertureDuBesoin {
  const actifsPropres = Math.min(besoin, actifsPropresDisponibles);
  const contratsLongs = Math.min(besoin - actifsPropres, contratsLongsDisponibles);
  return { maillon, actifsPropres, contratsLongs, contreparties: 0, marche: besoin - actifsPropres - contratsLongs };
}

// D-0225 I1 : la consommation de grumes d'une scierie, couverte par ses forêts puis ses contrats longs.
export function couvertureScierie(consommationM3: number, recolteDeSesForetsM3: number, contratsLongsM3: number): CouvertureDuBesoin {
  return couvrir('grumes', consommationM3, recolteDeSesForetsM3, contratsLongsM3);
}

// D-0225 I1 : les coupes d'un A4, couvertes par ses contrats longs de vente.
export function couvertureA4(coupesPrevuesM3: number, contratsDeVenteM3: number): CouvertureDuBesoin {
  return couvrir('coupes', coupesPrevuesM3, 0, contratsDeVenteM3);
}

export function maillonsPossibles(famille: FamilleIntegree): string[] {
  return [...MAILLONS[famille]];
}

function partDuMarche(c: CouvertureDuBesoin): number {
  const total = c.actifsPropres + c.contratsLongs + c.contreparties + c.marche;
  return total === 0 ? 0 : c.marche / total;
}

// D-0225 I2 : le maillon où le marché pèse le plus, en part du besoin (premier à égalité).
export function maillonChoisi(couvertures: CouvertureDuBesoin[]): string {
  if (couvertures.length === 0) throw new RangeError('aucun maillon à choisir');
  return couvertures.reduce((meilleur, c) => (partDuMarche(c) > partDuMarche(meilleur) ? c : meilleur)).maillon;
}

// D-0225 I3 : (gain financier annuel + cout_imprevus × part du besoin découvert couverte) / prix.
export function rendementAttendu(gainFinancierAnnuel: number, coutImprevus: number, partDuBesoinDecouvertCouverte: number, prix: number): number {
  if (!(prix > 0)) throw new RangeError(`prix refusé : ${prix}`);
  return (gainFinancierAnnuel + coutImprevus * partDuBesoinDecouvertCouverte) / prix;
}

// D-0225 I3 : il investit si le rendement attendu dépasse taux_rendement_cible.
export function investit(rendement: number, tauxRendementCible: number): boolean {
  return rendement > tauxRendementCible;
}

// D-0225 I4 : un contrat long se signe si son prix respecte la limite, sans calcul de rendement.
export function signeLeContratLong(cote: Cote, prixM3: number, limiteM3: number): boolean {
  return cote === 'acheteur' ? prixM3 <= limiteM3 : prixM3 >= limiteM3;
}
