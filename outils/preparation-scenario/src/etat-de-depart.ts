// État de départ d'une unité de gestion (D-0042, D-0188) : tiré dans les distributions
// IGN de son type et de sa région, jamais copié d'une placette.
//
// Ordre du tirage : fertilité, âge, volume (selon les deux), diamètres (selon l'âge et le
// volume), essences, relevés du sol et du terrain (selon le relief). Le volume suit donc
// la fertilité et l'âge comme dans l'inventaire ; les autres grandeurs sont tirées à part.
// Tout sort en entiers, prêt pour le noyau (D-0136).

import { depuisM3ParHa, versM3ParHa } from '../../../noyau/src/foret/grandeurs';
import type { EtatDeDepart } from '../../../noyau/src/bassin/format';
import { volumeCourbe, type CourbeParAge } from '../../../noyau/src/foret/croissance';
import type { Relief } from './grille';
import type { Tireur } from './tirage';

type ClasseDeFertilite = 'faible' | 'moyenne' | 'bonne';

interface Points {
  points: number[]; // valeurs à 2,5 %, aux neuf déciles et à 97,5 %
}

interface LoiDUnType {
  // Repères mesurés sur les mêmes placettes, pour contrôler le tirage ; il ne les lit pas.
  controle: { volumeMoyenM3Ha: number; volumeMedianM3Ha: number; partDuVolumeParClasse: number[] };
  // null : aucun arbre daté de ce type sur les placettes lues.
  fertilite: Points | null;
  bornesDeFertilite: number[];
  ageAns?: Points;
  volumeM3Ha: Record<string, Record<ClasseDeFertilite, Points>>;
  volumeSurCourbe?: Points;
  diametres: Record<string, { bornesDeVolume: number[]; partDesTiers: number[][]; partsParClasse: number[][] }>;
  essencePrincipale: { parts: Record<string, number> };
  melange: Record<string, { partPrincipale: number[]; partDeuxieme?: number[]; compagnes: Record<string, number> }>;
}

// Contenu de donnees/etats-ign.json (extraire-etats-ign.mjs).
export interface EtatsIgn {
  regions: Record<
    string,
    {
      partIrreguliereDuType5: number;
      lois: Record<string, LoiDUnType>;
      sol: Record<Relief, Record<string, number>>;
      terrain: Record<Relief, Record<string, number>>;
      penteMinPct: Record<Relief, Record<string, number>>;
      expositionDegres: Record<Relief, Record<string, number>>;
    }
  >;
}

const JOURS_PAR_AN = 365; // D-0183
const DIX_MILLIEMES = 10_000;
const MILLIEMES = 1000;
const DEMI_TRANCHE_ANS = 10; // les tranches d'âge font 20 ans : leur milieu est 10 ans après leur début
const RANGS = [0.025, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 0.975];
const ESSAIS_DE_MELANGE = 1000; // technique : un mélange qui sort de la définition du type est retiré
const SEUIL_DOMINANCE = 0.75; // D-0003 : essence dominante
const CHENES = ['chene_pedoncule', 'chene_rouvre', 'chene_pubescent'];
const RESINEUX = ['pin_maritime', 'pin_sylvestre', 'pin_laricio', 'autres_pins', 'sapin', 'epicea', 'meleze', 'douglas', 'autres_resineux'];

// Valeur de rang u dans une distribution donnée par ses points ; au-delà des points
// extrêmes, on s'arrête à eux : les placettes les plus rares ne sont pas prolongées.
function auRang(points: number[], u: number): number {
  if (u <= RANGS[0]) return points[0];
  const k = RANGS.findIndex((r) => r >= u);
  if (k === -1) return points[points.length - 1];
  const part = (u - RANGS[k - 1]) / (RANGS[k] - RANGS[k - 1]);
  return points[k - 1] + part * (points[k] - points[k - 1]);
}

function volumeSelonLAge(loi: LoiDUnType, classe: ClasseDeFertilite, ageAns: number, u: number): number {
  const reperes = Object.entries(loi.volumeM3Ha)
    .map(([debut, parClasse]) => ({ age: Number(debut) + DEMI_TRANCHE_ANS, volume: auRang(parClasse[classe].points, u) }))
    .sort((a, b) => a.age - b.age);
  const apres = reperes.findIndex((r) => r.age >= ageAns);
  if (apres === -1) return reperes[reperes.length - 1].volume;
  // Avant le premier repère, le volume part de zéro à la naissance du peuplement.
  const avant = apres === 0 ? { age: 0, volume: 0 } : reperes[apres - 1];
  return avant.volume + ((ageAns - avant.age) / (reperes[apres].age - avant.age)) * (reperes[apres].volume - avant.volume);
}

// La même définition des types que lecture-ign.mjs (D-0003, D-0107, D-0095).
function respecteLeType(loi: string, parts: Map<string, number>): boolean {
  const somme = (essences: string[]) => essences.reduce((s, e) => s + (parts.get(e) ?? 0), 0);
  const chenes = somme(CHENES);
  switch (loi) {
    case '1r':
      return chenes >= SEUIL_DOMINANCE;
    case '2r':
      return chenes < SEUIL_DOMINANCE && (parts.get('peuplier') ?? 0) < SEUIL_DOMINANCE;
    case '4r':
      return ['douglas', 'pin_maritime'].some((e) => (parts.get(e) ?? 0) >= SEUIL_DOMINANCE);
    case '5r':
      return ['douglas', 'pin_maritime'].every((e) => (parts.get(e) ?? 0) < SEUIL_DOMINANCE);
    case '7r':
      return (parts.get('peuplier') ?? 0) >= SEUIL_DOMINANCE;
    default:
      return true;
  }
}

function tirerLesEssences(nomDeLaLoi: string, loi: LoiDUnType, tireur: Tireur): Map<string, number> {
  for (let essai = 0; essai < ESSAIS_DE_MELANGE; essai++) {
    const principale = tireur.selonLesPoids(Object.entries(loi.essencePrincipale.parts));
    const { partPrincipale, partDeuxieme, compagnes } = loi.melange[principale];
    const part = auRang(partPrincipale, tireur.uniforme());
    const parts = new Map([[principale, part]]);
    const possibles = Object.entries(compagnes);
    if (part < 1 && possibles.length > 0) {
      const deuxieme = tireur.selonLesPoids(possibles);
      const autres = possibles.filter(([e]) => e !== deuxieme);
      const partDeLaDeuxieme = autres.length === 0 ? 1 : auRang(partDeuxieme!, tireur.uniforme());
      parts.set(deuxieme, (1 - part) * partDeLaDeuxieme);
      if (partDeLaDeuxieme < 1) parts.set(tireur.selonLesPoids(autres), (1 - part) * (1 - partDeLaDeuxieme));
    } else {
      parts.set(principale, 1);
    }
    if (respecteLeType(nomDeLaLoi, parts)) return parts;
  }
  throw new Error(`aucun mélange d'essences ne respecte le type « ${nomDeLaLoi} » en ${ESSAIS_DE_MELANGE} tirages`);
}

// Partage un total entier selon des poids, au plus près, sans perdre d'unité.
function partagerEnEntiers(total: number, poids: number[]): number[] {
  const somme = poids.reduce((s, p) => s + p, 0);
  let cumul = 0;
  let donne = 0;
  return poids.map((p) => {
    cumul += p;
    const jusquIci = Math.round((cumul / somme) * total);
    const part = jusquIci - donne;
    donne = jusquIci;
    return part;
  });
}

const enDecimetres = (releve: string) => (releve === 'X' ? null : Number(releve));

// Tire l'état d'une unité d'un type de peuplement (1 à 7) dans une région et un relief.
export function tirerEtatDeDepart(
  donnees: EtatsIgn,
  courbeSurPied: Record<string, CourbeParAge>,
  region: string,
  type: string,
  relief: Relief,
  tireur: Tireur,
): EtatDeDepart {
  const deLaRegion = donnees.regions[region];
  if (deLaRegion === undefined) throw new Error(`états IGN : pas de région « ${region} »`);
  const irregulier = type === '3' || (type === '5' && tireur.uniforme() < deLaRegion.partIrreguliereDuType5);
  const nomDeLaLoi = type + (irregulier ? 'i' : 'r');
  const loi = deLaRegion.lois[nomDeLaLoi];
  if (loi === undefined) throw new Error(`états IGN : pas de loi « ${nomDeLaLoi} » en « ${region} »`);

  // Le rang se tire toujours : la suite du tirage n'en dépend pas. 1 est la fertilité médiane du type.
  const rang = tireur.uniforme();
  const indice = loi.fertilite === null ? 1 : auRang(loi.fertilite.points, rang);
  const [faible, bonne] = loi.bornesDeFertilite;
  const classe: ClasseDeFertilite = indice < faible ? 'faible' : indice < bonne ? 'moyenne' : 'bonne';
  const ageAns = irregulier ? null : auRang(loi.ageAns!.points, tireur.uniforme());

  const rangDuVolume = tireur.uniforme();
  let volumeM3Ha: number;
  if (ageAns === null) {
    volumeM3Ha = auRang(loi.volumeM3Ha['0'][classe].points, rangDuVolume);
  } else if (loi.volumeSurCourbe !== undefined) {
    const nom = Object.keys(courbeSurPied).find((n) => n.startsWith(`${type} `))!;
    volumeM3Ha = versM3ParHa(volumeCourbe(courbeSurPied[nom], ageAns)) * auRang(loi.volumeSurCourbe.points, rangDuVolume);
  } else {
    volumeM3Ha = volumeSelonLAge(loi, classe, ageAns, rangDuVolume);
  }

  const debuts = Object.keys(loi.diametres).map(Number).sort((a, b) => a - b);
  const tranche = debuts.filter((d) => d <= (ageAns ?? volumeM3Ha)).pop() ?? debuts[0];
  const { bornesDeVolume, partDesTiers, partsParClasse } = loi.diametres[tranche];
  const tiersDeVolume = bornesDeVolume.filter((borne) => volumeM3Ha >= borne).length;
  const tiers = Number(tireur.selonLesPoids(partDesTiers[tiersDeVolume].map((part, k) => [String(k), part])));

  const essences = [...tirerLesEssences(nomDeLaLoi, loi, tireur).entries()];
  const partsEntieres = partagerEnEntiers(DIX_MILLIEMES, essences.map(([, part]) => part));
  const [profondeur, gley, pseudogley] = tireur.selonLesPoids(Object.entries(deLaRegion.sol[relief])).split('|');
  const [portance, asperite, itineraire] = tireur.selonLesPoids(Object.entries(deLaRegion.terrain[relief])).split('|');
  const exposition = tireur.selonLesPoids(Object.entries(deLaRegion.expositionDegres[relief]));
  const penteMinPct = Number(tireur.selonLesPoids(Object.entries(deLaRegion.penteMinPct[relief])));

  return {
    traitement: irregulier ? 'irregulier' : type === '6' ? 'taillis' : 'regulier',
    ageJours: ageAns === null ? null : Math.round(ageAns * JOURS_PAR_AN),
    volumeParClasse: partagerEnEntiers(depuisM3ParHa(volumeM3Ha), partsParClasse[tiers]),
    essences: essences.map(([essence], k) => ({ essence, dixMilliemes: partsEntieres[k] })).filter((e) => e.dixMilliemes > 0),
    indiceDeHauteurMilliemes: Math.round(indice * MILLIEMES),
    sol: { profondeurDm: Number(profondeur), gleyDm: enDecimetres(gley), pseudogleyDm: enDecimetres(pseudogley) },
    terrain: { portance: Number(portance), asperite: Number(asperite), itineraire: Number(itineraire), penteMinPct, expositionDegres: exposition === 'X' ? null : Number(exposition) },
  };
}
