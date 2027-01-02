// Éclaircie : prélever un volume dans les classes de diamètre.
//
// D-0121 : une éclaircie ne change pas la production totale P.
// D-0202 E1, E7 : quatre types (systématique, par le bas, par le haut, mixte),
// par le bas par défaut.
// D-0203 : chaque type vise un rapport Ve/V, `rapport_ve_v_cible`[type]
// (PARAMÈTRE, reçu en option) : volume moyen d'une tige enlevée divisé par
// le volume moyen d'une tige avant l'éclaircie (F2). Le prélèvement porte sur
// toutes les classes, avec une seule pondération croissante ou décroissante
// avec le diamètre, réglée pour atteindre la cible (F3). Si la cible est hors
// d'atteinte, on prélève au rapport le plus proche et le joueur est averti
// (F4). Le rapport obtenu est rendu pour être affiché (F5).
//
// Pondération choisie : la classe n reçoit le poids q^n (suite géométrique).
// q < 1 favorise les petites classes, q > 1 les grosses, q = 1 donne la même
// part partout (éclaircie systématique, D-0202 E2). On cherche q par dichotomie,
// ce qui est déterministe : mêmes opérations, mêmes résultats.

import { exponentielle } from '../calcul/fonctions';
import { volumeSurPied, type EtatParcelleIrreguliere, type EtatParcelleReguliere } from './croissance';
import { versM3ParHa, type VolumeParHa } from './grandeurs';

// Par le bas d'abord : c'est l'éclaircie par défaut.
export const MODES_D_ECLAIRCIE = ['par_le_bas', 'mixte', 'par_le_haut', 'systematique'] as const;
export type ModeEclaircie = (typeof MODES_D_ECLAIRCIE)[number];

export interface OptionsEclaircie {
  // `rapport_ve_v_cible`[type] (D-0203 F2).
  rapportCible: number;
  // `volume_moyen_arbre`[groupe][classe], en m³ (I-0060 D1) : sert à compter les tiges.
  volumeMoyenArbreM3: number[];
}

export interface ResultatEclaircie<E> {
  etat: E;
  preleveParClasse: VolumeParHa[];
  rapportObtenu: number;
  avertissement?: string;
}

// Bornes de la recherche : q va de e^-20 à e^20. Au-delà, le prélèvement ne
// change plus de façon visible : la cible est alors déclarée hors d'atteinte.
const LOG_Q_MAXIMAL = 20; // constante : borne de recherche, sans effet sur le jeu
const ETAPES_DE_DICHOTOMIE = 100; // constante : précision bien au-delà d'une unité de volume
const ECART_TOLERE = 1e-3; // constante : écart de rapport en dessous duquel la cible est atteinte

function tiges(volumesM3: number[], volumeMoyenArbreM3: number[]): number {
  return volumesM3.reduce((somme, v, classe) => somme + v / volumeMoyenArbreM3[classe], 0);
}

// Ve/V : volume moyen d'une tige enlevée / volume moyen d'une tige avant.
function rapportVeV(avant: number[], preleve: number[], volumeMoyenArbreM3: number[]): number {
  const total = (volumes: number[]) => volumes.reduce((a, b) => a + b, 0);
  const moyenEnleve = total(preleve) / tiges(preleve, volumeMoyenArbreM3);
  const moyenAvant = total(avant) / tiges(avant, volumeMoyenArbreM3);
  return moyenEnleve / moyenAvant;
}

// Prélèvement (non arrondi) de chaque classe pour une pondération q^n :
// part de la classe n = min(1, c × q^n), avec c réglé pour que le total
// prélevé vaille le volume demandé.
// Calcul exact : les classes se vident de la plus pesante à la moins pesante, et c se déduit
// de ce qui reste à prendre dans les autres.
function prelevementPondere(volumes: number[], volume: number, logQ: number): number[] {
  const poids = volumes.map((_, classe) => exponentielle(logQ * classe));
  const parPoids = volumes.map((_, classe) => classe).filter((classe) => volumes[classe] > 0).sort((a, b) => poids[b] - poids[a] || a - b);
  let resteAPrendre = volume;
  let vides = 0;
  let c = 0;
  for (; vides < parPoids.length; vides++) {
    let pese = 0;
    for (let i = vides; i < parPoids.length; i++) pese += volumes[parPoids[i]] * poids[parPoids[i]];
    c = resteAPrendre / pese;
    if (c * poids[parPoids[vides]] <= 1) break;
    resteAPrendre -= volumes[parPoids[vides]];
  }
  const entieres = new Set(parPoids.slice(0, vides));
  return volumes.map((v, classe) => (entieres.has(classe) ? v : v * Math.min(1, c * poids[classe])));
}

// Arrondit les prélèvements à l'unité en gardant le total exact et sans
// dépasser le volume d'une classe : on prend la partie entière, puis on
// distribue les unités restantes aux plus grandes parties décimales.
function arrondirPrelevements(preleves: number[], volumes: VolumeParHa[], volume: VolumeParHa): VolumeParHa[] {
  const entiers = preleves.map((p, classe) => Math.min(volumes[classe], Math.floor(p)));
  let reste = volume - entiers.reduce((a, b) => a + b, 0);
  const ordre = preleves
    .map((p, classe) => ({ classe, decimale: p - Math.floor(p) }))
    .sort((a, b) => b.decimale - a.decimale || a.classe - b.classe);
  for (const { classe } of ordre) {
    if (reste === 0) break;
    if (entiers[classe] < volumes[classe]) {
      entiers[classe] += 1;
      reste -= 1;
    }
  }
  return entiers;
}

function verifierDemande(etat: { volumeParClasse: VolumeParHa[] }, volume: VolumeParHa, options: OptionsEclaircie): void {
  if (!Number.isSafeInteger(volume) || volume <= 0) throw new RangeError(`volume à retirer refusé : ${volume}`);
  if (volume > volumeSurPied(etat)) {
    throw new RangeError(`volume à retirer (${volume}) supérieur au volume sur pied (${volumeSurPied(etat)})`);
  }
  if (!(options.rapportCible > 0)) throw new RangeError(`rapport Ve/V cible refusé : ${options.rapportCible}`);
  if (options.volumeMoyenArbreM3.length !== etat.volumeParClasse.length || options.volumeMoyenArbreM3.some((v) => !(v > 0))) {
    throw new RangeError('volume moyen d\'un arbre : une valeur positive par classe est attendue');
  }
}

// Le type d'éclaircie agit par sa cible (D-0203 F2) : c'est elle qui décide
// si la pondération favorise les petites ou les grosses classes.
export function eclaircir<E extends EtatParcelleReguliere | EtatParcelleIrreguliere>(
  etat: E,
  volume: VolumeParHa,
  mode: ModeEclaircie,
  options: OptionsEclaircie,
): ResultatEclaircie<E> {
  verifierDemande(etat, volume, options);
  const volumes = etat.volumeParClasse;
  const rapportPour = (logQ: number) =>
    rapportVeV(volumes, prelevementPondere(volumes, volume, logQ), options.volumeMoyenArbreM3);

  // Le rapport croît avec q : plus on pèse sur les grosses classes, plus la tige enlevée est grosse.
  let bas = -LOG_Q_MAXIMAL;
  let haut = LOG_Q_MAXIMAL;
  const rapportMinimal = rapportPour(bas);
  const rapportMaximal = rapportPour(haut);
  let logQ: number;
  if (options.rapportCible <= rapportMinimal) logQ = bas;
  else if (options.rapportCible >= rapportMaximal) logQ = haut;
  else {
    for (let i = 0; i < ETAPES_DE_DICHOTOMIE; i++) {
      const milieu = (bas + haut) / 2; // constante : dichotomie
      if (rapportPour(milieu) < options.rapportCible) bas = milieu;
      else haut = milieu;
    }
    logQ = (bas + haut) / 2; // constante : dichotomie
  }

  const preleveParClasse = arrondirPrelevements(prelevementPondere(volumes, volume, logQ), volumes, volume);
  const enM3 = (liste: VolumeParHa[]) => liste.map(versM3ParHa);
  const rapportObtenu = rapportVeV(enM3(volumes), enM3(preleveParClasse), options.volumeMoyenArbreM3);
  const resultat: ResultatEclaircie<E> = {
    etat: { ...etat, volumeParClasse: volumes.map((v, classe) => v - preleveParClasse[classe]) },
    preleveParClasse,
    rapportObtenu,
  };
  if (Math.abs(rapportObtenu - options.rapportCible) > ECART_TOLERE) {
    resultat.avertissement =
      `éclaircie ${mode} : le rapport Ve/V visé (${options.rapportCible}) est hors d'atteinte ` +
      `pour ce peuplement et ce volume ; rapport obtenu ${rapportObtenu.toFixed(2)}`; // constante : deux décimales affichées
  }
  return resultat;
}
