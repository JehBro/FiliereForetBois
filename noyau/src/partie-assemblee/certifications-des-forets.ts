// Certifier une forêt (U-0136, D-0158, D-0169, D-0353 P2).
//
// Le joueur engage une forêt en PEFC ou en FSC et paie chaque année. Rien ne lui est interdit : une
// coupe rase trop grande peut être trouvée par un audit, qui suspend alors la certification.
// Les bots, eux, n'ont que leur état de départ : ils respectent les règles.

import { depuisEuros, type Centimes } from '../argent/argent';
import type { UniteForestiere } from '../foret/module-croissance';
import { certificationSuspendue, surfaceMaxCoupeRasePourUneForet } from '../marche/certification';
import type { ContexteDePas } from '../ordonnanceur/ordonnanceur';
import { lireNombre, lireTable, valeurDeLaTable, type Parametres } from '../parametres';
import type { Monde } from './monde';
import { EXTERIEUR, payer, tirageDUnActeur, tresorerie, uniformePour } from './ordres';
import type { EtatDesForets, Nouvelle } from './proprietes';
import type { Proprietaire } from './unites-du-monde';

export type Referentiel = 'pefc' | 'fsc';
export const REFERENTIELS: Referentiel[] = ['pefc', 'fsc'];

export interface CertificationDeForet {
  unite: number;
  referentiel: Referentiel;
  // Jour où l'année payée se termine.
  echeanceLe: number;
  // Le joueur a demandé l'arrêt : la forêt reste certifiée jusqu'à l'échéance.
  arretee: boolean;
  // Une coupe rase trop grande qu'aucun audit n'a encore vue.
  enInfraction: boolean;
  suspendueLe: number | null;
}

const JOURS_PAR_AN = 365; // constante : année de jeu, D-0183
const M2_PAR_HA = 10_000; // constante : unité de surface
const ANNEES_DU_TARIF = 5; // constante : D-0244 P4, le barème est donné pour cinq ans
// D-0353 P2 : taillis, peupleraies et plantations résineuses, par type de forêt.
const TYPES_A_GRANDE_COUPE = ['4', '6', '7'];

export function creerCertifications(monde: () => Monde, p: Parametres) {
  const limites = lireTable(p, 'surface_max_coupe_rase_certifiee_ha');
  const dureeSuspensionAns = lireNombre(p, 'duree_suspension_certification_ans');
  const tarif = (cle: string) => valeurDeLaTable(lireTable(p, 'cout_certification_gestion'), cle, 'cout_certification_gestion');
  const surfaceHa = (unite: number) => monde().unites[unite].surfaceM2 / M2_PAR_HA;

  const coutParAn = (unite: number): Centimes => Math.round(depuisEuros(tarif('forfait_5_ans') + tarif('par_ha_5_ans') * surfaceHa(unite)) / ANNEES_DU_TARIF);
  const limiteDeCoupeRaseHa = (rang: number, { type }: UniteForestiere): number => surfaceMaxCoupeRasePourUneForet(monde().unites[rang].enMontagne, TYPES_A_GRANDE_COUPE.includes(type), limites);
  const depasseLaLimite = (rang: number, unite: UniteForestiere): boolean => surfaceHa(rang) > limiteDeCoupeRaseHa(rang, unite);

  const estSuspendue = ({ suspendueLe }: CertificationDeForet, jour: number): boolean =>
    suspendueLe !== null && certificationSuspendue((jour - suspendueLe) / JOURS_PAR_AN, dureeSuspensionAns);

  // D-0244 P4 : au départ, toutes les forêts publiques des bots, et une part des privées.
  function botCertifie({ id, archetype }: Proprietaire, graine: number): boolean {
    return archetype === 'publique' || tirageDUnActeur(`certification:${id}`, graine) < lireNombre(p, 'part_certifiee_region');
  }

  function payerLAnnee(unite: number, contexte: ContexteDePas): void {
    payer(contexte, { de: monde().joueur, vers: EXTERIEUR, montant: coutParAn(unite), motif: { poste: 'certification', unite } });
  }

  // Un audit au plus par an, le jour où l'année se termine.
  function auditer(certification: CertificationDeForet, contexte: ContexteDePas): { apres: CertificationDeForet; trouve: boolean } {
    const audit = uniformePour(contexte, `audit:${certification.unite}`) < lireNombre(p, 'probabilite_audit_certification');
    if (!audit || !certification.enInfraction) return { apres: certification, trouve: false };
    return { apres: { ...certification, enInfraction: false, suspendueLe: contexte.jourDeJeu }, trouve: true };
  }

  return {
    coutParAn,
    limiteDeCoupeRaseHa,
    depasseLaLimite,
    estSuspendue,
    finDeSuspension: ({ suspendueLe }: CertificationDeForet): number => suspendueLe! + dureeSuspensionAns * JOURS_PAR_AN,

    // Seule une forêt en règle a droit au supplément d'aide.
    estCertifiee(rang: number, proprietaire: Proprietaire, { lire, jourDeJeu, graine }: Pick<ContexteDePas, 'lire' | 'jourDeJeu' | 'graine'>): boolean {
      if (proprietaire.archetype !== 'joueur') return botCertifie(proprietaire, graine);
      const sienne = lire<EtatDesForets>('forets').certifications.find((c) => c.unite === rang);
      return sienne !== undefined && !estSuspendue(sienne, jourDeJeu);
    },

    engager(unite: number, referentiel: Referentiel, contexte: ContexteDePas): CertificationDeForet {
      payerLAnnee(unite, contexte);
      return { unite, referentiel, echeanceLe: contexte.jourDeJeu + JOURS_PAR_AN, arretee: false, enInfraction: false, suspendueLe: null };
    },

    // Chaque engagement repart pour un an, sauf si le joueur l'arrête, ne peut plus payer ou n'a plus la forêt.
    renouveler({ certifications, acquises }: EtatDesForets, contexte: ContexteDePas): { certifications: CertificationDeForet[]; nouvelles: Nouvelle[] } {
      const { jourDeJeu: jour } = contexte;
      const nouvelles: Nouvelle[] = [];
      let reste = tresorerie(contexte, monde(), monde().joueur);
      const gardees = certifications.flatMap((certification): CertificationDeForet[] => {
        const { unite, echeanceLe, arretee } = certification;
        if (acquises[unite] !== monde().joueur) return [];
        if (echeanceLe > jour) return [certification];
        const montant = coutParAn(unite);
        if (arretee || montant > reste) {
          nouvelles.push({ jour, unite, nom: arretee ? 'certification_terminee' : 'certification_impayee', montant });
          return [];
        }
        const { apres, trouve } = auditer(certification, contexte);
        if (trouve) nouvelles.push({ jour, unite, nom: 'certification_suspendue' });
        reste -= montant;
        payerLAnnee(unite, contexte);
        return [{ ...apres, echeanceLe: jour + JOURS_PAR_AN }];
      });
      return { certifications: gardees, nouvelles };
    },
  };
}
