// Les parties à lancer, et ce qu'on en retient (D-0294 P1).

import { valeursEssayees, varierUneTable, type AlerteDeDerive, type ProfilDuBanc } from '../../../noyau/src/bancs/banc-b6';
import type { Parametres } from '../../../noyau/src/parametres';
import type { FermeturesDeScieries, MesureDesScieries, ReleveDuBanc } from './releves';

export interface PartieALancer {
  id: string;
  graine: number;
  // Pour une table, `valeur` est le facteur qui multiplie toutes ses valeurs (D-0305 P11).
  variante: { nom: string; valeur: number } | null;
  profil: ProfilDuBanc | null;
}

export interface PartieJouee extends PartieALancer {
  reperes: Record<string, number>;
  alertes: AlerteDeDerive[];
  valeurNetteDuJoueur: number;
  // Message d'erreur si la valeur essayée rend la partie impossible.
  echec: string | null;
  // Seulement pour les parties témoins, en euros (D-0303 P3).
  prixDesForetsVenduesHa?: number[];
  fermetures?: FermeturesDeScieries;
  scieries?: MesureDesScieries;
}

export interface ParametreAVarier {
  nom: string;
  // null : une table, qui varie d'un bloc.
  valeur: number | null;
  bornes: { min: number; max: number } | null;
}

// Un nombre entier (jours, séances, échanges) reste entier.
export function valeursDuParametre({ valeur, bornes }: ParametreAVarier): number[] {
  if (valeur === null) return valeursEssayees(1, null);
  const essayees = valeursEssayees(valeur, bornes).map((v) => (Number.isInteger(valeur) && Math.abs(valeur) > 1 ? Math.round(v) : v));
  return [...new Set(essayees)].filter((v) => v !== valeur);
}

export function partiesALancer(graines: number[], parametres: ParametreAVarier[], profils: ProfilDuBanc[]): PartieALancer[] {
  const temoins = graines.map((graine): PartieALancer => ({ id: `temoin:${graine}`, graine, variante: null, profil: null }));
  const joueurs = profils.flatMap((profil) => graines.map((graine): PartieALancer => ({ id: `${profil}:${graine}`, graine, variante: null, profil })));
  const variantes = parametres.flatMap((p) =>
    valeursDuParametre(p).flatMap((valeur) => graines.map((graine): PartieALancer => ({ id: `${p.nom}=${valeur}:${graine}`, graine, variante: { nom: p.nom, valeur }, profil: null }))));
  return [...temoins, ...joueurs, ...variantes];
}

export const estUneTable = (valeur: unknown): valeur is Record<string, number> =>
  typeof valeur === 'object' && valeur !== null && !Array.isArray(valeur) && Object.values(valeur).every((v) => typeof v === 'number');

export function parametresDeLaPartie(p: Parametres, { variante }: PartieALancer): Parametres {
  if (variante === null) return p;
  const { nom, valeur } = variante;
  const deBase = p.valeurs[nom];
  return { ...p, valeurs: { ...p.valeurs, [nom]: estUneTable(deBase) ? varierUneTable(deBase, valeur) : valeur } };
}

const MOIS_PAR_AN = 12;

// Ce sur quoi les paramètres se comparent : la dernière année jouée, et l'état final.
export function reperesDe(releves: ReleveDuBanc[]): Record<string, number> {
  const fin = releves[releves.length - 1].familles;
  const unAnAvant = releves[releves.length - 1 - MOIS_PAR_AN].familles;
  const surLAnnee = (lire: (f: typeof fin) => number) => lire(fin) - lire(unAnAvant);
  const scie = surLAnnee((f) => f.part_sciable.scie_cumul_m3);
  const industrie = surLAnnee((f) => f.part_sciable.industrie_cumul_m3);
  const indices = Object.values(fin.prix_et_indices);
  return {
    'récolte de l’année (m³)': surLAnnee((f) => f.recolte.abattu_cumul_m3),
    'bois sur pied (m³/ha)': fin.volume_sur_pied.par_ha_m3,
    'part sciée': scie + industrie === 0 ? 0 : scie / (scie + industrie),
    'bois perdu dans l’année (m³)': surLAnnee((f) => f.stocks.perdu_cumul_m3),
    'stock aux scieries (m³)': fin.stocks.aux_scieries_m3,
    'prix du bois, moyenne des indices (€/m³)': indices.reduce((s, x) => s + x, 0) / indices.length,
    'trésorerie médiane des scieries (€)': fin.tresoreries.mediane_scieries,
    'trésorerie médiane des entreprises de travaux (€)': fin.tresoreries.mediane_entreprises_de_travaux,
  };
}
