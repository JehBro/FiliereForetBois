// Banc B3 « rejouer le passé » (D-0177, D-0211, D-0212 pour le mégafeu).
//
// Chaque scénario tourne avec plusieurs graines ; on mesure des faits marquants et on
// les juge contre des bornes larges (D-0211 T1, T6). On ne compare que des prix au m³,
// des proportions et des durées, jamais des volumes absolus (T8). Un fait en échec
// bloque la version, sauf s'il est inscrit au journal des écarts avec sa raison (T7).

export type Scenario = 'klaus' | 'scolytes' | 'corbieres' | 'megafeu';
export type NatureDuFait = 'proportion' | 'duree_ans' | 'presence';

export interface Borne {
  min?: number;
  max?: number;
}

export interface FaitMarquant {
  id: string;
  scenario: Scenario;
  nature: NatureDuFait;
  borne?: Borne;
  repereReel: string;
}

export type ValeurMesuree = number | boolean | null;

export interface PointAnnuel {
  annee: number;
  prixM3: number;
}

export interface ParametresBancB3 {
  graines: number;
  partDesParties: number;
}

export interface Verdict {
  fait: string;
  passe: boolean;
  mediane?: number;
  partDansLaBorne: number;
  repereReel: string;
}

export interface Ecart {
  fait: string;
  raison: string;
}

export interface DecisionDeVersion {
  bloquee: boolean;
  faitsBloquants: string[];
}

// Les bornes sont celles de D-0211 T2 et T3 et de D-0212 F7. Les repères réels viennent
// des sources publiques citées par le registre ; le bilan les affiche à côté du simulé.
const FAITS: FaitMarquant[] = [
  { id: 'T2a', scenario: 'klaus', nature: 'proportion', borne: { min: 0.3 }, repereReel: 'Klaus 2009 : prix du pin maritime en chute de près de 60 % (S-0228)' }, // constante : borne de D-0211 T2a
  { id: 'T2b', scenario: 'klaus', nature: 'duree_ans', borne: { max: 2 }, repereReel: 'Klaus 2009 : prix au plus bas en 2009-2010 (S-0228)' }, // constante : borne de D-0211 T2b
  { id: 'T2c', scenario: 'klaus', nature: 'duree_ans', borne: { min: 3, max: 10 }, repereReel: 'Klaus 2009 : prix doublé en 2018 par rapport à 2005 (S-0228)' }, // constante : bornes de D-0211 T2c
  { id: 'T2d', scenario: 'klaus', nature: 'proportion', borne: { min: 0.2, max: 0.8 }, repereReel: 'Klaus 2009 : 26 Mt exploitées sur 38 Mt de chablis en Aquitaine (S-0214)' }, // constante : bornes de D-0211 T2d
  { id: 'T2e', scenario: 'klaus', nature: 'duree_ans', borne: { min: 2, max: 6 }, repereReel: 'Klaus 2009 : environ 3 ans de récolte des chablis (S-0214)' }, // constante : bornes de D-0211 T2e
  { id: 'T2f', scenario: 'klaus', nature: 'presence', repereReel: 'Klaus 2009 : aides au transport et au stockage arrosé (S-0228)' },
  { id: 'T3a', scenario: 'scolytes', nature: 'proportion', borne: { min: 0.1, max: 0.6 }, repereReel: 'Scolytes : épicéa scolyté vendu 20 à 30 % sous la moyenne (S-0091, S-0084)' }, // constante : bornes de D-0211 T3a
  { id: 'T3b', scenario: 'scolytes', nature: 'duree_ans', borne: { min: 2, max: 5 }, repereReel: 'Scolytes : épicéas morts en hausse de 2018 à 2021 (S-0230)' }, // constante : bornes de D-0211 T3b
  { id: 'T3c', scenario: 'scolytes', nature: 'presence', repereReel: 'Scolytes : épicéa sur pied en baisse pendant l\'afflux (S-0229)' },
  { id: 'T3d', scenario: 'scolytes', nature: 'presence', repereReel: 'Scolytes : aide au transport du bois hors des zones saturées (S-0084)' },
  { id: 'T4a', scenario: 'corbieres', nature: 'presence', repereReel: 'Corbières 2025 : perte de valeur positive, sans série réelle (D-0211 T4)' },
  { id: 'T4b', scenario: 'corbieres', nature: 'presence', repereReel: 'Corbières 2025 : indemnités au plus égales aux pertes (D-0211 T4)' },
  { id: 'T4c', scenario: 'corbieres', nature: 'presence', repereReel: 'Corbières 2025 : reconstitution engagée dans le délai légal, ou signalée (D-0211 T4)' },
  { id: 'F7a', scenario: 'megafeu', nature: 'proportion', borne: { min: 0.1, max: 0.8 }, repereReel: 'Feux de Gironde 2022 et 2026 : décote du bois brûlé (S-0274 à S-0277)' }, // constante : bornes de D-0212 F7
  { id: 'F7b', scenario: 'megafeu', nature: 'presence', repereReel: 'Feux de Gironde : prix du pin sain en baisse pendant l\'afflux (S-0274 à S-0277)' },
  { id: 'F7c', scenario: 'megafeu', nature: 'presence', repereReel: 'Feux de Gironde : stocks arrosés ou bois sorti du bassin (S-0274 à S-0277)' },
];

const ANNEE_AVANT = -1; // [CONTRAT PROPOSÉ] la référence « avant » est l'année −1

export function faits(): FaitMarquant[] {
  return FAITS.map((f) => ({ ...f, borne: f.borne === undefined ? undefined : { ...f.borne } }));
}

// T2a : 1 − (prix le plus bas des années 0 et 1) / prix de l'année −1.
export function chuteRelative(serie: PointAnnuel[]): number {
  const avant = prixDeLAnnee(serie, ANNEE_AVANT);
  const plusBas = Math.min(prixDeLAnnee(serie, 0), prixDeLAnnee(serie, 1));
  return 1 - plusBas / avant;
}

// T2b : année du prix le plus bas après l'événement ; à égalité, la première.
export function delaiDuCreux(serie: PointAnnuel[]): number {
  const apres = pointsDepuis(serie, 0);
  if (apres.length === 0) throw new RangeError('série sans année après l\'événement');
  return apres.reduce((creux, p) => (p.prixM3 < creux.prixM3 ? p : creux)).annee;
}

// T2c : première année après le creux où le prix atteint celui d'avant, à condition
// qu'il le dépasse cette année-là ou plus tard ; sinon null.
export function delaiDuRetour(serie: PointAnnuel[]): number | null {
  const avant = prixDeLAnnee(serie, ANNEE_AVANT);
  const apresLeCreux = pointsDepuis(serie, delaiDuCreux(serie) + 1);
  const retour = apresLeCreux.find((p) => p.prixM3 >= avant);
  if (retour === undefined) return null;
  const depasse = apresLeCreux.some((p) => p.annee >= retour.annee && p.prixM3 > avant);
  return depasse ? retour.annee : null;
}

// T3a et F7a : 1 − prix moyen du bois atteint / prix moyen du bois sain.
export function decote(prixSain: number[], prixAtteint: number[]): number {
  if (prixSain.length === 0 || prixAtteint.length === 0) throw new RangeError('décote : séries de prix vides');
  return 1 - moyenne(prixAtteint) / moyenne(prixSain);
}

// T3b : années de hausse continue des volumes morts depuis le déclenchement.
export function anneesDeCroissance(volumesMortsParAn: number[]): number {
  let annees = 0;
  while (annees + 1 < volumesMortsParAn.length && volumesMortsParAn[annees + 1] > volumesMortsParAn[annees]) annees++;
  return annees;
}

// D-0211 T5 : le fait passe si la médiane est dans la borne et si au moins
// `part_parties_b3` des parties le sont. Une partie où le fait n'a pas eu lieu (null)
// compte hors borne ; la médiane se prend sur les parties où il a eu lieu.
export function juger(fait: FaitMarquant, valeurs: ValeurMesuree[], parametres: ParametresBancB3): Verdict {
  if (valeurs.length !== parametres.graines) {
    throw new RangeError(`${valeurs.length} parties pour ${parametres.graines} graines (D-0211 T5)`);
  }
  const dansLaBorne = valeurs.filter((v) => estDansLaBorne(fait, v)).length;
  const partDansLaBorne = dansLaBorne / valeurs.length;
  const assezDeParties = atteintLaPart(dansLaBorne, valeurs.length, parametres.partDesParties);
  const base = { fait: fait.id, partDansLaBorne, repereReel: fait.repereReel };
  if (fait.nature === 'presence') return { ...base, passe: assezDeParties };

  const nombres = valeurs.filter((v): v is number => typeof v === 'number');
  if (nombres.length === 0) return { ...base, passe: false };
  const m = mediane(nombres);
  return { ...base, mediane: m, passe: assezDeParties && estDansLaBorne(fait, m) };
}

// D-0211 T7 : un écart couvre un échec s'il nomme ce fait et donne une raison.
export function decisionDeVersion(verdicts: Verdict[], journalDesEcarts: Ecart[]): DecisionDeVersion {
  const couverts = new Set(journalDesEcarts.filter((e) => e.raison.trim() !== '').map((e) => e.fait));
  const faitsBloquants = verdicts.filter((v) => !v.passe && !couverts.has(v.fait)).map((v) => v.fait);
  return { bloquee: faitsBloquants.length > 0, faitsBloquants };
}

function estDansLaBorne(fait: FaitMarquant, valeur: ValeurMesuree): boolean {
  if (fait.nature === 'presence') return valeur === true;
  if (typeof valeur !== 'number') return false;
  const borne = fait.borne ?? {};
  return (borne.min === undefined || valeur >= borne.min) && (borne.max === undefined || valeur <= borne.max);
}

// Comparaison en entiers de dix-millièmes, pour que « exactement 80 % » passe sans
// dépendre d'un arrondi de division.
export function atteintLaPart(nombre: number, total: number, part: number): boolean {
  const DIX_MILLIEMES = 10_000; // constante : précision de la part comparée
  return nombre * DIX_MILLIEMES >= Math.round(part * DIX_MILLIEMES) * total;
}

export function mediane(valeurs: number[]): number {
  const triees = [...valeurs].sort((a, b) => a - b);
  const milieu = Math.floor(triees.length / 2); // constante : moitié de la liste
  return triees.length % 2 === 1 ? triees[milieu] : (triees[milieu - 1] + triees[milieu]) / 2; // constante : moyenne des deux valeurs du milieu
}

function moyenne(valeurs: number[]): number {
  return valeurs.reduce((a, b) => a + b, 0) / valeurs.length;
}

function prixDeLAnnee(serie: PointAnnuel[], annee: number): number {
  const point = serie.find((p) => p.annee === annee);
  if (point === undefined) throw new RangeError(`série sans prix pour l'année ${annee}`);
  return point.prixM3;
}

function pointsDepuis(serie: PointAnnuel[], annee: number): PointAnnuel[] {
  return serie.filter((p) => p.annee >= annee).sort((a, b) => a.annee - b.annee);
}
