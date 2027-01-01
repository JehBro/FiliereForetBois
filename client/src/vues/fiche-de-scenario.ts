// Ce que les fiches de tous les scénarios partagent : leur forme, l'écriture des nombres, la source de
// la carte.

import { montantExact } from './montants';

export interface ContenuDeFiche {
  titre: string;
  chapeau: string;
  chiffres: { nom: string; valeur: string; reel?: string }[];
  phrases: string[];
  sources: string[];
}

export const nombre = (n: number, decimales = 0) => new Intl.NumberFormat('fr-FR', { maximumFractionDigits: decimales }).format(n);
export const m3 = (volume: number) => `${nombre(volume)} m³`;
export const pourCent = (part: number) => new Intl.NumberFormat('fr-FR', { style: 'percent', maximumFractionDigits: 0 }).format(part);
export const annees = (n: number) => `${nombre(n, 1)} ${n < 2 ? 'an' : 'ans'}`;
export const prixAuM3 = (centimes: number) => `${montantExact(centimes)} le m³`;
export const delaiDuCreux = (n: number) => (n < 1 ? 'moins d’un an après' : `${annees(n)} après`);

export const IGN = 'IGN, RGE ALTI, BD Forêt, BD TOPO, BD CARTO et Parcellaire Express ; ONF, Forêts publiques. Licence Ouverte.';
