// Banc B2 « bancs physiques » (ARCHITECTURE §10, CADRAGE §7.1, D-0240).
//
// Le banc fait tourner la forêt, les chantiers, le transport et la scierie sans joueur
// et compare ses mesures aux repères des métriques M03 à M06 du CADRAGE et de D-0218 B4.
// Un repère « environ » est pris à ±25 % (D-0240 B1) ; un repère « à sourcer » est mesuré
// et affiché, sans borne. Il passe si la médiane de 20 parties est dans la borne et si
// 80 % des parties le sont (D-0240 B6) ; un échec bloque la version, sauf inscription au
// journal des écarts (D-0240 B5, D-0177).
//
// Ici : la liste des repères, les mesures et le jugement. Le banc complet sur 20 graines
// demande la partie assemblée, qui attend les valeurs du fichier de paramètres.

import { atteintLaPart, mediane } from './rejouer-le-passe';
import { selonLaMemoireDeRelation } from '../bots/limites';

export type SorteDeBanc = 'parcelle' | 'bassin' | 'chantiers' | 'saisonnier' | 'transport' | 'supply' | 'stocks' | 'scierie' | 'marche' | 'unitaire';

export interface Borne {
  min?: number;
  max?: number;
}

export interface RepereB2 {
  id: string;
  metrique: string;
  banc: SorteDeBanc;
  nature: 'ecart_relatif' | 'valeur' | 'derive' | 'presence' | 'ordre';
  borne?: Borne;
  reference?: number;
  unite?: string;
}

export interface SemaineDeLivraison {
  planM3: number;
  livreM3: number;
  planParSorte: Record<string, number>;
  livreParSorte: Record<string, number>;
}

export interface Voyage {
  distanceKm: number;
  coutCentimes: number;
  volumeM3: number;
}

export interface ArriveesDUneHeure {
  jourSemaine: number; // 1 = lundi … 7 = dimanche
  heure: number;
  camions: number;
}

export type ValeurMesuree = number | boolean | null;

// D-0240 B6 : graines_banc_b2 et part_parties_b2.
export interface ParametresBancB2 {
  graines: number;
  partDesParties: number;
}

export interface VerdictB2 {
  repere: string;
  mediane: number | null;
  partDansLaBorne: number | null;
  passe: boolean | null;
}

export interface EcartInscrit {
  repere: string;
  raison: string;
}

// Bornes du CADRAGE, chapitre 5, telles que D-0240 B1 les précise pour les repères « environ ».
const REPERES: RepereB2[] = [
  { id: 'M03-1', metrique: 'M03-1', banc: 'parcelle', nature: 'ecart_relatif', borne: { max: 0.15 } }, // constante : M03-1, médianes IGN à ±15 %
  { id: 'M03-2', metrique: 'M03-2', banc: 'parcelle', nature: 'ecart_relatif', borne: { max: 0.2 } }, // constante : M03-2, tables publiées à ±20 %
  { id: 'M03-3', metrique: 'M03-3', banc: 'bassin', nature: 'ecart_relatif', borne: { max: 0.25 } }, // constante : M03-3, D-0240 B1 (S-0164)
  { id: 'M03-4', metrique: 'M03-4', banc: 'bassin', nature: 'valeur', borne: { min: 0.14, max: 0.24 }, reference: 0.19 }, // constante : M03-4, D-0240 B1 (S-0164)
  { id: 'M03-5', metrique: 'M03-5', banc: 'bassin', nature: 'valeur', borne: { min: 0.06, max: 0.1 }, reference: 0.08 }, // constante : M03-5, D-0240 B1 (I-0059 §4)
  { id: 'M03-6 sur pied', metrique: 'M03-6', banc: 'parcelle', nature: 'valeur', borne: { min: 7.2, max: 12 }, reference: 9.6, unite: 'm³/ha' }, // constante : M03-6, D-0240 B1 (S-0164)
  { id: 'M03-6 au sol', metrique: 'M03-6', banc: 'parcelle', nature: 'valeur', borne: { min: 13.5, max: 22.5 }, reference: 18, unite: 'm³/ha' }, // constante : M03-6, D-0240 B1 (S-0164)
  { id: 'M03-7', metrique: 'M03-7', banc: 'parcelle', nature: 'derive', borne: { max: 0.1 } }, // constante : M03-7, dérive sous 10 % sur 3 rotations
  { id: 'M03-8', metrique: 'M03-8', banc: 'unitaire', nature: 'ecart_relatif', borne: { max: 0.01 } }, // constante : M03-8, continuité à 1 %
  { id: 'M04-1', metrique: 'M04-1', banc: 'marche', nature: 'ecart_relatif', borne: { max: 0.2 } }, // constante : M04-1 (S-0152)
  { id: 'M04-2 avec cubage', metrique: 'M04-2', banc: 'unitaire', nature: 'valeur', borne: { min: 0.03, max: 0.05 } }, // constante : M04-2
  { id: 'M04-2 sans cubage', metrique: 'M04-2', banc: 'unitaire', nature: 'valeur', borne: { min: 0.075, max: 0.125 }, reference: 0.1 }, // constante : M04-2, D-0240 B1
  { id: 'M04-3', metrique: 'M04-3', banc: 'chantiers', nature: 'valeur', borne: { min: 7, max: 14 }, unite: 'jours' }, // constante : M04-3, D-0240 B7
  { id: 'M04-4', metrique: 'M04-4', banc: 'saisonnier', nature: 'valeur', borne: { min: 14, max: 90 }, unite: 'jours' }, // constante : M04-4 (R04-10, D-0205)
  { id: 'M05-1 volume', metrique: 'M05-1', banc: 'supply', nature: 'valeur', borne: { min: 0.1, max: 0.3 } }, // constante : M05-1, D-0240 B3 (S-0195)
  { id: 'M05-1 composition', metrique: 'M05-1', banc: 'supply', nature: 'valeur', borne: { max: 0.2 } }, // constante : M05-1, D-0240 B3
  { id: 'M05-2 lundi matin', metrique: 'M05-2', banc: 'transport', nature: 'presence' },
  { id: 'M05-2 vendredi après-midi', metrique: 'M05-2', banc: 'transport', nature: 'presence' },
  { id: 'M05-3 <50 km', metrique: 'M05-3', banc: 'transport', nature: 'valeur', borne: { min: 5, max: 10 }, unite: '€/m³' }, // constante : M05-3 (R05-10)
  { id: 'M05-3 50-100 km', metrique: 'M05-3', banc: 'transport', nature: 'valeur', borne: { min: 10, max: 20 }, unite: '€/m³' }, // constante : M05-3 (R05-10)
  { id: 'M05-3 >100 km', metrique: 'M05-3', banc: 'transport', nature: 'valeur', borne: { min: 20, max: 40 }, unite: '€/m³' }, // constante : M05-3 (R05-10)
  { id: 'M05-4', metrique: 'M05-4', banc: 'unitaire', nature: 'valeur', borne: { min: 25, max: 59 }, unite: 'm³' }, // constante : M05-4 (R05-09)
  { id: 'M05-4 moyenne', metrique: 'M05-4', banc: 'unitaire', nature: 'valeur', borne: { min: 22.5, max: 37.5 }, reference: 30, unite: 'm³' }, // constante : M05-4, D-0240 B1
  { id: 'M05-5', metrique: 'M05-5', banc: 'supply', nature: 'valeur', borne: { max: 0.02 } }, // constante : plafond_perte_absence, D-0240 B2
  { id: 'M05-6', metrique: 'M05-6', banc: 'stocks', nature: 'ordre' },
  { id: 'M06-1 sapin-épicéa', metrique: 'M06-1', banc: 'scierie', nature: 'valeur', borne: { min: 0.52, max: 0.58 } }, // constante : M06-1 (S-0163, S-0236)
  { id: 'M06-1 hêtre', metrique: 'M06-1', banc: 'scierie', nature: 'valeur', borne: { min: 0.5, max: 0.56 } }, // constante : M06-1 (S-0163, S-0236)
  { id: 'M06-1 pin maritime', metrique: 'M06-1', banc: 'scierie', nature: 'valeur', borne: { min: 0.42, max: 0.48 } }, // constante : M06-1 (S-0163, S-0236)
  { id: 'M06-1 chêne', metrique: 'M06-1', banc: 'scierie', nature: 'valeur', borne: { min: 0.41, max: 0.45 } }, // constante : M06-1 (S-0163, S-0236)
  { id: 'M06-2 billons par jour', metrique: 'M06-2', banc: 'scierie', nature: 'valeur', borne: { min: 1400, max: 1800 }, unite: 'm³/j' }, // constante : M06-2 (S-0150)
  { id: 'M06-2 sciages par an', metrique: 'M06-2', banc: 'scierie', nature: 'valeur', borne: { min: 200_000, max: 220_000 }, unite: 'm³/an' }, // constante : M06-2 (S-0150)
  { id: 'M06-3', metrique: 'M06-3', banc: 'scierie', nature: 'valeur', borne: { min: 5, max: 9 }, unite: 'jours' }, // constante : M06-3, D-0240 B1
  { id: 'M06-4', metrique: 'M06-4', banc: 'scierie', nature: 'valeur', unite: 'jours' },
  { id: 'M06-5', metrique: 'M06-5', banc: 'scierie', nature: 'valeur' },
  { id: 'M06-6', metrique: 'M06-6', banc: 'scierie', nature: 'valeur' },
  { id: 'D-0218 B4', metrique: 'D-0218 B4', banc: 'stocks', nature: 'valeur', borne: { min: 0.01, max: 0.15 } }, // constante : D-0218 B4 (S-0284)
  { id: 'D-0343 lots vendus', metrique: 'D-0343', banc: 'marche', nature: 'valeur', borne: { min: 0.63, max: 1 }, reference: 0.84 }, // constante : D-0343 P4 (S-0174), ±25 % de D-0240
  { id: 'D-0343 lots vendus sur leur vie', metrique: 'D-0343', banc: 'marche', nature: 'valeur' },
];

const DISTANCE_DE_LA_PREMIERE_TRANCHE_KM = 50; // constante : M05-3, tranches de R05-10
const DISTANCE_DE_LA_DEUXIEME_TRANCHE_KM = 100; // constante : M05-3
const CENTIMES_PAR_EURO = 100; // constante : unité monétaire
const LUNDI = 1; // constante : jourSemaine, 1 = lundi
const VENDREDI = 5; // constante : jourSemaine
const MIDI = 12; // constante : sépare le matin de l'après-midi

export function reperes(): RepereB2[] {
  return REPERES.map((r) => ({ ...r, borne: r.borne && { ...r.borne } }));
}

export function ecartRelatif(simule: number, reference: number): number {
  if (reference === 0) throw new RangeError('écart relatif à une référence nulle');
  return Math.abs(simule - reference) / Math.abs(reference);
}

// M03-7 : le plus grand écart relatif au capital de départ, sur toutes les rotations.
export function derive(capitalParRotation: number[]): number {
  const [depart, ...suite] = capitalParRotation;
  return suite.reduce((plusGrand, capital) => Math.max(plusGrand, ecartRelatif(capital, depart)), 0);
}

// ½ Σ |part livrée − part prévue|, sur toutes les sortes prévues ou livrées.
function ecartDeComposition(s: SemaineDeLivraison): number {
  const sortes = new Set([...Object.keys(s.planParSorte), ...Object.keys(s.livreParSorte)]);
  const totalPlan = Object.values(s.planParSorte).reduce((a, b) => a + b, 0);
  const totalLivre = Object.values(s.livreParSorte).reduce((a, b) => a + b, 0);
  const part = (volume: number | undefined, total: number) => (total === 0 ? 0 : (volume ?? 0) / total);
  let somme = 0;
  for (const sorte of sortes) somme += Math.abs(part(s.livreParSorte[sorte], totalLivre) - part(s.planParSorte[sorte], totalPlan));
  return somme / 2; // constante : chaque écart est compté deux fois, côté manque et côté excès
}

// M05-1 : volume = Σ |livré − plan| / Σ plan ; composition = moyenne des semaines.
export function ecartPlanLivre(semaines: SemaineDeLivraison[]): { volume: number; composition: number } {
  if (semaines.length === 0) throw new RangeError('écart plan / livré sans semaine');
  const totalPlan = semaines.reduce((a, s) => a + s.planM3, 0);
  const totalEcart = semaines.reduce((a, s) => a + Math.abs(s.livreM3 - s.planM3), 0);
  const composition = semaines.reduce((a, s) => a + ecartDeComposition(s), 0) / semaines.length;
  return { volume: totalEcart / totalPlan, composition };
}

// M05-3 : coût moyen en euros par m³, par tranche ; 50 km tout juste est dans la deuxième.
export function coutAuM3ParTranche(voyages: Voyage[]): { sous50: number | null; de50a100: number | null; auDela: number | null } {
  const moyenneDe = (tranche: Voyage[]) => {
    const volume = tranche.reduce((a, v) => a + v.volumeM3, 0);
    if (volume === 0) return null;
    return tranche.reduce((a, v) => a + v.coutCentimes, 0) / CENTIMES_PAR_EURO / volume;
  };
  return {
    sous50: moyenneDe(voyages.filter((v) => v.distanceKm < DISTANCE_DE_LA_PREMIERE_TRANCHE_KM)),
    de50a100: moyenneDe(voyages.filter((v) => v.distanceKm >= DISTANCE_DE_LA_PREMIERE_TRANCHE_KM && v.distanceKm <= DISTANCE_DE_LA_DEUXIEME_TRANCHE_KM)),
    auDela: moyenneDe(voyages.filter((v) => v.distanceKm > DISTANCE_DE_LA_DEUXIEME_TRANCHE_KM)),
  };
}

// M05-2 : moins d'arrivées par heure que la moyenne de toutes les heures ouvrées données.
export function creuxDuProfil(arrivees: ArriveesDUneHeure[]): { lundiMatin: boolean; vendrediApresMidi: boolean } {
  const moyenneDe = (heures: ArriveesDUneHeure[]) => (heures.length === 0 ? 0 : heures.reduce((a, h) => a + h.camions, 0) / heures.length);
  const generale = moyenneDe(arrivees);
  const lundiMatin = arrivees.filter((h) => h.jourSemaine === LUNDI && h.heure < MIDI);
  const vendrediApresMidi = arrivees.filter((h) => h.jourSemaine === VENDREDI && h.heure >= MIDI);
  return {
    lundiMatin: lundiMatin.length > 0 && moyenneDe(lundiMatin) < generale,
    vendrediApresMidi: vendrediApresMidi.length > 0 && moyenneDe(vendrediApresMidi) < generale,
  };
}

// M05-6 : rapide < moyenne < lente, en jours avant déclassement.
export function ordreDeDegradation(jours: { rapide: number; moyenne: number; lente: number }): boolean {
  return jours.rapide < jours.moyenne && jours.moyenne < jours.lente;
}

function estDansLaBorne(r: RepereB2, valeur: ValeurMesuree): boolean {
  if (r.nature === 'presence' || r.nature === 'ordre') return valeur === true;
  if (typeof valeur !== 'number') return false;
  const borne = r.borne ?? {};
  return (borne.min === undefined || valeur >= borne.min) && (borne.max === undefined || valeur <= borne.max);
}

// D-0240 B6 : médiane dans la borne et assez de parties dans la borne. Pour un repère
// de présence ou d'ordre, la « médiane » est la part des parties où il est vrai.
export function juger(r: RepereB2, valeurs: ValeurMesuree[], p: ParametresBancB2): VerdictB2 {
  if (valeurs.length !== p.graines) throw new RangeError(`${valeurs.length} parties pour ${p.graines} graines (D-0240 B6)`);
  const nombres = valeurs.filter((v): v is number => typeof v === 'number');
  if (r.nature === 'presence' || r.nature === 'ordre') {
    const vraies = valeurs.filter((v) => v === true).length;
    const part = vraies / valeurs.length;
    return { repere: r.id, mediane: part, partDansLaBorne: part, passe: atteintLaPart(vraies, valeurs.length, p.partDesParties) };
  }
  const m = nombres.length === 0 ? null : mediane(nombres);
  if (r.borne === undefined) return { repere: r.id, mediane: m, partDansLaBorne: null, passe: null };
  const dansLaBorne = valeurs.filter((v) => estDansLaBorne(r, v)).length;
  const passe = m !== null && estDansLaBorne(r, m) && atteintLaPart(dansLaBorne, valeurs.length, p.partDesParties);
  return { repere: r.id, mediane: m, partDansLaBorne: dansLaBorne / valeurs.length, passe };
}

// D-0240 B5, D-0177 : un échec bloque la version, sauf inscription avec sa raison.
export function decisionDeVersion(verdicts: VerdictB2[], journal: EcartInscrit[]): { bloquee: boolean; enEchec: string[]; inscrits: string[] } {
  const avecRaison = new Set(journal.filter((e) => e.raison.trim() !== '').map((e) => e.repere));
  const enEchec = verdicts.filter((v) => v.passe === false).map((v) => v.repere);
  const inscrits = enEchec.filter((id) => avecRaison.has(id));
  return { bloquee: enEchec.length > inscrits.length, enEchec, inscrits };
}

// ------------------------------------------------------------ banc à deux clients (M05-7)

export interface ParametresDeuxClients {
  memoireSemaines: number; // memoire_relation_transport_semaines (D-0242 P6)
  effetAnnulation: number; // effet_annulation (D-0222)
}

const PART_DE_FLOTTE_LIBRE = 1; // constante : banc, flotte entièrement libre ; seul l'écart entre clients compte

// D-0240 B4 : le banc porte sur la règle de D-0222. Deux clients demandent chaque
// semaine au même transporteur ; l'un annule `annulationsParSemaine` voyages par
// semaine. Le transporteur ne retient que les annulations des `memoireSemaines`
// dernières semaines, et divise ce qu'il accorde à ce client par
// 1 + annulations retenues × effet_annulation (selonLaMemoireDeRelation).
export function deuxClients(
  semaines: number,
  annulationsParSemaine: number,
  p: ParametresDeuxClients,
): { fidele: number[]; annuleur: number[]; annulationsRetenues: number[] } {
  if (!Number.isSafeInteger(semaines) || semaines < 0) throw new RangeError(`nombre de semaines refusé : ${semaines}`);
  const annulationsDeLaSemaine: number[] = [];
  const fidele: number[] = [];
  const annuleur: number[] = [];
  const annulationsRetenues: number[] = [];
  for (let semaine = 0; semaine < semaines; semaine++) {
    annulationsDeLaSemaine.push(annulationsParSemaine);
    const retenues = annulationsDeLaSemaine.slice(-p.memoireSemaines).reduce((somme, n) => somme + n, 0);
    fidele.push(selonLaMemoireDeRelation(PART_DE_FLOTTE_LIBRE, 0, p.effetAnnulation));
    annuleur.push(selonLaMemoireDeRelation(PART_DE_FLOTTE_LIBRE, retenues, p.effetAnnulation));
    annulationsRetenues.push(retenues);
  }
  return { fidele, annuleur, annulationsRetenues };
}
