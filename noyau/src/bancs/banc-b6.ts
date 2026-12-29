// Banc B6 « réglages et simulations » : choix des essais, alertes et rapport (D-0294).
//
// Des parties sans interface tournent en série hors ligne ; chaque paramètre sans source ou
// provisoire varie seul, et le classement dit lesquels sourcer d'abord.

import { profils, type ProfilScripte } from './joueurs-scriptes';
import { valeurDeLaTable } from '../parametres';
import { mediane } from './rejouer-le-passe';

export interface LigneDuCatalogue {
  nom: string;
  fiabilite: 'sourcée et calée sur données' | 'sourcée' | "à dire d'expert" | 'sans source' | 'provisoire';
  verification: 'calée sur des données' | "reprise d'une source, non recalée sur le jeu" | 'à régler au banc B6';
  min: number | null;
  max: number | null;
}

// D-0294 P3 : la liste reste ouverte.
const PROFILS_AJOUTES = ['humain_imparfait', 'testeur_de_limites', 'miroir_des_bots', 'destructeur_de_foret', 'destructeur_de_supply'] as const;
export type ProfilDuBanc = ProfilScripte | (typeof PROFILS_AJOUTES)[number];

const FAMILLES = [
  'croissance',
  'mortalite',
  'volume_sur_pied',
  'repartition_par_diametre',
  'recolte',
  'part_sciable',
  'stocks',
  'prix_et_indices',
  'tresoreries',
  'faillites',
  'achats_et_ventes_des_bots',
  'argent_sans_transaction',
] as const;
export type FamilleDeReleve = (typeof FAMILLES)[number];

// De quoi rejouer la partie à l'identique (D-0294 P2).
export interface AlerteDeDerive {
  famille: FamilleDeReleve;
  jour: number;
  graine: number;
  valeurs: Record<string, number>;
}

const ECART_D_ESSAI = 0.5; // constante : D-0294 P1, −50 % et +50 %

// D-0295 : le catalogue du registre dit lesquels, dans sa colonne « vérification ».
export function parametresAVarier(catalogue: LigneDuCatalogue[]): string[] {
  return catalogue.filter((p) => p.verification === 'à régler au banc B6').map((p) => p.nom);
}

export function valeursEssayees(valeur: number, bornes: { min: number; max: number } | null): [number, number] {
  return bornes === null ? [valeur * (1 - ECART_D_ESSAI), valeur * (1 + ECART_D_ESSAI)] : [bornes.min, bornes.max];
}

// D-0305 P11 : une table varie d'un bloc, pour que ses valeurs gardent leurs rapports.
export function varierUneTable(table: Record<string, number>, facteur: number): Record<string, number> {
  return Object.fromEntries(Object.entries(table).map(([cle, valeur]) => [cle, valeur * facteur]));
}

const ECARTS_ENTRE_GRAINES = 2; // constante : D-0305 P9, deux fois l'écart entre deux graines

// D-0305 P9 : la tolérance que le banc B2 donne à ce repère, sinon ce que le hasard explique.
export function seuilDAlerte(toleranceB2: number | null, ecartEntreDeuxGraines: number): number {
  return toleranceB2 ?? ECARTS_ENTRE_GRAINES * ecartEntreDeuxGraines;
}

export type EvenementDArgent = 'depart_bot_faute_d_argent' | 'depart_bot_autre_motif' | 'saisie_joueur' | 'tresorerie_negative';

// D-0305 P10 : un compte à découvert n'est pas encore une faillite.
export function estUneFaillite(evenement: EvenementDArgent): boolean {
  return evenement === 'depart_bot_faute_d_argent' || evenement === 'saisie_joueur';
}

// Le plus influent en tête, que l'effet soit en hausse ou en baisse.
export function classerParEffet(effets: { nom: string; effet: number }[]): { nom: string; effet: number }[] {
  return [...effets].sort((a, b) => Math.abs(b.effet) - Math.abs(a.effet));
}

export const famillesDeReleves = (): FamilleDeReleve[] => [...FAMILLES];

export const profilsDuBanc = (): ProfilDuBanc[] => [...profils(), ...PROFILS_AJOUTES];

// Positif : argent apparu ; négatif : argent disparu.
export function argentSansTransaction(argentDebut: number, argentFin: number, sommeDesTransactions: number): number {
  return argentFin - argentDebut - sommeDesTransactions;
}

export function alerteArgent(jour: number, graine: number, argentDebut: number, argentFin: number, sommeDesTransactions: number): AlerteDeDerive | null {
  const ecart = argentSansTransaction(argentDebut, argentFin, sommeDesTransactions);
  if (ecart === 0) return null;
  return { famille: 'argent_sans_transaction', jour, graine, valeurs: { argentDebut, argentFin, sommeDesTransactions, ecart } };
}

// Précision de D-0294 : quartiles par interpolation linéaire, la méthode des tableurs.
function quantile(tries: number[], part: number): number {
  const rang = (tries.length - 1) * part;
  const bas = Math.floor(rang);
  const haut = Math.min(bas + 1, tries.length - 1);
  return tries[bas] + (tries[haut] - tries[bas]) * (rang - bas);
}

const PREMIER_QUARTILE = 0.25; // constante : définition du quartile
const TROISIEME_QUARTILE = 0.75; // constante : idem

export function resumeDUnProfil(resultats: number[]): { mediane: number; ecartInterquartile: number; plusBas: number; plusHaut: number } {
  if (resultats.length === 0) throw new RangeError('aucune partie pour ce profil');
  const tries = [...resultats].sort((a, b) => a - b);
  return {
    mediane: mediane(tries),
    ecartInterquartile: quantile(tries, TROISIEME_QUARTILE) - quantile(tries, PREMIER_QUARTILE),
    plusBas: tries[0],
    plusHaut: tries[tries.length - 1],
  };
}

// D-0313 P2 : le prix des forêts se juge sur l'ensemble des ventes, pas sur leur moyenne.
export function repereDesPrixDeForets(prixHa: number[], [min, max]: [number, number], partExigee: number): { partDansLaFourchette: number; respecte: boolean } {
  if (prixHa.length === 0) throw new RangeError('aucune vente de forêt à juger');
  const partDansLaFourchette = prixHa.filter((prix) => prix >= min && prix <= max).length / prixHa.length;
  return { partDansLaFourchette, respecte: partDansLaFourchette >= partExigee };
}

// D-0318 P3 : les scieries du bassin doivent pouvoir scier à peu près ce que scie leur région.
export function alerteCapaciteDeSciage(capaciteDuBassinM3: number, productionRapporteeM3: number, [min, max]: [number, number]): boolean {
  const rapport = capaciteDuBassinM3 / productionRapporteeM3;
  return rapport < min || rapport > max;
}

// D-0359 P4, D-0360 P4 : repère affiché, jamais jugé.
export function partDuBoisDIndustrieEtDEnergieDansLaRecolte(industrieEtEnergieM3: number, recolteM3: number, region: string, reperes: Record<string, number>): { part: number; repere: number } {
  return { part: recolteM3 === 0 ? 0 : industrieEtEnergieM3 / recolteM3, repere: valeurDeLaTable(reperes, region, 'part du bois d\'industrie dans la récolte') };
}

// D-0321 P6 : affichée, jamais jugée.
export const partDuBoisVenuDeLExterieur = (scieVenuDehorsM3: number, scieM3: number): number => (scieM3 === 0 ? 0 : scieVenuDehorsM3 / scieM3);

// D-0316 P4 : signale, ne règle rien.
export function alerteFermeturesDeScieries(fermeturesDansLAnnee: number, scieriesDuParc: number, [min, max]: [number, number]): boolean {
  const part = fermeturesDansLAnnee / scieriesDuParc;
  return part < min || part > max;
}
