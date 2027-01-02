// Le plan simple de gestion du joueur (U-0128, D-0082, D-0154 A1 à A4, D-0164 K1, D-0248 P6).
//
// Un professionnel rédige le plan, le joueur en fixe le programme, puis l'administration l'agrée. Une
// coupe du programme, à quelques années près, se fait alors sans demander. Changer le programme ou les
// limites d'une forêt demande un avenant (D-0198 K4, D-0361 P5).

import { depuisEuros, type Centimes } from '../argent/argent';
import { creerRegleDeLEtat } from '../etat/valeurs';
import { jardinageParDefaut, prochainPassageLe } from '../foret/jardinage';
import type { EtatDeLaForet, UniteForestiere } from '../foret/module-croissance';
import type { ContexteDePas } from '../ordonnanceur/ordonnanceur';
import { lireNombre, type Parametres } from '../parametres';
import { anneeDe, joursParAnnee, moisPlusTard } from '../temps/calendrier';
import type { CommandeDeForet, LireModule, RefusDeForet } from './commandes-de-foret';
import type { SorteDeCoupe } from './coupes-du-joueur';
import { sePeutCouper, type Monde } from './monde';
import { EXTERIEUR, payer } from './ordres';
import { proprietesActuelles, type EtatDesForets, type NomDeNouvelle } from './proprietes';
import { creerCoupesAVenir, rotationDesEclaircies } from './valeur-d-avenir';

const JOURS_PAR_AN = 365; // constante : année de jeu, D-0183

// Des arbres tombés ne se prévoient pas.
export type SortePrevue = Exclude<SorteDeCoupe, 'chablis'>;
export const SORTES_PREVUES: SortePrevue[] = ['entretien', 'finale'];

export interface CoupePrevue {
  unite: number;
  sorte: SortePrevue;
  // Année de la partie.
  annee: number;
}

export type CommandeDeRedessin = Extract<CommandeDeForet, { type: 'reunir_des_forets' | 'decouper_la_foret' }>;
export type CommandeDePlan = Extract<CommandeDeForet, { type: 'faire_un_plan' | 'modifier_le_plan' }>;

type Demande =
  | { type: 'plan' | 'avenant'; coupes: CoupePrevue[] }
  // Les limites changent quand l'avenant est accepté.
  | { type: 'redessin'; commande: CommandeDeRedessin };

export interface EtatDuPlan {
  // `coupes` : celles qui restent à faire.
  enVigueur: { agreeLe: number; finLe: number; coupes: CoupePrevue[] } | null;
  enInstruction: (Demande & { reponseLe: number }) | null;
}

export const SANS_PLAN: EtatDuPlan = { enVigueur: null, enInstruction: null };
export const planDuJoueur = ({ plan }: Pick<EtatDesForets, 'plan'>): EtatDuPlan => plan ?? SANS_PLAN;

const cle = ({ unite, sorte, annee }: CoupePrevue): string => `${unite}:${sorte}:${annee}`;
const sansDoublon = (coupes: CoupePrevue[]): CoupePrevue[] => [...new Map(coupes.map((c) => [cle(c), c])).values()].sort((a, b) => a.annee - b.annee || a.unite - b.unite);

// Ce que devient le programme quand les forêts changent de limites.
export const programmeReuni = (coupes: CoupePrevue[], unite: number, avec: number): CoupePrevue[] => sansDoublon(coupes.map((c) => (c.unite === avec ? { ...c, unite } : c)));
export const programmeDecoupe = (coupes: CoupePrevue[], unite: number, nouvelle: number): CoupePrevue[] => sansDoublon(coupes.flatMap((c) => (c.unite === unite ? [c, { ...c, unite: nouvelle }] : [c])));

export function creerPlanDeGestion(monde: () => Monde, p: Parametres) {
  const { coutPSG, dureePSGAnnees } = creerRegleDeLEtat(p);
  const coutDUnAvenant = depuisEuros(lireNombre(p, 'cout_avenant_psg'));
  const toleranceAnnees = lireNombre(p, 'tolerance_programme_ans');
  const mois = { plan: lireNombre(p, 'delai_agrement_psg_mois'), avenant: lireNombre(p, 'delai_avenant_psg') };
  const coupesAVenir = creerCoupesAVenir(monde, p);

  const mesForets = (forets: EtatDesForets) => proprietesActuelles(monde(), forets).proprietaires.find((pr) => pr.id === monde().joueur)!;
  const cout = (forets: EtatDesForets): Centimes => coutPSG(mesForets(forets).surfaceHa);
  const finDUnPlan = (agreeLe: number): number => agreeLe + dureePSGAnnees() * joursParAnnee();
  const enVigueur = (forets: EtatDesForets, jour: number) => {
    const { enVigueur: plan } = planDuJoueur(forets);
    return plan !== null && jour < plan.finLe ? plan : null;
  };

  // Les années où une coupe peut s'inscrire : celles du plan.
  function anneesDuProgramme(type: 'plan' | 'avenant', forets: EtatDesForets, jour: number): [premiere: number, derniere: number] {
    const debut = type === 'plan' ? moisPlusTard(jour, mois.plan) : jour;
    const fin = type === 'plan' ? finDUnPlan(debut) : enVigueur(forets, jour)!.finLe;
    return [anneeDe(debut), anneeDe(fin - 1)];
  }

  // La coupe du programme la plus proche, à `tolerance_programme_ans` près.
  function coupePrevue(forets: EtatDesForets, unite: number, sorte: SorteDeCoupe, jour: number): CoupePrevue | null {
    const ecart = (c: CoupePrevue) => Math.abs(c.annee - anneeDe(jour));
    const possibles = (enVigueur(forets, jour)?.coupes ?? []).filter((c) => c.unite === unite && c.sorte === sorte && ecart(c) <= toleranceAnnees);
    return possibles.reduce<CoupePrevue | null>((choisie, c) => (choisie === null || ecart(c) < ecart(choisie) ? c : choisie), null);
  }

  function refusDUnPlan({ type, coupes }: CommandeDePlan, disponible: Centimes, jour: number, forets: EtatDesForets): RefusDeForet | null {
    if (planDuJoueur(forets).enInstruction !== null) return 'plan_en_instruction';
    if (type === 'modifier_le_plan' && enVigueur(forets, jour) === null) return 'pas_de_plan';
    const siennes = new Set(mesForets(forets).unites);
    const [premiere, derniere] = anneesDuProgramme(type === 'faire_un_plan' ? 'plan' : 'avenant', forets, jour);
    if (!coupes.every((c) => siennes.has(c.unite) && c.annee >= premiere && c.annee <= derniere)) return 'programme_impossible';
    return (type === 'faire_un_plan' ? cout(forets) : coutDUnAvenant) > disponible ? 'tresorerie_insuffisante' : null;
  }

  function refusDUnAvenant(disponible: Centimes, jour: number, forets: EtatDesForets): RefusDeForet | null {
    if (planDuJoueur(forets).enInstruction !== null) return 'plan_en_instruction';
    return enVigueur(forets, jour) !== null && coutDUnAvenant > disponible ? 'tresorerie_insuffisante' : null;
  }

  function deposer(forets: EtatDesForets, demande: Demande, contexte: ContexteDePas): EtatDesForets {
    const montant = demande.type === 'plan' ? cout(forets) : coutDUnAvenant;
    payer(contexte, { de: monde().joueur, vers: EXTERIEUR, montant, motif: { poste: 'plan_de_gestion' } });
    const reponseLe = moisPlusTard(contexte.jourDeJeu, demande.type === 'plan' ? mois.plan : mois.avenant);
    return { ...forets, plan: { ...planDuJoueur(forets), enInstruction: { ...demande, reponseLe } } };
  }

  // Les réponses du jour. Un redessin accepté est rendu à part : il reste à faire.
  function suivre(forets: EtatDesForets, jour: number): { etat: EtatDesForets; nouvelle: NomDeNouvelle | null; aRedessiner: CommandeDeRedessin | null } {
    const { enVigueur: actuel, enInstruction } = planDuJoueur(forets);
    const avec = (plan: EtatDuPlan): EtatDesForets => ({ ...forets, plan });
    if (enInstruction !== null && enInstruction.reponseLe <= jour) {
      if (enInstruction.type === 'redessin') return { etat: avec({ enVigueur: actuel, enInstruction: null }), nouvelle: null, aRedessiner: enInstruction.commande };
      const coupes = sansDoublon(enInstruction.coupes);
      if (enInstruction.type === 'plan') return { etat: avec({ enVigueur: { agreeLe: jour, finLe: finDUnPlan(jour), coupes }, enInstruction: null }), nouvelle: 'plan_agree', aRedessiner: null };
      // Le plan a pu finir pendant l'examen de son avenant.
      if (actuel !== null) return { etat: avec({ enVigueur: { ...actuel, coupes }, enInstruction: null }), nouvelle: 'avenant_agree', aRedessiner: null };
      return { etat: avec(SANS_PLAN), nouvelle: null, aRedessiner: null };
    }
    if (actuel !== null && actuel.finLe <= jour) return { etat: avec({ enVigueur: null, enInstruction }), nouvelle: 'plan_termine', aRedessiner: null };
    return { etat: forets, nouvelle: null, aRedessiner: null };
  }

  // Une coupe faite quitte le programme : il ne la permet pas deux fois.
  function noterLaCoupe(forets: EtatDesForets, unite: number, sorte: SorteDeCoupe, jour: number): EtatDesForets {
    const faite = coupePrevue(forets, unite, sorte, jour);
    const plan = planDuJoueur(forets);
    return faite === null || plan.enVigueur === null ? forets : { ...forets, plan: { ...plan, enVigueur: { ...plan.enVigueur, coupes: plan.enVigueur.coupes.filter((c) => c !== faite) } } };
  }

  // D-0406 P1 et P2 : une futaie repasse en coupe une rotation après la dernière, irrégulière ou non.
  function anneesAvantLePassage({ peuplement, jardinage, eclaircieLe }: UniteForestiere, jour: number): number {
    const rotationAnnees = peuplement.traitement === 'irregulier' ? (jardinage ?? jardinageParDefaut(p)).rotationAnnees : rotationDesEclaircies(p);
    return Math.max(0, prochainPassageLe(eclaircieLe, rotationAnnees) - jour) / JOURS_PAR_AN;
  }

  // Ce que propose le professionnel : les coupes d'un propriétaire qui suit un plan, sur des années moyennes.
  function programmePropose(jour: number, lire: LireModule): CoupePrevue[] {
    const forets = lire<EtatDesForets>('forets');
    const [premiere, derniere] = anneesDuProgramme('plan', forets, jour);
    const { unites } = lire<EtatDeLaForet>('croissance');
    return sansDoublon(mesForets(forets).unites.filter((unite) => sePeutCouper(monde(), unite) && !forets.saisies.includes(unite)).flatMap((unite) =>
      coupesAVenir(unites[unite], derniere - anneeDe(jour), anneesAvantLePassage(unites[unite], jour)).map(({ dansAnnees, coupe }): CoupePrevue => ({
        unite, sorte: coupe.repartDeZero ? 'finale' : 'entretien', annee: Math.max(premiere, anneeDe(jour) + dansAnnees),
      }))));
  }

  // Celui du plan, sans les forêts qu'il n'a plus ni les années passées.
  function programmeActuel(forets: EtatDesForets, jour: number): CoupePrevue[] {
    const siennes = new Set(mesForets(forets).unites);
    return (enVigueur(forets, jour)?.coupes ?? []).filter((c) => siennes.has(c.unite) && c.annee >= anneeDe(jour));
  }

  return { programmeActuel, cout, coutDUnAvenant, toleranceAnnees, mois, dureeAnnees: dureePSGAnnees(), enVigueur, anneesDuProgramme, coupePrevue, refusDUnPlan, refusDUnAvenant, deposer, suivre, noterLaCoupe, programmePropose };
}
