// Ce que le joueur voit de son calendrier de coupes (U-0150) : mois par mois, ses coupes face à la file des
// entreprises, à ses contrats et au bois qui se vendra dans le bassin ; et ce que le jeu lui propose.

import type { Centimes } from '../argent/argent';
import { versM3 } from '../foret/grandeurs';
import type { EtatDeLaForet } from '../foret/module-croissance';
import type { Parametres } from '../parametres';
import { moisPlusTard } from '../temps/calendrier';
import { automatiqueEstActif, calendrierDuJoueur, moisDuCalendrier, type DemandeDeCoupe } from './calendrier-de-coupes';
import { creerReglesDeChantier, fileDesETF, type EtatDeLExploitation } from './chantiers';
import { creerVerification, type LireModule } from './commandes-de-foret';
import { contratsDuJoueur, livraisonsPrevues } from './contrats-d-appro';
import { coupeDuJoueur } from './coupes-du-joueur';
import { creerEclairciesAuChoix, type EclaircieAuChoix } from './eclaircies-au-choix';
import { creerExpertises, uniteExpertisee } from './expertises';
import { estConfiee } from './gestion-pour-autrui';
import { estSaisie, scieriesDuJoueur } from './exploitants';
import type { EtatDuMarche } from './marche-du-bois';
import type { Monde } from './monde';
import type { SortePrevue } from './plan-de-gestion';
import type { ContexteDePrevision, PrevisionsDeVentes } from './previsions-de-ventes';
import { creerPropositionsDeCoupes, type CoupeDuCalendrier } from './propositions-de-coupes';
import { proprietesActuelles, type EtatDesForets } from './proprietes';
import { creerValeurDesForets } from './valeur-des-forets';

export interface VueDuCalendrier<Date = number> {
  // Dans l'ordre des mois des prévisions, le mois en cours d'abord.
  parMois: { enFileM3: number; aLivrerM3: number; aRecevoirM3: number }[];
  // Combien de mois attendrait une coupe vendue aujourd'hui.
  attenteMois: number;
  coupes: CoupeDuCalendrier<Date>[];
  // Un prix minimum null est à fixer par le joueur : il ne connaît pas son bois.
  proposees: CoupeDuCalendrier<Date>[];
  // D-0397 : `unite`, l'une de ses forêts, sert à le régler ; null s'il n'a pas de plan agréé à suivre.
  automatique: { actif: boolean; unite: number | null };
  // `seanceOuverte` : faux quand il n'y a que du bois d'industrie (D-0407 P2).
  // `eclaircies` : celles de sa prochaine coupe d'entretien ; vide si ce n'est pas une éclaircie (D-0403 P2).
  forets: { unite: number; aMoi: boolean; eclaircies: EclaircieAuChoix[]; seanceOuverte: Record<SortePrevue, boolean>; prixMinimumCentimes: Record<SortePrevue, Centimes | null> }[];
  scieries: number[];
  moisPossibles: { numero: number; le: Date }[];
}

export function creerVueDuCalendrier(monde: () => Monde, p: Parametres) {
  const valeurs = creerValeurDesForets(monde, p);
  const verification = creerVerification(monde, p, creerExpertises(p), valeurs);
  const { plan } = verification;
  const propositions = creerPropositionsDeCoupes(monde, p, verification);
  const chantiers = creerReglesDeChantier(monde, p);
  const eclairciesDe = creerEclairciesAuChoix(monde, p, valeurs);

  // Les chantiers des entreprises du bassin, tels que la file avance aujourd'hui.
  function fileParMois(mois: number[], fin: number, { lire, jourDeJeu: jour }: ContexteDePrevision): number[] {
    const parMois = mois.map(() => 0);
    if (lire<EtatDeLExploitation>('exploitation').chantiers.chantiers.length === 0) return parMois;
    for (const { jour: le, sorties } of chantiers.journeesAVenir(lire, jour, fin - 1 - jour)) {
      const rang = mois.filter((debut) => debut <= le).length - 1;
      for (const { equipe, volume } of sorties) if (equipe > 0) parMois[rang] += versM3(volume);
    }
    return parMois;
  }

  function livraisonsParMois(mois: number[], fin: number, { lire, jourDeJeu: jour }: ContexteDePrevision) {
    const contrats = contratsDuJoueur(lire, monde());
    const total = (siens: typeof contrats) => siens.map((c) => livraisonsPrevues(c, [...mois, fin], jour)).reduce((s, l) => s.map((x, rang) => x + l[rang]), mois.map(() => 0));
    return { aLivrer: total(contrats.filter((c) => c.vendeur === monde().joueur)), aRecevoir: total(contrats.filter((c) => c.vendeur !== monde().joueur)) };
  }

  function eclairciesDeLaForet(unite: number, lire: LireModule): EclaircieAuChoix[] {
    const vraie = lire<EtatDeLaForet>('croissance').unites[unite];
    if (coupeDuJoueur('entretien', vraie, monde(), p)?.eclaircie === undefined) return [];
    return eclairciesDe(unite, uniteExpertisee(vraie, lire<EtatDesForets>('forets'), unite), lire<EtatDuMarche>('marche').indices, scieriesDuJoueur(lire, monde()));
  }

  const venteDe = (demande: DemandeDeCoupe, lire: LireModule): CoupeDuCalendrier['vente'] =>
    (demande.type === 'livrer_une_coupe' ? { scierie: demande.scierie } : { enSeance: demande.enSeance && propositions.seanceOuverte(demande.unite, demande.coupe, lire, demande.eclaircie), prixMinimumCentimes: demande.prixMinimum });

  return function vueDuCalendrier(ventes: PrevisionsDeVentes, contexte: ContexteDePrevision): VueDuCalendrier {
    const { lire, jourDeJeu: jour } = contexte;
    const forets = lire<EtatDesForets>('forets');
    const { joueur } = monde();
    const fin = moisPlusTard(ventes.mois[0], ventes.mois.length);
    const file = fileParMois(ventes.mois, fin, contexte);
    const { aLivrer, aRecevoir } = livraisonsParMois(ventes.mois, fin, contexte);
    const siennes = new Map(proprietesActuelles(monde(), forets).proprietaires.filter((pr) => pr.id === joueur || estConfiee(forets, pr.id)).flatMap((pr) => pr.unites.map((unite) => [unite, pr.id === joueur] as const)));
    const proposables = [...siennes].filter(([unite]) => verification.refus({ type: 'programmer_une_coupe', unite, mois: moisDuCalendrier(jour)[0], demande: { type: 'vendre_une_coupe', unite, coupe: 'entretien', enSeance: true, prixMinimum: 1 } }, jour, lire) === null);
    return {
      parMois: ventes.mois.map((_, rang) => ({ enFileM3: file[rang], aLivrerM3: aLivrer[rang], aRecevoirM3: aRecevoir[rang] })),
      attenteMois: fileDesETF(lire<EtatDeLExploitation>('exploitation'), p).mois,
      coupes: calendrierDuJoueur(forets).filter((c) => siennes.has(c.demande.unite)).map(({ mois, demande }) => ({
        unite: demande.unite, sorte: demande.coupe, eclaircie: demande.eclaircie ?? null, mois: { numero: mois, le: mois }, vente: venteDe(demande, lire),
        auPlan: plan.coupePrevue(forets, demande.unite, demande.coupe, mois) !== null, volumeM3: propositions.volumeM3(demande.unite, demande.coupe, lire, demande.eclaircie),
      })),
      proposees: forets.gestion.confiee === null ? propositions.proposer(ventes, contexte).map(({ anneePrevue: _, ...coupe }) => coupe) : [],
      automatique: { actif: automatiqueEstActif(forets), unite: plan.enVigueur(forets, jour) === null ? null : ([...siennes].find(([, aMoi]) => aMoi)?.[0] ?? null) },
      forets: proposables.map(([unite, aMoi]) => ({ unite, aMoi, eclaircies: eclairciesDeLaForet(unite, lire), seanceOuverte: { entretien: propositions.seanceOuverte(unite, 'entretien', lire), finale: propositions.seanceOuverte(unite, 'finale', lire) }, prixMinimumCentimes: { entretien: verification.series.prixMinimumPropose(unite, 'entretien', lire), finale: verification.series.prixMinimumPropose(unite, 'finale', lire) } })),
      scieries: scieriesDuJoueur(lire, monde()).filter((s) => !estSaisie(lire, s.id)).map((s) => s.rang),
      moisPossibles: moisDuCalendrier(jour).map((m) => ({ numero: m, le: m })),
    };
  };
}
