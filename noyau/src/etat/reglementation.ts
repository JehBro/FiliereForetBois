// Règles publiques : jamais de refus, un avertissement et un risque.
//
// D-0161 : une action illégale n'est pas bloquée ; elle est précédée d'un
// avertissement qui cite la règle et l'amende encourue, puis un contrôle peut suivre.
// D-0169 : la certification suit le même principe ; sa sanction est un audit, pas une amende.
// D-0164 K1 : PSG obligatoire à partir de seuil_psg_ha ; sans PSG agréé au-delà,
// chaque coupe doit être autorisée ; sous ce seuil, seule une coupe forte au-delà
// de seuil_coupe_forte_ha doit l'être. D-0387 P4 : ce seuil se juge d'un seul tenant chez un propriétaire.
// D-0388 P1 : le bois menacé se vend toujours sans autorisation.
// D-0066, R09-01, D-0189 N3 : reconstitution obligatoire, amende L163-2 si elle manque.

import { centimes } from '../argent/argent';
import { moisPlusTard, type JourDeJeu } from '../temps/calendrier';

export type Verdict =
  | { statut: 'permise' }
  | { statut: 'avec_risque'; regle: string; amendeEncourueCentimes: number };

export interface CoupeEnvisagee {
  surfaceForetHa: number;
  surfaceCoupeHa: number;
  // Avec ses coupes récentes qui touchent celle-ci (D-0387 P4) ; absente, la coupe est seule.
  surfaceDUnSeulTenantHa?: number;
  coupeRase: boolean;
  aUnPSG: boolean;
  prevueAuPSG: boolean;
  autorisee: boolean;
  // Arbres tombés, scolytés ou dépérissants.
  boisMenace?: boolean;
  plafondCoupeRaseCertificationHa?: number;
}

export interface SeuilsDuScenario {
  seuilPsgHa: number;
  seuilCoupeForteHa: number;
  seuilCoupeRaseReconstitutionHa: number;
  surfaceMassifMinReconstitutionHa: number;
}

export type SeuilsDeCoupe = Pick<SeuilsDuScenario, 'seuilPsgHa' | 'seuilCoupeForteHa'>;

// R09-13 : amende encourue pour une coupe sans autorisation (L362-1), maximum
// légal par hectare parcouru, plus élevé au-delà des premiers hectares.
export interface AmendeCoupeIllicite {
  parHaPremiersHectaresCentimes: number;
  nombrePremiersHectares: number;
  parHaAuDelaCentimes: number;
}

export interface CoupeRase {
  surfaceHa: number;
  surfaceMassifHa: number;
  regenerationNaturelleSatisfaisante: boolean;
}

export interface ObligationDeReconstituer {
  surfaceHa: number;
  jourCoupe: number;
  reconstituee: boolean;
}

export interface ParametresReconstitution {
  delaiJours: number;
  penaliteParHaCentimes: number;
  probabiliteControle: number;
}

export interface Tirage {
  uniforme(): number;
}

export function verifierCoupe(coupe: CoupeEnvisagee, seuils: SeuilsDeCoupe, amende: AmendeCoupeIllicite): Verdict {
  if (coupeSansAutorisationRequise(coupe, seuils)) {
    return { statut: 'avec_risque', regle: 'coupe sans autorisation (L362-1)', amendeEncourueCentimes: amendeCoupeIllicite(coupe.surfaceCoupeHa, amende) };
  }
  const plafond = coupe.plafondCoupeRaseCertificationHa;
  if (coupe.coupeRase && plafond !== undefined && coupe.surfaceCoupeHa > plafond) {
    // D-0169 : la sanction est un audit de l'organisme certificateur, sans amende.
    return { statut: 'avec_risque', regle: 'coupe rase au-delà du plafond de la certification', amendeEncourueCentimes: 0 };
  }
  return { statut: 'permise' };
}

function coupeSansAutorisationRequise(coupe: CoupeEnvisagee, seuils: SeuilsDeCoupe): boolean {
  // D-0388 P1 : un bois menacé se signale seulement, avec ou sans plan, quelle que soit la surface.
  if (coupe.boisMenace || coupe.autorisee || (coupe.aUnPSG && coupe.prevueAuPSG)) return false;
  if (coupe.surfaceForetHa >= seuils.seuilPsgHa) return true;
  // Sous le seuil de PSG, seule une coupe forte doit être autorisée. Le contrat ne
  // donne pas la part du volume prélevé : seule la coupe rase compte comme forte ici.
  return coupe.coupeRase && (coupe.surfaceDUnSeulTenantHa ?? coupe.surfaceCoupeHa) > seuils.seuilCoupeForteHa;
}

export interface CoupeDatee {
  foret: number;
  surfaceHa: number;
  le: JourDeJeu;
}

export interface CoupePrecedente extends CoupeDatee {
  finale: boolean;
  // À un autre propriétaire depuis.
  foretRevendue?: boolean;
}

// D-0387 P4 : deux coupes se touchent quand leurs forêts sont voisines, ou par d'autres coupes de proche
// en proche. Une coupe du 15 mars compte jusqu'au 14 mars suivant compris, pour une fenêtre de 12 mois.
// D-0389 : une éclaircie ne compte pas, ni une forêt revendue.
export function surfaceDUnSeulTenant(coupe: CoupeDatee, precedentes: CoupePrecedente[], voisinesDe: (foret: number) => number[], fenetreMois: number): number {
  const recentes = precedentes.filter((c) => c.finale && !c.foretRevendue && moisPlusTard(c.le, fenetreMois) > coupe.le);
  const coupees = new Set(recentes.map((c) => c.foret));
  const tenant = new Set([coupe.foret]);
  // Un Set parcourt aussi ce qu'on y ajoute en chemin.
  for (const foret of tenant) for (const voisine of voisinesDe(foret)) if (coupees.has(voisine)) tenant.add(voisine);
  return recentes.reduce((somme, c) => (tenant.has(c.foret) ? somme + c.surfaceHa : somme), coupe.surfaceHa);
}

export function amendeCoupeIllicite(surfaceHa: number, amende: AmendeCoupeIllicite): number {
  const premiers = Math.min(surfaceHa, amende.nombrePremiersHectares);
  const auDela = surfaceHa - premiers;
  return centimes(Math.round(premiers * amende.parHaPremiersHectaresCentimes + auDela * amende.parHaAuDelaCentimes));
}

// D-0162 M10 : jusqu'à 4,5 fois la valeur des bois coupés, sans dépasser le plafond par hectare.
const VALEURS_DES_BOIS_AU_PLUS = 4.5; // constante : plafond légal cité par D-0162 M10 (S-0200)

export function amendeInfligee(valeurDesBoisCentimes: number, plafondCentimes: number): number {
  return centimes(Math.min(Math.round(valeurDesBoisCentimes * VALEURS_DES_BOIS_AU_PLUS), plafondCentimes));
}

// R09-01 : coupe rase de plus du seuil, dans un massif de plus de la surface minimale,
// sans régénération naturelle satisfaisante.
export function obligeDeReconstituer(coupe: CoupeRase, seuils: SeuilsDuScenario): boolean {
  return (
    coupe.surfaceHa > seuils.seuilCoupeRaseReconstitutionHa &&
    coupe.surfaceMassifHa > seuils.surfaceMassifMinReconstitutionHa &&
    !coupe.regenerationNaturelleSatisfaisante
  );
}

// Après le délai, un contrôle (probabilite_controle) inflige l'amende par ha exploité ;
// l'obligation demeure tant que la reconstitution n'est pas faite.
export function controlerReconstitution(
  obligation: ObligationDeReconstituer,
  jour: number,
  parametres: ParametresReconstitution,
  tirage: Tirage,
): { amendeCentimes: number; obligationDemeure: boolean } {
  if (obligation.reconstituee) return { amendeCentimes: 0, obligationDemeure: false };
  const finDuDelai = obligation.jourCoupe + parametres.delaiJours;
  // D-0207 M8 : le dernier jour du délai est encore dans les temps.
  if (jour <= finDuDelai) return { amendeCentimes: 0, obligationDemeure: true };
  const controle = tirage.uniforme() < parametres.probabiliteControle;
  const amendeCentimes = controle ? centimes(Math.round(obligation.surfaceHa * parametres.penaliteParHaCentimes)) : 0;
  return { amendeCentimes, obligationDemeure: true };
}
