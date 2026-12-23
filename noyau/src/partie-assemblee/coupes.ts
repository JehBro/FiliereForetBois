// Ce qu'une unité donne si on la coupe aujourd'hui, et ce que ce bois vaut.

import { eclaircir } from '../foret/eclaircie';
import { couperEnJardinant } from '../foret/jardinage';
import { repartitionA, volumeSurPied, type EtatParcelleIrreguliere, type EtatParcelleReguliere } from '../foret/croissance';
import { versM3, versM3ParHa, type Volume, type VolumeParHa } from '../foret/grandeurs';
import { lireLoisDePeuplement, type GroupeDEssences, type TypeDePeuplement } from '../foret/lois-du-fichier';
import type { UniteForestiere } from '../foret/module-croissance';
import { lireNombre, lireTable, lireValeur, valeurDeLaTable, type Parametres } from '../parametres';
import type { Centimes } from '../argent/argent';
import type { Monde } from './monde';

export interface Coupe {
  prelevement: VolumeParHa[];
  repartDeZero: boolean;
}

export type Usage = 'sciage' | 'industrie';

// Une partie d'un lot : une essence pour un usage.
export interface Composant {
  essence: string;
  usage: Usage;
  volume: Volume;
}

const JOURS_PAR_AN = 365; // constante : année de jeu, D-0183
const M2_PAR_HA = 10_000; // constante : unité de surface
const TOUT_LE_VOLUME = 10_000; // constante : parts d'essence en dix-millièmes
const CLE_DU_GROUPE: Record<GroupeDEssences, string> = { feuillus: 'feuillus', resineux: 'résineux' };

function essencePrincipale(unite: UniteForestiere): string {
  return unite.essences.reduce((plus, e) => (e.dixMilliemes > plus.dixMilliemes ? e : plus)).essence;
}

// null : rien à couper aujourd'hui.
export function coupePossible(unite: UniteForestiere, monde: Monde, p: Parametres): Coupe | null {
  const { peuplement } = unite;
  const surPied = volumeSurPied(peuplement);
  if (surPied === 0) return null;
  if (peuplement.traitement === 'irregulier') return coupeJardinee(unite.type, peuplement, p);
  if (peuplement.traitement === 'taillis') {
    const mur = peuplement.ageJours >= monde.valeurs.ageCoupeTaillisAnnees * JOURS_PAR_AN;
    return mur ? { prelevement: [...peuplement.volumeParClasse], repartDeZero: true } : null;
  }
  if (estMur(unite, peuplement, monde)) return { prelevement: [...peuplement.volumeParClasse], repartDeZero: true };
  return eclaircie(unite, peuplement, monde, p);
}

// R-21, point 2 : diamètre moyen, pondéré par le volume, au diamètre d'exploitabilité.
function estMur(unite: UniteForestiere, peuplement: EtatParcelleReguliere, monde: Monde): boolean {
  const somme = peuplement.volumeParClasse.reduce((s, v, classe) => s + v * monde.diametresCm[classe], 0);
  const seuil = valeurDeLaTable(monde.valeurs.diametreExploitabiliteCm, essencePrincipale(unite), 'diametre_exploitabilite_cm');
  return somme >= seuil * volumeSurPied(peuplement);
}

// D-0202 E7 : par le bas par défaut, au taux de prélèvement par défaut.
function eclaircie(unite: UniteForestiere, peuplement: EtatParcelleReguliere, monde: Monde, p: Parametres): Coupe | null {
  const volume = Math.round(volumeSurPied(peuplement) * valeurDeLaTable(lireTable(p, 'taux_prelevement'), 'defaut', 'taux_prelevement'));
  if (volume === 0) return null;
  const arbres = (lireValeur(p, 'volume_moyen_arbre') as Record<string, Record<string, number>>)[CLE_DU_GROUPE[monde.essences[essencePrincipale(unite)].groupe]];
  const { preleveParClasse } = eclaircir(peuplement, volume, 'par_le_bas', {
    rapportCible: valeurDeLaTable(lireTable(p, 'rapport_ve_v_cible'), 'par_le_bas', 'rapport_ve_v_cible'),
    volumeMoyenArbreM3: monde.diametresCm.map((d) => arbres[String(d)]),
  });
  return { prelevement: preleveParClasse, repartDeZero: false };
}

// D-0227 F3 : l'excédent au-dessus de la répartition visée au capital actuel.
function coupeJardinee(type: TypeDePeuplement, peuplement: EtatParcelleIrreguliere, p: Parametres): Coupe | null {
  const loi = lireLoisDePeuplement(p, type, true);
  if (loi.traitement !== 'irregulier') return null;
  const surPied = volumeSurPied(peuplement);
  const cible = repartitionA(versM3ParHa(surPied), loi.tranches).map((part) => Math.round(part * surPied));
  const { preleveParClasse } = couperEnJardinant(peuplement, cible, { ordre: 'gros_d_abord', prelevementMax: lireNombre(p, 'prelevement_max_jardinage') });
  return preleveParClasse.some((v) => v > 0) ? { prelevement: preleveParClasse, repartDeZero: false } : null;
}

// Ce que le prélèvement devient : bois de sciage ou bois d'industrie, par essence. Les
// essences ont la même part dans chaque classe de diamètre (D-0188).
export function composer(prelevement: VolumeParHa[], essences: UniteForestiere['essences'], surfaceM2: number, monde: Monde): Composant[] {
  const composants: Composant[] = [];
  for (const { essence, dixMilliemes } of essences) {
    const { scie, groupe } = monde.essences[essence];
    const volumes: Record<Usage, number> = { sciage: 0, industrie: 0 };
    prelevement.forEach((volume, classe) => {
      const sciable = scie !== undefined && monde.diametresCm[classe] >= monde.valeurs.diametreMinSciageCm[groupe];
      volumes[sciable ? 'sciage' : 'industrie'] += volume;
    });
    for (const usage of ['sciage', 'industrie'] as const) {
      const volume = Math.round(((volumes[usage] * dixMilliemes) / TOUT_LE_VOLUME) * (surfaceM2 / M2_PAR_HA));
      if (volume > 0) composants.push({ essence, usage, volume });
    }
  }
  return composants;
}

export function volumeTotal(composants: { volume: Volume }[]): Volume {
  return composants.reduce((total, c) => total + c.volume, 0);
}

// Valeur sur pied aux yeux du propriétaire. Le bois d'industrie n'a pas de cote sur pied
// (R-21, point 7) : il y compte pour ce qu'un industriel en paierait, exploitation déduite,
// et pour rien quand l'exploitation coûte plus que le bois.
export function estimer(lot: { composants: Composant[]; exploitationM3: Centimes }, indices: Record<string, Centimes>, monde: Monde): Centimes {
  const valeur = lot.composants.reduce((total, c) => {
    const { scie, prixIndustrieM3 } = monde.essences[c.essence];
    const prixM3 = c.usage === 'sciage' && scie !== undefined ? indices[scie.prixSurPied] : Math.max(0, prixIndustrieM3 - lot.exploitationM3);
    return total + versM3(c.volume) * prixM3;
  }, 0);
  return Math.round(valeur);
}
