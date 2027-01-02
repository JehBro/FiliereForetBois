// Module « croissance » de l'ordonnanceur : fait pousser toutes les unités du bassin.
//
// Chaque premier du mois : croissance du mois (D-0183), avec l'effet année de chaque
// essence (D-0227 F1). Chaque 1er janvier, avant cela : le bilan de l'année finie,
// mortalité de fond (D-0227 F4, D-0287) puis bois mort (D-0227 F2).

import type { EtatDeDepart, PaquetDeBassin } from '../bassin/format';
import type { Decoupe, Redessin } from '../bassin/redessins';
import { ecartEnCloche } from '../calcul/cloche';
import { creerHasard, deriverGraine, tirerEntier } from '../hasard/hasard';
import { NOMBRE_DE_MOTS_32 } from '../hasard/mots32';
import type { ContexteDePas, ModuleDuNoyau } from '../ordonnanceur/ordonnanceur';
import { lireNombre, lireValeur, type Parametres } from '../parametres';
import { anneeDe, estPremierJourDeLAnnee, joursDuMois } from '../temps/calendrier';
import { uneAnnee, type BoisMort } from './bois-mort';
import { creerAttenteEnForet } from '../supply/attente-en-foret';
import { degradationDesEssences } from '../supply/degradation';
import { abattre, estAttaque, perdreLesVieuxChablis, sortirLesChablis, type CauseDeChablis, type Chablis } from './chablis';
import { changerDeTraitement, renouvelerEnRegulier, type TraitementChoisi } from './changement-de-traitement';
import { effetAnnee, effetAnneeDeLEssence } from './climat';
import {
  mortaliteDeFond,
  multiplicateurDeCroissance,
  pasMensuelIrregulier,
  pasMensuelRegulier,
  tauxDeMortaliteDeLAnnee,
  volumeSurPied,
  type EtatParcelleIrreguliere,
  type EtatParcelleReguliere,
} from './croissance';
import { apresUneEclaircie, type ClassesGagnees } from './gain-de-qualite';
import { depuisM3ParHa, type VolumeParHa } from './grandeurs';
import {
  groupeDeLEssence,
  lireDecomposition,
  lireEcartsDeLEffetAnnee,
  lireLoisDePeuplement,
  lireSensibilites,
  type LoisDePeuplement,
  type TypeDePeuplement,
} from './lois-du-fichier';
import type { ReglageDuJardinage } from './jardinage';
import { detacherLePeuplement, reunirLesPeuplements, viderLUnite } from './redessin-des-peuplements';

export interface UniteForestiere {
  id: string;
  type: TypeDePeuplement;
  surfaceM2: number;
  peuplement: EtatParcelleReguliere | EtatParcelleIrreguliere;
  essences: EtatDeDepart['essences'];
  boisMort: BoisMort;
  // Étouffés par la végétation, les jeunes arbres ne poussent pas avant ce jour (D-0292 P1).
  repriseLe?: number;
  // Dernière coupe qui a laissé le peuplement debout : elle freine le feu (D-0241 R1).
  eclaircieLe?: number;
  // Ce que ses éclaircies ont fait à la qualité du bois ; absent tant qu'elles n'ont rien changé (D-0202 E6).
  classesGagnees?: ClassesGagnees;
  // Ses coupes rases pendant la partie, pour le seuil de coupe d'un seul tenant (D-0387 P4).
  coupesRases?: CoupeRaseFaite[];
  // Le traitement que son propriétaire a choisi à la place de celui du départ (D-0233).
  conversion?: TraitementChoisi;
  // En futaie irrégulière, ce que son propriétaire a réglé (U-0020) ; absent tant qu'il suit la conduite par défaut.
  jardinage?: ReglageDuJardinage;
  // Tombés ou tués d'un coup, pas encore vendus ; absent quand il n'y en a pas.
  chablis?: Chablis[];
  // Morts depuis le 1er janvier, versés au bois mort à la fin de l'année.
  mortaliteDeLAnnee: VolumeParHa;
}

export interface CoupeRaseFaite {
  le: number;
  // Le propriétaire de la forêt ce jour-là.
  par: string;
  surfaceM2: number;
}

export interface EtatDeLaForet {
  region: string;
  // Une forêt réunie à une autre y reste, sans surface.
  unites: UniteForestiere[];
  // Absent tant que le joueur n'a rien redessiné (U-0167).
  redessins?: Redessin[];
}

const TOUT_LE_VOLUME = 10_000; // constante : parts d'essence en dix-millièmes
const JOURS_PAR_AN = 365; // constante : année de jeu, D-0183
const MOIS_PAR_AN = 12; // constante : calendrier
const MILLIEMES = 1000; // constante : indice de hauteur en millièmes (format de bassin)

// ---------------------------------------------------------------- état de départ

export function foretDeDepart(bassin: Pick<PaquetDeBassin, 'unites'>, region: string, parametres: Parametres): EtatDeLaForet {
  const initial = lireValeur(parametres, 'bois_mort_initial') as { sur_pied: number; au_sol: number };
  const boisMort: BoisMort = { surPied: depuisM3ParHa(initial.sur_pied), auSol: depuisM3ParHa(initial.au_sol) };
  const lois = lectureEnMemoire(parametres);
  const unites = bassin.unites.map((unite): UniteForestiere => {
    if (unite.depart === undefined) throw new Error(`unité ${unite.id} : pas d'état de départ dans le bassin`);
    const type = unite.type as TypeDePeuplement;
    const loi = lois(type, unite.depart.traitement === 'irregulier');
    return {
      id: unite.id,
      type,
      surfaceM2: unite.parcelles.reduce((total, p) => total + p.surfaceM2, 0),
      peuplement: peuplementDeDepart(unite.depart, loi),
      essences: unite.depart.essences,
      boisMort,
      mortaliteDeLAnnee: 0,
    };
  });
  return { region, unites };
}

function peuplementDeDepart(depart: EtatDeDepart, loi: LoisDePeuplement): UniteForestiere['peuplement'] {
  const { volumeParClasse } = depart;
  const fertilite = multiplicateurDeCroissance(depart.indiceDeHauteurMilliemes / MILLIEMES, loi.exposantDeFertilite);
  if (loi.traitement === 'irregulier') return { traitement: 'irregulier', groupe: loi.groupe, volumeParClasse, fertilite };
  return {
    traitement: depart.traitement === 'taillis' ? 'taillis' : 'regulier',
    ageJours: depart.ageJours!,
    // Comptée depuis le début de la partie.
    productionTotale: 0,
    volumeParClasse,
    fertilite,
    volumeDeDepart: volumeSurPied({ volumeParClasse }),
  };
}

// ---------------------------------------------------------------- module

export function creerCroissance(depart: () => EtatDeLaForet): ModuleDuNoyau {
  return {
    nom: 'croissance',
    rythme: 'mois',
    etatInitial: depart,
    agir: (etat, contexte) => pasDuMois(etat as EtatDeLaForet, contexte),
    executerOrdre: (etat, ordre, contexte) => executer(etat as EtatDeLaForet, ordre as unknown as OrdreALaForet, contexte),
  };
}

// U-0054 : une coupe prélève sur l'état du dernier pas mensuel. Seul ce module touche à la forêt.
export interface OrdreDePrelever {
  type: 'prelever';
  unite: number; // rang de l'unité dans la forêt
  prelevement: VolumeParHa[];
  // Coupe finale ou coupe de taillis : le peuplement repart de l'âge zéro.
  repartDeZero: boolean;
  // Pour une éclaircie : part du volume restant qui gagne une classe de qualité.
  gainDeQualite?: number;
  // Jour où les jeunes arbres se mettent vraiment à pousser, quand personne ne les dégage.
  repriseLe?: number;
  // Pour une coupe finale : qui coupe, et quelle surface.
  coupeRase?: Omit<CoupeRaseFaite, 'le'>;
}

export type OrdreALaForet =
  | OrdreDePrelever
  // Une tempête touche des milliers d'unités : un seul ordre pour toutes. `repriseLe` ne sert que
  // si tout est tombé.
  | { type: 'abattre'; cause: CauseDeChablis; coups: { unite: number; parts: Record<string, number>; repriseLe?: number }[] }
  | { type: 'attaquer_les_pins_au_sol'; unites: number[] }
  // `joursGagnes` : le retard que prenaient les jeunes plants étouffés.
  | { type: 'degager'; unite: number; joursGagnes: number }
  | { type: 'changer_de_traitement'; unite: number }
  // null : revenir à la conduite par défaut.
  | { type: 'regler_le_jardinage'; unite: number; reglage: ReglageDuJardinage | null }
  // D-0333 P1 : la surface d'une place de dépôt sort de la production.
  | { type: 'sortir_de_la_production'; unite: number; surfaceM2: number }
  | { type: 'sortir_les_chablis'; unite: number; part: number }
  | { type: 'reunir'; unite: number; avec: number }
  | ({ type: 'detacher'; unite: number } & Decoupe);

function executer(foret: EtatDeLaForet, ordre: OrdreALaForet, { jourDeJeu: jour, parametres }: Pick<ContexteDePas, 'jourDeJeu' | 'parametres'>): EtatDeLaForet {
  if (ordre.type === 'prelever') return prelever(foret, ordre, jour, parametres);
  if (ordre.type === 'reunir' || ordre.type === 'detacher') return redessiner(foret, ordre, jour);
  const unites = [...foret.unites];
  if (ordre.type === 'sortir_de_la_production') unites[ordre.unite] = { ...unites[ordre.unite], surfaceM2: unites[ordre.unite].surfaceM2 - ordre.surfaceM2 };
  else if (ordre.type === 'sortir_les_chablis') unites[ordre.unite] = sortirLesChablis(unites[ordre.unite], ordre.part);
  else if (ordre.type === 'attaquer_les_pins_au_sol') {
    for (const unite of ordre.unites) unites[unite] = { ...unites[unite], chablis: unites[unite].chablis!.map((c) => ({ ...c, pinsAttaques: true })) };
  } else if (ordre.type === 'degager') {
    const { repriseLe, ...degagee } = unites[ordre.unite];
    const suivante = repriseLe === undefined ? jour : repriseLe - ordre.joursGagnes;
    unites[ordre.unite] = suivante <= jour ? degagee : { ...degagee, repriseLe: suivante };
  } else if (ordre.type === 'regler_le_jardinage') {
    const { jardinage: _avant, ...sansReglage } = unites[ordre.unite];
    unites[ordre.unite] = ordre.reglage === null ? sansReglage : { ...sansReglage, jardinage: ordre.reglage };
  } else if (ordre.type === 'changer_de_traitement') unites[ordre.unite] = changerDeTraitement(unites[ordre.unite], lectureEnMemoire(parametres));
  else for (const { unite, parts, repriseLe } of ordre.coups) unites[unite] = abattre(unites[unite], parts, ordre.cause, jour, repriseLe);
  return { ...foret, unites };
}

// Les peuplements et la liste des redessins changent ensemble : le monde de la partie se lit dans la liste.
function redessiner(foret: EtatDeLaForet, ordre: Extract<OrdreALaForet, { type: 'reunir' | 'detacher' }>, jour: number): EtatDeLaForet {
  const unites = [...foret.unites];
  const { unite } = ordre;
  const redessins = foret.redessins ?? [];
  if (ordre.type === 'reunir') {
    unites[unite] = reunirLesPeuplements(unites[unite], unites[ordre.avec], jour);
    unites[ordre.avec] = viderLUnite(unites[ordre.avec]);
    return { ...foret, unites, redessins: [...redessins, ordre] };
  }
  const nouvelle = unites.length;
  const { reste, detachee } = detacherLePeuplement(unites[unite], ordre.surfaceM2, nouvelle);
  unites[unite] = reste;
  return { ...foret, unites: [...unites, detachee], redessins: [...redessins, { ...ordre, nouvelle }] };
}

function prelever(foret: EtatDeLaForet, ordre: OrdreDePrelever, jour: number, parametres: Parametres): EtatDeLaForet {
  const unites = [...foret.unites];
  const { eclaircieLe: _eclaircie, classesGagnees: avant, ...unite } = unites[ordre.unite];
  const classesGagnees = ordre.gainDeQualite ? apresUneEclaircie(avant, ordre.gainDeQualite) : avant;
  const eclaircie = ordre.repartDeZero ? {} : { eclaircieLe: jour, ...(classesGagnees === undefined ? {} : { classesGagnees }) };
  const retard = ordre.repartDeZero && ordre.repriseLe !== undefined ? { repriseLe: ordre.repriseLe } : {};
  // Toute la forêt est coupée : ce qui l'avait été avant est dessous.
  const coupeRase = ordre.coupeRase === undefined ? {} : { coupesRases: [{ le: jour, ...ordre.coupeRase }] };
  const coupee = { ...unite, ...eclaircie, ...retard, ...coupeRase, peuplement: apresLaCoupe(unite.peuplement, ordre) };
  unites[ordre.unite] = ordre.repartDeZero && unite.conversion === 'regulier' ? renouvelerEnRegulier(coupee, lectureEnMemoire(parametres)) : coupee;
  return { ...foret, unites };
}

function apresLaCoupe(peuplement: UniteForestiere['peuplement'], ordre: OrdreDePrelever): UniteForestiere['peuplement'] {
  const volumeParClasse = peuplement.volumeParClasse.map((volume, classe) => volume - ordre.prelevement[classe]);
  if (volumeParClasse.some((v) => v < 0)) throw new RangeError(`unité ${ordre.unite} : prélèvement supérieur au volume sur pied`);
  if (peuplement.traitement === 'irregulier' || !ordre.repartDeZero) return { ...peuplement, volumeParClasse };
  // Le volume de départ était celui du peuplement coupé : le suivant n'en hérite pas.
  const { volumeDeDepart: _coupe, ...reste } = peuplement;
  return { ...reste, ageJours: 0, productionTotale: 0, volumeParClasse };
}

function pasDuMois(foret: EtatDeLaForet, contexte: ContexteDePas): EtatDeLaForet {
  const { jourDeJeu, parametres } = contexte;
  const lois = lectureEnMemoire(parametres);
  // Au premier jour de la partie, aucune année n'est encore finie.
  const anneeFinie = estPremierJourDeLAnnee(jourDeJeu) && jourDeJeu > 0 ? bilanDeLAnnee(foret, contexte, lois) : foret.unites;
  const effets = effetsDeLAnnee(foret.region, contexte);
  const jours = joursDuMois(jourDeJeu);
  const unites = anneeFinie.map((unite) => {
    if (unite.surfaceM2 === 0 || (unite.repriseLe !== undefined && unite.repriseLe > jourDeJeu)) return unite;
    const loi = lois(unite.type, unite.peuplement.traitement === 'irregulier');
    const { etat, mortalite } = pousser(unite.peuplement, loi, { joursDuMois: jours, effetAnnee: effets(unite.essences) });
    return { ...unite, peuplement: etat, mortaliteDeLAnnee: unite.mortaliteDeLAnnee + mortalite };
  });
  return { ...foret, unites };
}

export function pousser(peuplement: UniteForestiere['peuplement'], loi: LoisDePeuplement, mois: { joursDuMois: number; effetAnnee: number }) {
  if (peuplement.traitement === 'irregulier' && loi.traitement === 'irregulier') return pasMensuelIrregulier(peuplement, loi.taux, loi.tranches, mois);
  if (peuplement.traitement !== 'irregulier' && loi.traitement === 'par_age') return pasMensuelRegulier(peuplement, loi.lois, mois);
  throw new Error('les lois lues ne sont pas celles du traitement de l\'unité');
}

// L'année finie : mortalité de fond, puis tout ce qui est mort rejoint le bois mort.
function bilanDeLAnnee(foret: EtatDeLaForet, contexte: ContexteDePas, lois: Lecture): UniteForestiere[] {
  const { graine, parametres } = contexte;
  const annee = anneeDe(contexte.jourDeJeu) - 1;
  const reglages = { cvMortalite: lireNombre(parametres, 'cv_mortalite'), sensibMortaliteSecheresse: lireNombre(parametres, 'sensib_mortalite_secheresse') };
  // Le z de la région est celui de l'effet année (D-0227 F4), quel que soit l'écart-type.
  const zRegion = effetAnnee(graine, foret.region, annee, 1) - 1;
  const tauxChute = lireNombre(parametres, 'taux_chute_bois_mort');
  const decomposition = enMemoire((essence: string) => lireDecomposition(parametres, essence));
  const attente = creerAttenteEnForet(degradationDesEssences(parametres));
  const estPerdu = (chablis: Chablis) => chablis.essences.every((e) => attente.plusBonARien(e.essence, chablis.depuis, contexte.jourDeJeu, estAttaque(chablis, e.essence)));
  return foret.unites.map((avecChablis) => {
    const { unite, perdu: chablisNonExploites } = perdreLesVieuxChablis(avecChablis, estPerdu);
    const loi = lois(unite.type, unite.peuplement.traitement === 'irregulier');
    const taux = tauxDeMortaliteDeLAnnee(loi.tauxDeMortalite, zDeLUnite(graine, unite.id, annee), zRegion, reglages);
    const { etat, mortalite } = mortaliteDeFond(unite.peuplement, Math.min(1, taux), unite.mortaliteDeLAnnee);
    const apports = { mortalite: unite.mortaliteDeLAnnee + mortalite, chablisNonExploites, remanents: 0 };
    const k = moyenneParEssence(unite.essences, decomposition);
    return { ...unite, peuplement: etat, mortaliteDeLAnnee: 0, boisMort: uneAnnee(unite.boisMort, apports, { tauxChute, k }) };
  });
}

function zDeLUnite(graine: number, unite: string, annee: number): number {
  let hasard = creerHasard(deriverGraine(graine, `mortalite:${unite}`, annee));
  return ecartEnCloche(() => {
    const tirage = tirerEntier(hasard, 0, NOMBRE_DE_MOTS_32 - 1);
    hasard = tirage.etat;
    return tirage.valeur / NOMBRE_DE_MOTS_32;
  });
}

// Effet de l'année sur une unité : moyenne de celui de ses essences, selon leur volume.
function effetsDeLAnnee(region: string, contexte: ContexteDePas): (essences: UniteForestiere['essences']) => number {
  const { graine, jourDeJeu, parametres } = contexte;
  const sensibilites = lireSensibilites(parametres);
  const ecarts = lireEcartsDeLEffetAnnee(parametres, region);
  const effet = enMemoire((essence: string) => {
    if (sensibilites[essence] === undefined) throw new Error(`sensibilité au climat absente pour « ${essence} »`);
    return effetAnneeDeLEssence(graine, region, anneeDe(jourDeJeu), ecarts[groupeDeLEssence(essence)], sensibilites[essence]);
  });
  return (essences) => Math.max(0, moyenneParEssence(essences, effet));
}

function moyenneParEssence(essences: UniteForestiere['essences'], valeur: (essence: string) => number): number {
  return essences.reduce((somme, e) => somme + valeur(e.essence) * e.dixMilliemes, 0) / TOUT_LE_VOLUME;
}

// ---------------------------------------------------------------- lecture

type Lecture = (type: TypeDePeuplement, irregulier: boolean) => LoisDePeuplement;

// Des milliers d'unités partagent huit lois : chacune n'est lue qu'une fois par pas.
export function lectureEnMemoire(parametres: Parametres): Lecture {
  const lue = enMemoire((cle: string) => lireLoisDePeuplement(parametres, cle.charAt(0) as TypeDePeuplement, cle.endsWith('i')));
  return (type, irregulier) => lue(`${type}${irregulier ? 'i' : 'r'}`);
}

function enMemoire<V>(calculer: (cle: string) => V): (cle: string) => V {
  const connues = new Map<string, V>();
  return (cle) => {
    const connue = connues.get(cle);
    if (connue !== undefined) return connue;
    const valeur = calculer(cle);
    connues.set(cle, valeur);
    return valeur;
  };
}
