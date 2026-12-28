// Consignes de supply du joueur (D-0037) et leurs valeurs par défaut (D-0122, R05-03).
//
// D-0122 : un joueur qui n'a rien réglé est protégé pendant son absence par
// C1 (vendre avant dégradation), C4 (les plus anciens d'abord) et C6 (stock d'hiver).
// D-0299 : le délai de C1 se calcule (delai-avant-perte.ts), les valeurs de C6 viennent du
// fichier de paramètres.

import { lireNombre, type Parametres } from '../parametres';

const CODES = ['C1', 'C2', 'C3', 'C4', 'C5', 'C6'] as const;
export type CodeConsigne = (typeof CODES)[number];

export interface Consigne {
  code: CodeConsigne;
  active: boolean;
  parametres: Record<string, unknown>;
}

export function consignesParDefaut(p: Parametres): Consigne[] {
  return [
    { code: 'C1', active: true, parametres: { vente: 'avant_degradation' } },
    { code: 'C2', active: false, parametres: {} },
    { code: 'C3', active: false, parametres: {} },
    { code: 'C4', active: true, parametres: { priorite: 'plus_anciens', destination: 'scierie' } },
    { code: 'C5', active: false, parametres: {} },
    { code: 'C6', active: true, parametres: { semaines: lireNombre(p, 'stock_hiver_defaut_semaines'), moisDeDebut: lireNombre(p, 'mois_debut_stock_hiver') } },
  ];
}

// Ce qui se règle dans chaque consigne. Le serveur s'en sert pour refuser un réglage
// impossible, l'écran pour dessiner les champs.
export type Champ =
  | { nom: string; sorte: 'choix'; valeurs: readonly string[]; si?: Condition }
  | { nom: string; sorte: 'entier'; min: number; max?: number; si?: Condition };

// Un champ peut n'avoir de sens que pour un choix (le prix plancher, par exemple).
export interface Condition {
  nom: string;
  valeur: string;
}

// Une consigne à lignes se règle bois par bois : au plus une ligne par combinaison des clés.
export interface Forme {
  champs: Champ[];
  lignes?: { cles: Champ[]; valeurs: Champ[] };
}

// Ce que le bassin contient : les choix possibles d'essence et de classe de diamètre.
export interface BoisDuBassin {
  essences: readonly string[];
  classesDeDiametre: readonly string[];
}

const SEMAINES_PAR_AN = 52; // constante : calendrier
const MOIS_PAR_AN = 12; // constante : calendrier
const TOUTE_LA_CAPACITE = 100; // constante : pourcentage

export function formeDeLaConsigne(code: CodeConsigne, bois: BoisDuBassin): Forme {
  const essence: Champ = { nom: 'essence', sorte: 'choix', valeurs: bois.essences };
  const classe: Champ = { nom: 'classe', sorte: 'choix', valeurs: bois.classesDeDiametre };
  const formes: Record<CodeConsigne, Forme> = {
    C1: {
      champs: [
        { nom: 'vente', sorte: 'choix', valeurs: ['avant_degradation', 'des_la_recolte', 'prix_plancher', 'duree_maximale'] },
        { nom: 'prixPlancherCentimesM3', sorte: 'entier', min: 1, si: { nom: 'vente', valeur: 'prix_plancher' } },
        { nom: 'dureeMaximaleJours', sorte: 'entier', min: 1, si: { nom: 'vente', valeur: 'duree_maximale' } },
      ],
    },
    // Par semaine : les achats se planifient chaque semaine (D-0160, D-0215).
    C2: {
      champs: [],
      lignes: {
        cles: [essence, classe],
        valeurs: [
          { nom: 'volumeM3ParSemaine', sorte: 'entier', min: 1 },
          { nom: 'prixMaximalCentimesM3', sorte: 'entier', min: 1 },
        ],
      },
    },
    C3: {
      champs: [],
      lignes: {
        cles: [{ nom: 'lieu', sorte: 'choix', valeurs: ['parc', 'depot'] }, classe],
        valeurs: [
          { nom: 'cibleM3', sorte: 'entier', min: 1 },
          { nom: 'alerteM3', sorte: 'entier', min: 0 },
        ],
      },
    },
    // D-0245 : les commandes du carnet ont remplacé les commandes primées.
    C4: {
      champs: [
        { nom: 'priorite', sorte: 'choix', valeurs: ['plus_anciens', 'plus_proches', 'commandes_du_carnet'] },
        { nom: 'destination', sorte: 'choix', valeurs: destinationsDeC4() },
      ],
    },
    C5: {
      champs: [
        { nom: 'partOffertePourCent', sorte: 'entier', min: 0, max: TOUTE_LA_CAPACITE },
        { nom: 'serviceSiManque', sorte: 'choix', valeurs: ['oui', 'non'] },
      ],
    },
    C6: {
      champs: [
        { nom: 'semaines', sorte: 'entier', min: 1, max: SEMAINES_PAR_AN },
        { nom: 'moisDeDebut', sorte: 'entier', min: 1, max: MOIS_PAR_AN },
      ],
    },
  };
  return formes[code];
}

export function champsUtiles(champs: Champ[], valeurs: Record<string, unknown>): Champ[] {
  return champs.filter((c) => c.si === undefined || valeurs[c.si.nom] === c.si.valeur);
}

function estUnObjet(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

// Rend les seules valeurs attendues, ou null s'il en manque une ou si une est impossible.
function lireLesChamps(champs: Champ[], recu: Record<string, unknown>): Record<string, unknown> | null {
  const lus: Record<string, unknown> = {};
  for (const champ of champsUtiles(champs, recu)) {
    const valeur = recu[champ.nom];
    if (champ.sorte === 'choix') {
      if (typeof valeur !== 'string' || !champ.valeurs.includes(valeur)) return null;
    } else if (!Number.isSafeInteger(valeur) || (valeur as number) < champ.min || (valeur as number) > (champ.max ?? Infinity)) return null;
    lus[champ.nom] = valeur;
  }
  return lus;
}

function lireLesLignes(forme: NonNullable<Forme['lignes']>, recu: unknown): Record<string, unknown>[] | null {
  if (!Array.isArray(recu) || recu.length === 0) return null;
  const lignes: Record<string, unknown>[] = [];
  const vues = new Set<string>();
  for (const brute of recu) {
    const ligne = estUnObjet(brute) ? lireLesChamps([...forme.cles, ...forme.valeurs], brute) : null;
    if (ligne === null) return null;
    const cle = forme.cles.map((c) => ligne[c.nom]).join('|');
    if (vues.has(cle)) return null;
    // C3 : une alerte au-dessus du stock visé sonnerait sans arrêt.
    if (ligne.alerteM3 !== undefined && (ligne.alerteM3 as number) > (ligne.cibleM3 as number)) return null;
    vues.add(cle);
    lignes.push(ligne);
  }
  return lignes;
}

export interface ScieriePossible {
  id: number;
  distanceKm: number;
  essences: readonly string[];
  diametreMinCm: number;
  diametreMaxCm: number;
}

// D-0341 P1 : à la plus proche des scieries du joueur qui peut le scier ; sinon, à la plus proche.
export function scierieDuBoisSansDestination({ essence, diametreCm }: { essence: string; diametreCm: number }, scieries: ScieriePossible[]): number {
  const laPlusProche = (parmi: ScieriePossible[]) => parmi.reduce((a, b) => (b.distanceKm < a.distanceKm ? b : a)).id;
  const capables = scieries.filter((s) => s.essences.includes(essence) && diametreCm >= s.diametreMinCm && diametreCm <= s.diametreMaxCm);
  return laPlusProche(capables.length > 0 ? capables : scieries);
}

// Où C4 envoie le bois (D-0330 P4).
export function destinationsDeC4(): ('scierie' | 'depot')[] {
  return ['scierie', 'depot'];
}

// D-0329 P5 : chaque scierie du joueur a ses propres consignes, celles du scieur (D-0267). Celles de
// la vente et des camions valent pour tout son bois.
export const seRegleParScierie = (code: CodeConsigne): boolean => ['C2', 'C3', 'C6'].includes(code);

export function reglerUneConsigneDeScierie(consignesParScierie: Record<string, Consigne[]>, scierie: string, consigne: Consigne): Record<string, Consigne[]> {
  const autres = (consignesParScierie[scierie] ?? []).filter((c) => c.code !== consigne.code);
  return { ...consignesParScierie, [scierie]: [...autres, consigne] };
}

// Ce que le joueur envoie, vérifié ; null si le réglage est incomplet ou impossible.
// Une consigne éteinte n'a rien à remplir.
export function lireConsigne(recu: unknown, bois: BoisDuBassin): Consigne | null {
  if (!estUnObjet(recu) || typeof recu.active !== 'boolean' || !estUnObjet(recu.parametres)) return null;
  const code = CODES.find((c) => c === recu.code);
  if (code === undefined) return null;
  if (!recu.active) return { code, active: false, parametres: {} };
  const forme = formeDeLaConsigne(code, bois);
  const parametres = lireLesChamps(forme.champs, recu.parametres);
  if (parametres === null) return null;
  if (forme.lignes === undefined) return { code, active: true, parametres };
  const lignes = lireLesLignes(forme.lignes, recu.parametres.lignes);
  return lignes === null ? null : { code, active: true, parametres: { ...parametres, lignes } };
}
