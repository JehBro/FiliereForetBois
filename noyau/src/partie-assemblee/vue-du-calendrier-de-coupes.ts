// Ce que le joueur voit de son calendrier de coupes (U-0150) : mois par mois, ses coupes face à la file des
// entreprises, à ses contrats et au bois qui se vendra dans le bassin ; et ce que le jeu lui propose.

import type { Centimes } from '../argent/argent';
import { versM3 } from '../foret/grandeurs';
import type { EtatDeLaForet } from '../foret/module-croissance';
import type { Parametres } from '../parametres';
import { moisPlusTard } from '../temps/calendrier';
import { calendrierDuJoueur, coupeProgrammee, moisDuCalendrier, moisPropose, type DemandeDeCoupe } from './calendrier-de-coupes';
import { creerReglesDeChantier, fileDesETF, type EtatDeLExploitation } from './chantiers';
import { creerVerification, type LireModule } from './commandes-de-foret';
import { contratsDuJoueur, livraisonsPrevues } from './contrats-d-appro';
import { boisDeLaCoupe, volumeTotal } from './coupes';
import { coupeDuJoueur, type SorteDeCoupe } from './coupes-du-joueur';
import { creerExpertises, uniteExpertisee } from './expertises';
import { estConfiee } from './gestion-pour-autrui';
import { estSaisie, scieriesDuJoueur } from './exploitants';
import type { Monde } from './monde';
import { creerPlanDeGestion, type SortePrevue } from './plan-de-gestion';
import type { ContexteDePrevision, PrevisionsDeVentes } from './previsions-de-ventes';
import { proprietesActuelles, type EtatDesForets } from './proprietes';
import { creerValeurDesForets } from './valeur-des-forets';

export interface CoupeDuCalendrier<Date = number> {
  unite: number;
  sorte: SorteDeCoupe;
  // `numero` : ce que le serveur attend pour ce mois.
  mois: { numero: number; le: Date };
  vente: { enSeance: boolean; prixMinimumCentimes: Centimes | null } | { scierie: number };
  // Inscrite au plan de gestion : elle se fait sans demander.
  auPlan: boolean;
  // null : la forêt n'est pas expertisée.
  volumeM3: number | null;
}

export interface VueDuCalendrier<Date = number> {
  // Dans l'ordre des mois des prévisions, le mois en cours d'abord.
  parMois: { enFileM3: number; aLivrerM3: number; aRecevoirM3: number }[];
  // Combien de mois attendrait une coupe vendue aujourd'hui.
  attenteMois: number;
  coupes: CoupeDuCalendrier<Date>[];
  // Un prix minimum null est à fixer par le joueur : il ne connaît pas son bois.
  proposees: CoupeDuCalendrier<Date>[];
  forets: { unite: number; aMoi: boolean; prixMinimumCentimes: Record<SortePrevue, Centimes | null> }[];
  scieries: number[];
  moisPossibles: { numero: number; le: Date }[];
}

export function creerVueDuCalendrier(monde: () => Monde, p: Parametres) {
  const valeurs = creerValeurDesForets(monde, p);
  const verification = creerVerification(monde, p, creerExpertises(p), valeurs);
  const plan = creerPlanDeGestion(monde, p);
  const chantiers = creerReglesDeChantier(monde, p);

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

  function volumeM3(unite: number, sorte: SorteDeCoupe, lire: LireModule): number | null {
    const connue = uniteExpertisee(lire<EtatDeLaForet>('croissance').unites[unite], lire<EtatDesForets>('forets'), unite);
    const coupe = connue === null ? null : coupeDuJoueur(sorte, connue, monde(), p);
    return coupe === null ? null : versM3(volumeTotal(boisDeLaCoupe(coupe, connue!, monde())));
  }

  const venteDe = (demande: DemandeDeCoupe): CoupeDuCalendrier['vente'] => (demande.type === 'livrer_une_coupe' ? { scierie: demande.scierie } : { enSeance: demande.enSeance, prixMinimumCentimes: demande.prixMinimum });

  // D-0160 S7, en assisté : le programme de son plan ou, s'il n'en a pas, celui que proposerait un professionnel.
  function proposer(ventes: PrevisionsDeVentes, { lire, jourDeJeu: jour }: ContexteDePrevision): CoupeDuCalendrier[] {
    const forets = lire<EtatDesForets>('forets');
    const enVigueur = plan.enVigueur(forets, jour);
    const attendus = new Map(ventes.mois.map((m, rang) => [m, ventes.bois.filter((b) => b.mois === rang).reduce((s, b) => s + b.aScierM3 + b.industrieM3, 0)]));
    const compter = (m: number, m3: number | null) => attendus.set(m, (attendus.get(m) ?? 0) + (m3 ?? 0));
    for (const { mois, demande } of calendrierDuJoueur(forets)) compter(mois, volumeM3(demande.unite, demande.coupe, lire));
    const vues = new Set<number>();
    return (enVigueur?.coupes ?? plan.programmePropose(jour, lire)).flatMap(({ unite, sorte, annee }): CoupeDuCalendrier[] => {
      const mois = moisPropose({ annee }, attendus, jour, p);
      if (mois === null || vues.has(unite) || coupeProgrammee(forets, unite) !== null) return [];
      const scierie = forets.rattachements[unite];
      const prixMinimumCentimes = verification.series.prixMinimumPropose(unite, sorte, lire);
      const vendre: DemandeDeCoupe = { type: 'vendre_une_coupe', unite, coupe: sorte, enSeance: true, prixMinimum: prixMinimumCentimes ?? 1 };
      // Une forêt déjà en vente ou en chantier attend l'an prochain. Une éclaircie peut mûrir d'ici au mois choisi.
      if (!['rien_a_couper', null].includes(verification.refus(vendre, jour, lire)) || verification.refus({ type: 'programmer_une_coupe', unite, mois, demande: vendre }, jour, lire) !== null) return [];
      const livrable = scierie !== undefined && ['rien_a_couper', null].includes(verification.refus({ type: 'livrer_une_coupe', unite, coupe: sorte, scierie }, jour, lire));
      vues.add(unite);
      const volume = volumeM3(unite, sorte, lire);
      compter(mois, volume);
      return [{ unite, sorte, mois: { numero: mois, le: mois }, vente: livrable ? { scierie } : { enSeance: true, prixMinimumCentimes }, auPlan: enVigueur !== null, volumeM3: volume }];
    });
  }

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
        unite: demande.unite, sorte: demande.coupe, mois: { numero: mois, le: mois }, vente: venteDe(demande),
        auPlan: plan.coupePrevue(forets, demande.unite, demande.coupe, mois) !== null, volumeM3: volumeM3(demande.unite, demande.coupe, lire),
      })),
      proposees: forets.gestion.confiee === null ? proposer(ventes, contexte) : [],
      forets: proposables.map(([unite, aMoi]) => ({ unite, aMoi, prixMinimumCentimes: { entretien: verification.series.prixMinimumPropose(unite, 'entretien', lire), finale: verification.series.prixMinimumPropose(unite, 'finale', lire) } })),
      scieries: scieriesDuJoueur(lire, monde()).filter((s) => !estSaisie(lire, s.id)).map((s) => s.rang),
      moisPossibles: moisDuCalendrier(jour).map((m) => ({ numero: m, le: m })),
    };
  };
}
