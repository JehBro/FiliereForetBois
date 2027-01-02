// Ce qu'une unité donne si on la coupe aujourd'hui, et ce que ce bois vaut.

import { chablisAVendre, estAttaque, estUnPin } from '../foret/chablis';
import { diametreMoyen, exploitable, groupeDePlantation, taillisACouper } from '../foret/coupe-finale';
import { eclaircir, MODES_D_ECLAIRCIE, type ModeEclaircie } from '../foret/eclaircie';
import { avecLeGain, type ClassesGagnees } from '../foret/gain-de-qualite';
import { couperEnJardinant, jardinageParDefaut, type ReglageDuJardinage } from '../foret/jardinage';
import { repartitionA, volumeSurPied, type EtatParcelleIrreguliere, type EtatParcelleReguliere } from '../foret/croissance';
import { versM3, versM3ParHa, type Volume, type VolumeParHa } from '../foret/grandeurs';
import { lireLoisDePeuplement, type GroupeDEssences, type TypeDePeuplement } from '../foret/lois-du-fichier';
import type { UniteForestiere } from '../foret/module-croissance';
import { lireNombre, lireTable, lireValeur, valeurDeLaTable, type Parametres } from '../parametres';
import { depuisEuros, type Centimes } from '../argent/argent';
import { voieDeVenteDUnLot } from '../marche/voie-de-vente';
import type { ClasseQualite } from '../supply/stocks';
import { facteurDeQualite } from './bois-du-bassin';
import type { Monde } from './monde';

export interface Coupe {
  prelevement: VolumeParHa[];
  repartDeZero: boolean;
  // Comment elle choisit les arbres ; absent pour une coupe finale ou une futaie irrégulière.
  eclaircie?: Eclaircie;
  // Les arbres déjà au sol ou morts, sans toucher aux autres ; `prelevement` est alors vide.
  chablis?: true;
}

// U-0019, D-0202 E1 : le type d'éclaircie et la part du volume sur pied qu'elle enlève.
export interface ChoixDEclaircie {
  mode: ModeEclaircie;
  taux: number;
}

export interface Eclaircie extends ChoixDEclaircie {
  // Volume moyen d'un arbre enlevé, sur celui d'un arbre d'avant l'éclaircie (D-0203 F5).
  rapportObtenu: number;
  // D-0203 F4 : trop peu de petits ou de gros arbres pour tenir le rapport que vise ce type.
  cibleManquee: boolean;
}

// `revente` : du bois d'œuvre que sa scierie ne scie pas ; elle le revend au bord de la route (D-0404 P2).
export type Usage = 'sciage' | 'industrie' | 'revente';

// Part d'un lot quand la coupe se vend en plusieurs lots égaux (D-0295 P1).
export function partEgale(volumes: VolumeParHa[], nombre: number): VolumeParHa[] {
  return volumes.map((v) => Math.round(v / nombre));
}

// Une partie d'un lot : une essence pour un usage.
export interface Composant {
  essence: string;
  usage: Usage;
  volume: Volume;
  // Arbres morts avant la coupe : leur bois se dégrade depuis ce jour (D-0206).
  mortLe?: number;
  // Ce que les éclaircies passées ont fait à la qualité de ce bois (D-0202 E6).
  classesGagnees?: ClassesGagnees;
  // Sa qualité, quand ce n'est pas celle de son essence. Pour un arbre mort : ce qu'il en restera à l'arrivée, classe par classe, tel qu'on l'estime avant de l'acheter (D-0331 P2).
  qualites?: Record<ClasseQualite, number>;
  // Tués par les scolytes (D-0231 S6).
  attaque?: true;
  // Pour du bois à revendre : ce qu'elle en attendait le jour de l'achat, transport payé, travaux non déduits.
  reventeM3?: Centimes;
}

// Remis en vente, le bois à revendre redevient du bois d'œuvre : son prochain acheteur peut le scier.
export function aVendreEntier(composant: Composant): Composant {
  const { reventeM3: _, ...c } = composant;
  return c.usage === 'revente' ? { ...c, usage: 'sciage' } : c;
}

// Ce que rapporte sans passer par la scie le bois d'un chantier acheté, au bord de la route.
export const prixAuBordM3 = ({ essence, reventeM3 }: Composant, monde: Monde): Centimes => reventeM3 ?? monde.essences[essence].prixIndustrieM3;

const JOURS_PAR_AN = 365; // constante : année de jeu, D-0183
const M2_PAR_HA = 10_000; // constante : unité de surface
const TOUT_LE_VOLUME = 10_000; // constante : parts d'essence en dix-millièmes
const CLE_DU_GROUPE: Record<GroupeDEssences, string> = { feuillus: 'feuillus', resineux: 'résineux' };

function essencePrincipale(unite: UniteForestiere): string {
  return unite.essences.reduce((plus, e) => (e.dixMilliemes > plus.dixMilliemes ? e : plus)).essence;
}

// null : rien à couper aujourd'hui.
export function coupePossible(unite: UniteForestiere, monde: Monde, p: Parametres, choix?: ChoixDEclaircie): Coupe | null {
  const { peuplement } = unite;
  const surPied = volumeSurPied(peuplement);
  if (surPied === 0) return null;
  if (peuplement.traitement === 'irregulier') return coupeJardinee(unite.type, peuplement, unite.jardinage ?? jardinageParDefaut(p), p);
  if (estMure(unite, monde, p)) return { prelevement: [...peuplement.volumeParClasse], repartDeZero: true };
  return peuplement.traitement === 'taillis' ? null : eclaircie(unite, peuplement, choix ?? eclaircieParDefaut(p), monde, p);
}

// D-0288 P2 : prête pour sa coupe finale, ou taillis assez vieux. Un taillis se juge à son
// âge ; une futaie, à son diamètre moyen pondéré par le volume.
export function estMure(unite: UniteForestiere, monde: Monde, p: Parametres): boolean {
  const { peuplement } = unite;
  if (peuplement.traitement === 'irregulier' || volumeSurPied(peuplement) === 0) return false;
  if (peuplement.traitement === 'taillis') return taillisACouper(peuplement.ageJours / JOURS_PAR_AN, monde.valeurs.ageCoupeTaillisAnnees);
  const seuil = valeurDeLaTable(monde.valeurs.diametreExploitabiliteCm, essencePrincipale(unite), 'diametre_exploitabilite_cm');
  const gros = exploitable(diametreMoyen(peuplement.volumeParClasse.map((volume, classe) => ({ volume, diametreCm: monde.diametresCm[classe] }))), seuil);
  return gros && !diametresDUnJeunePeuplement(unite, peuplement.ageJours / JOURS_PAR_AN, p);
}

// D-0308 P5 : les relevés de l'IGN sur les peuplements les plus jeunes comptent aussi les vieux
// arbres gardés à la coupe. Un semis d'un an paraît alors fait de gros bois : son diamètre ne
// dit rien avant la deuxième tranche d'âge de repartition_diametres.
function diametresDUnJeunePeuplement({ type }: UniteForestiere, ageAnnees: number, p: Parametres): boolean {
  const loi = lireLoisDePeuplement(p, type, false);
  return loi.traitement === 'par_age' && ageAnnees < loi.lois.repartitionCroissance[1].reference;
}

const tauxDePrelevement = (p: Parametres, lequel: 'minimum' | 'defaut' | 'maximum'): number => valeurDeLaTable(lireTable(p, 'taux_prelevement'), lequel, 'taux_prelevement');

// D-0202 E7.
export const eclaircieParDefaut = (p: Parametres): ChoixDEclaircie => ({ mode: 'par_le_bas', taux: tauxDePrelevement(p, 'defaut') });

// Ce que l'écran propose au joueur, du plus léger au plus fort pour chaque type.
export const eclairciesAuChoix = (p: Parametres): ChoixDEclaircie[] =>
  MODES_D_ECLAIRCIE.flatMap((mode) => intensitesDEclaircie(p).map((taux) => ({ mode, taux })));

// D-0403 P1 : trois intensités, aucune entre elles.
export const intensitesDEclaircie = (p: Parametres): number[] => (['minimum', 'defaut', 'maximum'] as const).map((lequel) => tauxDePrelevement(p, lequel));

export const intensitePermise = (taux: number, p: Parametres): boolean => intensitesDEclaircie(p).includes(taux);

// Part du volume restant qui gagne une classe de qualité (D-0202 E6, D-0249).
export const gainDeQualite = (mode: ModeEclaircie, p: Parametres): number => valeurDeLaTable(lireTable(p, 'effet_qualite_eclaircie'), mode, 'effet_qualite_eclaircie');

const volumeDEclaircie = (peuplement: EtatParcelleReguliere, taux: number): VolumeParHa => Math.round(volumeSurPied(peuplement) * taux);

// Volume que donnerait la coupe d'aujourd'hui, sans chercher quels arbres enlever : c'est
// ce calcul qui coûte cher, et il ne change pas le total.
export function volumeDeLaCoupePossible(unite: UniteForestiere, monde: Monde, p: Parametres): Volume {
  const { peuplement } = unite;
  if (volumeSurPied(peuplement) === 0) return 0;
  const parEclaircie = peuplement.traitement === 'regulier' && !estMure(unite, monde, p);
  const parHa = parEclaircie
    ? volumeDEclaircie(peuplement, eclaircieParDefaut(p).taux)
    : (coupePossible(unite, monde, p)?.prelevement ?? []).reduce((somme, v) => somme + v, 0);
  return Math.round(parHa * (unite.surfaceM2 / M2_PAR_HA));
}

function eclaircie(unite: UniteForestiere, peuplement: EtatParcelleReguliere, { mode, taux }: ChoixDEclaircie, monde: Monde, p: Parametres): Coupe | null {
  const volume = volumeDEclaircie(peuplement, taux);
  if (volume === 0) return null;
  const arbres = (lireValeur(p, 'volume_moyen_arbre') as Record<string, Record<string, number>>)[CLE_DU_GROUPE[monde.essences[essencePrincipale(unite)].groupe]];
  const { preleveParClasse, rapportObtenu, avertissement } = eclaircir(peuplement, volume, mode, {
    rapportCible: valeurDeLaTable(lireTable(p, 'rapport_ve_v_cible'), mode, 'rapport_ve_v_cible'),
    volumeMoyenArbreM3: monde.classesDeDiametre.map((nom) => arbres[nom]),
  });
  return { prelevement: preleveParClasse, repartDeZero: false, eclaircie: { mode, taux, rapportObtenu, cibleManquee: avertissement !== undefined } };
}

// D-0227 F3 : l'excédent au-dessus de la répartition visée au capital actuel.
function coupeJardinee(type: TypeDePeuplement, peuplement: EtatParcelleIrreguliere, reglage: ReglageDuJardinage, p: Parametres): Coupe | null {
  const loi = lireLoisDePeuplement(p, type, true);
  if (loi.traitement !== 'irregulier') return null;
  const surPied = volumeSurPied(peuplement);
  const cible = repartitionA(versM3ParHa(surPied), loi.tranches).map((part) => Math.round(part * surPied));
  const { preleveParClasse } = couperEnJardinant(peuplement, cible, reglage);
  return preleveParClasse.some((v) => v > 0) ? { prelevement: preleveParClasse, repartDeZero: false } : null;
}

// D-0288 P3 : les feuillus se régénèrent seuls, sauf le peuplier ; et, après un feu, parfois le pin.
export function partNaturelle({ essences }: UniteForestiere, monde: Monde, pinRessemeSeul: boolean): number {
  const seule = (essence: string) => groupeDePlantation(essence, monde.essences[essence].groupe) === 'feuillus' || (pinRessemeSeul && estUnPin(essence));
  return essences.reduce((s, { essence, dixMilliemes }) => (seule(essence) ? s + dixMilliemes : s), 0) / TOUT_LE_VOLUME;
}

// D-0288 P3 : ce que coûte le renouvellement après une coupe finale, chaque essence pour sa
// part de la surface. Un taillis repart de ses souches.
export function coutDeRenouvellement(unite: UniteForestiere, monde: Monde): Centimes {
  if (unite.peuplement.traitement === 'taillis') return 0;
  const parHa = unite.essences.reduce((total, { essence, dixMilliemes }) => {
    const groupe = groupeDePlantation(essence, monde.essences[essence].groupe);
    return total + (monde.plantation.coutDePlantationHa(groupe) * dixMilliemes) / TOUT_LE_VOLUME;
  }, 0);
  return depuisEuros(parHa * (unite.surfaceM2 / M2_PAR_HA));
}

// D-0292 P1 : dégager les jeunes plants de la végétation qui les étouffe.
export const coutDuDegagement = (unite: UniteForestiere, monde: Monde): Centimes =>
  (unite.peuplement.traitement === 'taillis' ? 0 : Math.round(monde.valeurs.coutDeDegagementHa * (unite.surfaceM2 / M2_PAR_HA)));

// Rien tant que les éclaircies n'ont rien changé : son bois a la qualité moyenne de son essence.
const qualiteGagnee = (essence: string, { classesGagnees }: UniteForestiere, monde: Monde): Pick<Composant, 'classesGagnees' | 'qualites'> =>
  (classesGagnees === undefined ? {} : { classesGagnees, qualites: avecLeGain(monde.essences[essence].qualites, classesGagnees) });

// La qualité de ce bois sur pied, avant qu'un arbre mort ne se dégrade.
export const qualitesSurPied = ({ essence, classesGagnees }: Pick<Composant, 'essence' | 'classesGagnees'>, monde: Monde): Record<ClasseQualite, number> => avecLeGain(monde.essences[essence].qualites, classesGagnees);

// Ce que le prélèvement devient : bois de sciage ou bois d'industrie, par essence. Les
// essences ont la même part dans chaque classe de diamètre (D-0188).
export function composer(prelevement: VolumeParHa[], unite: UniteForestiere, monde: Monde): Composant[] {
  const taillis = unite.peuplement.traitement === 'taillis';
  const composants: Composant[] = [];
  for (const { essence, dixMilliemes } of unite.essences) {
    // D-0288 P7 : un taillis et les essences sans débouché de sciage partent en industrie.
    const seScie = !taillis && monde.essences[essence].scie !== undefined;
    const total = prelevement.reduce((s, v) => s + v, 0);
    const sciage = seScie ? prelevement.reduce((s, v, classe) => s + v * monde.partsSciables[essence][classe], 0) : 0;
    const volumes: Record<'sciage' | 'industrie', number> = { sciage, industrie: total - sciage };
    for (const usage of ['sciage', 'industrie'] as const) {
      const volume = Math.round(((volumes[usage] * dixMilliemes) / TOUT_LE_VOLUME) * (unite.surfaceM2 / M2_PAR_HA));
      if (volume > 0) composants.push({ essence, usage, volume, ...(usage === 'sciage' ? qualiteGagnee(essence, unite, monde) : {}) });
    }
  }
  return composants;
}

// Les arbres tombés ou tués, encore bons à vendre ; `part` quand ils font plusieurs lots. Leur
// qualité s'estime pour le jour où le bois sortirait de la forêt.
export function composerLesChablis(unite: UniteForestiere, monde: Monde, part = 1, sortieLe?: number): Composant[] {
  return chablisAVendre(unite).flatMap((chablis) => {
    const { volumeParClasse, essences, classesGagnees, depuis } = chablis;
    return composer(volumeParClasse.map((v) => Math.round(v * part)), { ...unite, essences, classesGagnees }, monde).map((c): Composant => {
      const attaque = estAttaque(chablis, c.essence);
      const estimee = sortieLe !== undefined && c.usage === 'sciage' ? { qualites: monde.attente.qualitesApres(qualitesSurPied(c, monde), c.essence, depuis, sortieLe, attaque) } : {};
      return { ...c, mortLe: depuis, ...(attaque ? { attaque: true } : {}), ...estimee };
    });
  });
}

// Prix sur pied de ce bois à scier, rapporté à la qualité Q2.
export const qualiteDuComposant = ({ essence, qualites }: Composant, monde: Monde): number =>
  (qualites === undefined ? monde.essences[essence].facteurDeQualite : facteurDeQualite(essence, qualites, monde.recolte));

export const COUPE_DES_CHABLIS: Coupe = { prelevement: [], repartDeZero: false, chablis: true };

export const boisDeLaCoupe = (coupe: Coupe, unite: UniteForestiere, monde: Monde): Composant[] =>
  (coupe.chablis ? composerLesChablis(unite, monde) : composer(coupe.prelevement, unite, monde));

// Le même bois de sciage, rangé par classe de diamètre.
export function sciagesParClasse(prelevement: VolumeParHa[], unite: UniteForestiere, monde: Monde): { essence: string; classe: string; volume: Volume }[] {
  if (unite.peuplement.traitement === 'taillis') return [];
  const surfaceHa = unite.surfaceM2 / M2_PAR_HA;
  return unite.essences.filter(({ essence }) => monde.essences[essence].scie !== undefined).flatMap(({ essence, dixMilliemes }) =>
    prelevement.map((v, rang) => ({ essence, classe: monde.classesDeDiametre[rang], volume: Math.round(((v * monde.partsSciables[essence][rang] * dixMilliemes) / TOUT_LE_VOLUME) * surfaceHa) }))
      .filter(({ volume }) => volume > 0));
}

// Diamètre moyen des arbres coupés ; rien s'il ne reste aucun arbre (du bois au sol déjà perdu).
export const diametreDeLaCoupe = (volumeParClasse: VolumeParHa[], monde: Monde): { diametreCm?: number } =>
  (volumeParClasse.every((v) => v === 0) ? {} : { diametreCm: Math.round(diametreMoyen(volumeParClasse.map((volume, classe) => ({ volume, diametreCm: monde.diametresCm[classe] })))) });

// Celle qui fait le plus de volume.
export function essenceDominante(composants: Composant[]): string {
  const volumes = new Map<string, Volume>();
  for (const { essence, volume } of composants) volumes.set(essence, (volumes.get(essence) ?? 0) + volume);
  return [...volumes].reduce((tete, suivante) => (suivante[1] > tete[1] ? suivante : tete))[0];
}

// D-0407 P2 : sans rien à scier, ce bois ne se présente pas en séance.
export const peutPasserEnSeance = (composants: Composant[]): boolean => voieDeVenteDUnLot(composants.every((c) => c.usage === 'industrie')) === 'seance';

// Le bois qui passera par le parc d'une scierie.
export const aScierM3 = (composants: Composant[]): number => versM3(volumeTotal(composants.filter((c) => c.usage === 'sciage')));

export function volumeTotal(composants: { volume: Volume }[]): Volume {
  return composants.reduce((total, c) => total + c.volume, 0);
}

// Valeur sur pied aux yeux du propriétaire. L'indice est le prix de la qualité Q2. Le bois d'industrie n'a pas de cote sur pied
// (D-0288 P7) : il y compte pour ce qu'un industriel en paierait, exploitation déduite,
// et pour rien quand l'exploitation coûte plus que le bois.
export function estimer(lot: { composants: Composant[]; exploitationM3: Centimes }, indices: Record<string, Centimes>, monde: Monde): Centimes {
  const valeur = lot.composants.reduce((total, c) => {
    const { scie, prixIndustrieM3 } = monde.essences[c.essence];
    const prixM3 = c.usage === 'sciage' && scie !== undefined ? indices[scie.prixSurPied] * qualiteDuComposant(c, monde) : Math.max(0, prixIndustrieM3 - lot.exploitationM3);
    return total + versM3(c.volume) * prixM3;
  }, 0);
  return Math.round(valeur);
}
