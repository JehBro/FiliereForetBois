// Ce que vaudront les coupes futures d'une forêt (D-0224 V1, D-0303, D-0304 P6).
//
// Le traitement par défaut se déroule sur des années moyennes : climat neutre, mortalité de
// fond, éclaircies et coupe finale aux règles des bots. Chaque coupe se compte aux prix
// d'aujourd'hui, puis s'actualise au taux de l'acteur.

import type { Centimes } from '../argent/argent';
import { HORIZON_IRREGULIER_ANNEES, valeurDAvenir } from '../bots/marche-des-forets';
import { mortaliteDeFond } from '../foret/croissance';
import { jardinageParDefaut } from '../foret/jardinage';
import type { VolumeParHa } from '../foret/grandeurs';
import { lectureEnMemoire, pousser, type UniteForestiere } from '../foret/module-croissance';
import { lireTable, type Parametres } from '../parametres';
import { longueurDuMois } from '../temps/calendrier';
import { coupePossible, estMure, type Coupe } from './coupes';
import type { Monde } from './monde';

const ANNEES_DU_RYTHME = 5; // constante : rythme_coupe_unites_5_ans est une part sur cinq ans
const HORIZON_MAX_ANNEES = 150; // constante : technique, un peuplement qui ne mûrit jamais

const MOIS = Array.from({ length: 12 }, (_, i) => i + 1); // constante : calendrier

type Valoriser = (prelevement: VolumeParHa[], onReplante: boolean) => Centimes;

// D-0308 P5 : le rythme des propriétaires qui suivent un plan, « 80 % des unités coupées en 5 ans », tient lieu de
// rotation d'éclaircie.
export const rotationDesEclaircies = (p: Parametres): number => ANNEES_DU_RYTHME / lireTable(p, 'rythme_coupe_unites_5_ans').A3;

// Les coupes que ferait un propriétaire qui suit un plan, jusqu'à la coupe finale ou `horizonAnnees`.
export function creerCoupesAVenir(monde: () => Monde, p: Parametres) {
  const lois = lectureEnMemoire(p);
  const rotationParDefaut = jardinageParDefaut(p).rotationAnnees;
  const rotationEclaircie = rotationDesEclaircies(p);

  function uneAnneeMoyenne(unite: UniteForestiere): UniteForestiere {
    const loi = lois(unite.type, unite.peuplement.traitement === 'irregulier');
    let { peuplement } = unite;
    let morts = 0;
    for (const mois of MOIS) {
      const pas = pousser(peuplement, loi, { joursDuMois: longueurDuMois(mois), effetAnnee: 1 });
      peuplement = pas.etat;
      morts += pas.mortalite;
    }
    return { ...unite, peuplement: mortaliteDeFond(peuplement, loi.tauxDeMortalite, morts).etat };
  }

  // `premiereDans` : les années d'ici à la première coupe d'entretien, quand on sait de quand date la dernière.
  return function coupesAVenir(depart: UniteForestiere, horizonAnnees = HORIZON_MAX_ANNEES, premiereDans?: number): { dansAnnees: number; coupe: Coupe }[] {
    const irregulier = depart.peuplement.traitement === 'irregulier';
    const horizon = Math.min(horizonAnnees, irregulier ? HORIZON_IRREGULIER_ANNEES : HORIZON_MAX_ANNEES);
    const rotation = irregulier ? depart.jardinage?.rotationAnnees ?? rotationParDefaut : rotationEclaircie;
    const coupes: { dansAnnees: number; coupe: Coupe }[] = [];
    let unite = depart;
    let prochaine = premiereDans ?? rotation;
    for (let dansAnnees = 0; dansAnnees <= horizon; dansAnnees++) {
      const { peuplement } = unite;
      const tour = dansAnnees >= prochaine;
      // Chercher les arbres d'une éclaircie coûte cher : seulement quand c'est son tour.
      const coupe = tour || estMure(unite, monde(), p) ? coupePossible(unite, monde(), p) : null;
      if (coupe !== null) coupes.push({ dansAnnees, coupe });
      if (coupe?.repartDeZero) return coupes;
      if (tour) prochaine += rotation;
      if (coupe !== null) unite = { ...unite, peuplement: { ...peuplement, volumeParClasse: peuplement.volumeParClasse.map((v, classe) => v - coupe.prelevement[classe]) } };
      unite = uneAnneeMoyenne(unite);
    }
    return coupes;
  };
}

export function creerValeurDAvenir(monde: () => Monde, p: Parametres) {
  const coupesAVenir = creerCoupesAVenir(monde, p);
  // D-0224 V1 : le traitement par défaut. Ce qu'un propriétaire a réglé ne vaut que pour lui.
  return ({ jardinage: _reglage, ...unite }: UniteForestiere, taux: number, valoriser: Valoriser): Centimes =>
    valeurDAvenir(coupesAVenir(unite).map(({ dansAnnees, coupe }) => ({ dansAnnees, montant: valoriser(coupe.prelevement, coupe.repartDeZero) })), taux, unite.peuplement.traitement === 'irregulier');
}
