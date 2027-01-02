// Les coupes que le jeu propose au calendrier (U-0150, D-0160 S7 et S10), et celles que l'automatique y inscrit (D-0397).

import type { Centimes } from '../argent/argent';
import { versM3 } from '../foret/grandeurs';
import type { EtatDeLaForet } from '../foret/module-croissance';
import type { Parametres } from '../parametres';
import { anneeDe } from '../temps/calendrier';
import { automatiqueEstActif, avecLaCoupe, calendrierDuJoueur, coupeProgrammee, moisPropose, sortDeLaCoupe, voieProposee, type CoupeAuCalendrier, type DemandeDeCoupe } from './calendrier-de-coupes';
import type { creerVerification, LireModule } from './commandes-de-foret';
import { boisDeLaCoupe, peutPasserEnSeance, volumeTotal, type ChoixDEclaircie, type Composant } from './coupes';
import { coupeDuJoueur, type SorteDeCoupe } from './coupes-du-joueur';
import { uniteExpertisee } from './expertises';
import type { Monde } from './monde';
import type { ContexteDePrevision, PrevisionsDeVentes } from './previsions-de-ventes';
import type { EtatDesForets } from './proprietes';

export interface CoupeDuCalendrier<Date = number> {
  unite: number;
  sorte: SorteDeCoupe;
  // `numero` : ce que le serveur attend pour ce mois.
  mois: { numero: number; le: Date };
  // Le type et l'intensité que le joueur a choisis ; null : l'éclaircie par défaut, ou une autre coupe.
  eclaircie: ChoixDEclaircie | null;
  vente: { enSeance: boolean; prixMinimumCentimes: Centimes | null } | { scierie: number };
  // Inscrite au plan de gestion : elle se fait sans demander.
  auPlan: boolean;
  // null : la forêt n'est pas expertisée.
  volumeM3: number | null;
}

// Une coupe proposée, et l'année où son programme la prévoit.
export type CoupeProposee = CoupeDuCalendrier & { anneePrevue: number };

export function creerPropositionsDeCoupes(monde: () => Monde, p: Parametres, verification: ReturnType<typeof creerVerification>) {
  const { plan } = verification;

  // null : la forêt n'est pas expertisée, ou il n'y a rien à couper.
  function boisConnu(unite: number, sorte: SorteDeCoupe, lire: LireModule, eclaircie?: ChoixDEclaircie): Composant[] | null {
    const connue = uniteExpertisee(lire<EtatDeLaForet>('croissance').unites[unite], lire<EtatDesForets>('forets'), unite);
    const coupe = connue === null ? null : coupeDuJoueur(sorte, connue, monde(), p, eclaircie);
    return coupe === null ? null : boisDeLaCoupe(coupe, connue!, monde());
  }

  function volumeM3(...coupe: Parameters<typeof boisConnu>): number | null {
    const bois = boisConnu(...coupe);
    return bois === null ? null : versM3(volumeTotal(bois));
  }

  // D-0407 P2. Sans expertise, le joueur ne sait pas encore s'il y a du bois à scier.
  function seanceOuverte(...coupe: Parameters<typeof boisConnu>): boolean {
    const bois = boisConnu(...coupe);
    return bois === null || peutPasserEnSeance(bois);
  }

  return { volumeM3, seanceOuverte, proposer, inscrireLePlan };

  // D-0160 S7, en assisté : le programme de son plan ou, s'il n'en a pas, celui que proposerait un professionnel.
  function proposer(ventes: PrevisionsDeVentes, { lire, jourDeJeu: jour }: ContexteDePrevision): CoupeProposee[] {
    const forets = lire<EtatDesForets>('forets');
    const enVigueur = plan.enVigueur(forets, jour);
    const attendus = new Map(ventes.mois.map((m, rang) => [m, ventes.bois.filter((b) => b.mois === rang).reduce((s, b) => s + b.aScierM3 + b.industrieM3, 0)]));
    const compter = (m: number, m3: number | null) => attendus.set(m, (attendus.get(m) ?? 0) + (m3 ?? 0));
    for (const { mois, demande } of calendrierDuJoueur(forets)) compter(mois, volumeM3(demande.unite, demande.coupe, lire, demande.eclaircie));
    const vues = new Set<number>();
    return (enVigueur?.coupes ?? plan.programmePropose(jour, lire)).flatMap(({ unite, sorte, annee }): CoupeProposee[] => {
      const mois = moisPropose({ annee }, attendus, jour, p);
      if (mois === null || vues.has(unite) || coupeProgrammee(forets, unite) !== null) return [];
      const scierie = forets.rattachements[unite];
      const prixMinimumCentimes = verification.series.prixMinimumPropose(unite, sorte, lire);
      const enSeance = seanceOuverte(unite, sorte, lire);
      const vendre: DemandeDeCoupe = { type: 'vendre_une_coupe', unite, coupe: sorte, enSeance, prixMinimum: prixMinimumCentimes ?? 1 };
      // Une forêt déjà en vente ou en chantier attend l'an prochain. Une éclaircie peut mûrir d'ici au mois choisi.
      if (!['rien_a_couper', null].includes(verification.refus(vendre, jour, lire)) || verification.refus({ type: 'programmer_une_coupe', unite, mois, demande: vendre }, jour, lire) !== null) return [];
      const livrable = scierie !== undefined && ['rien_a_couper', null].includes(verification.refus({ type: 'livrer_une_coupe', unite, coupe: sorte, scierie }, jour, lire));
      vues.add(unite);
      const volume = volumeM3(unite, sorte, lire);
      compter(mois, volume);
      return [{ unite, sorte, eclaircie: null, mois: { numero: mois, le: mois }, vente: voieProposee(livrable) === 'livraison' ? { scierie } : { enSeance, prixMinimumCentimes }, auPlan: enVigueur !== null, anneePrevue: annee, volumeM3: volume }];
    });
  }

  // D-0397 P2 : rend le calendrier où l'automatique a inscrit les coupes du plan. Une forêt sans expertise attend que le
  // joueur fixe son prix.
  function inscrireLePlan(forets: EtatDesForets, prevoir: (contexte: ContexteDePrevision) => PrevisionsDeVentes, contexte: ContexteDePrevision): { etat: EtatDesForets; inscrites: number[] } {
    const { jourDeJeu: jour } = contexte;
    const aRetiree = (unite: number, annee: number) => (forets.coupesAutomatiques?.retirees ?? []).some((c) => c.unite === unite && c.annee === annee);
    const attendues = (plan.enVigueur(forets, jour)?.coupes ?? []).filter((c) => !aRetiree(c.unite, c.annee) && coupeProgrammee(forets, c.unite) === null && [anneeDe(jour), anneeDe(jour) + 1].includes(c.annee));
    // Prévoir les ventes du bassin coûte cher.
    if (!automatiqueEstActif(forets) || forets.gestion.confiee !== null || attendues.length === 0) return { etat: forets, inscrites: [] };
    const dAujourdhui: LireModule = <T>(module: string) => (module === 'forets' ? (forets as T) : contexte.lire<T>(module));
    const aJour = { ...contexte, lire: dAujourdhui };
    const coupes = proposer(prevoir(aJour), aJour)
      .flatMap((c): CoupeAuCalendrier[] => {
        const foretExpertisee = 'scierie' in c.vente || c.vente.prixMinimumCentimes !== null;
        if (sortDeLaCoupe(true, { ...c, retireeParLeJoueur: aRetiree(c.unite, c.anneePrevue), foretExpertisee, foretConfiee: false }, anneeDe(c.mois.numero)) !== 'inscrite') return [];
        const demande = demandeProposee(c);
        return demande === null ? [] : [{ mois: c.mois.numero, demande }];
      });
    return { etat: coupes.reduce(avecLaCoupe, forets), inscrites: coupes.map((c) => c.demande.unite) };
  }
}

function demandeProposee({ unite, sorte: coupe, vente }: CoupeDuCalendrier): DemandeDeCoupe | null {
  if ('scierie' in vente) return { type: 'livrer_une_coupe', unite, coupe, scierie: vente.scierie };
  const { enSeance, prixMinimumCentimes: prixMinimum } = vente;
  return prixMinimum === null ? null : { type: 'vendre_une_coupe', unite, coupe, enSeance, prixMinimum };
}
