// Forêts de protection et séries RTM (R09-03, D-0083, D-0097, D-0236).

export type RegleDeProtection = 'plafond_jardinage' | 'ouverture' | 'couvert' | 'tiges_blocs';

export interface CoupeEnForetDeProtection {
  partPreleveeDuPassage: number;
  plusGrandeOuvertureAres: number;
  couvertRestant: number;
  zoneDeDepartDeBlocs: boolean;
  tigesRestantesParHa: number;
}

// prelevement_max_jardinage (D-0227 F3) : PARAMÈTRE partagé avec la coupe jardinée.
export interface ParametresProtection {
  prelevementMaxJardinage: number;
}

const OUVERTURE_MAX_ARES = 25; // constante : D-0236 P2 (S-0303), glissements
const COUVERT_MIN = 0.7; // constante : D-0236 P2 (S-0303), érosion et crues
const TIGES_MIN_PAR_HA_EN_ZONE_DE_BLOCS = 25; // constante : D-0236 P2 (S-0303), un arbre tous les 20 m

// R09-03 : les forêts de protection sont hors du marché des forêts.
export function achetable(foret: { protection: boolean }): boolean {
  return !foret.protection;
}

// D-0236 P2 : les règles de sylviculture de protection qu'une coupe dépasse.
export function reglesDeProtectionDepassees(coupe: CoupeEnForetDeProtection, p: ParametresProtection): RegleDeProtection[] {
  const depassees: RegleDeProtection[] = [];
  if (coupe.partPreleveeDuPassage > p.prelevementMaxJardinage) depassees.push('plafond_jardinage');
  if (coupe.plusGrandeOuvertureAres > OUVERTURE_MAX_ARES) depassees.push('ouverture');
  if (coupe.couvertRestant < COUVERT_MIN) depassees.push('couvert');
  if (coupe.zoneDeDepartDeBlocs && coupe.tigesRestantesParHa < TIGES_MIN_PAR_HA_EN_ZONE_DE_BLOCS) depassees.push('tiges_blocs');
  return depassees;
}

// D-0236 P1 : une infraction en mission n'est pas bloquée (D-0161), mais elle
// se durcit : règle citée, contrôle certain à la revue annuelle, fin de
// mission, perte de réputation (l'amende réelle s'y ajoute).
export function infractionEnMission(regle: string): {
  bloquee: boolean;
  avertissementCite: string;
  controleCertain: boolean;
  finDeMission: boolean;
  perteDeReputation: boolean;
} {
  return { bloquee: false, avertissementCite: regle, controleCertain: true, finDeMission: true, perteDeReputation: true };
}
