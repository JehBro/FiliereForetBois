// Module « offres_du_joueur » : le joueur fait lui-même une offre sur une coupe en vente (V7).
//
// D-0142, D-0143 : à la séance, son offre part sous pli et la plus haute l'emporte ; de gré à gré,
// le vendeur répond le jour même. Le bois va à la scierie qu'il choisit (D-0329 P5) ; sans scierie, il
// attend au bord de la route.

import type { Centimes } from '../argent/argent';
import { peutRelancer, tientSaContreProposition } from '../bots/gre-a-gre';
import type { Reponse } from '../bots/moule';
import { versM3 } from '../foret/grandeurs';
import type { CommandeDatee, ContexteDePas, ModuleDuNoyau } from '../ordonnanceur/ordonnanceur';
import { lireNombre, type Parametres } from '../parametres';
import { peutAcheterLeLot } from './bots';
import { promisParLeJoueur, type LireModule } from './commandes-de-foret';
import { estSaisie, scieriesDuJoueur } from './exploitants';
import { acheteurs, estJourDeSeance, lotsDeLaSeance, type EtatDuMarche, type LotSurPied } from './marche-du-bois';
import type { Monde, Scierie } from './monde';
import { leJoueurVend } from './gestion-pour-autrui';
import type { EtatDesForets } from './proprietes';
import { MODULE_DES_OFFRES, type EtatDesOffresDeCoupe, type NegociationDeCoupe } from './offres-de-coupe';
import { annoncer, tresorerieLibre } from './ordres';
import { creerVendeursDeCoupes } from './vendeurs-de-coupes';

export interface CommandeDeCoupe {
  type: 'offrir_pour_une_coupe';
  lot: number;
  prix: Centimes;
  // Rang de la scierie qui recevra le bois ; null laisse le jeu la prendre quand il n'en a qu'une.
  scierie: number | null;
}

export type RefusDeCoupe = 'scierie_a_choisir' | 'coupe_plus_a_vendre' | 'scierie_saisie' | 'bois_inadapte' | 'vendeur_a_relancer' | 'tresorerie_insuffisante';

const CENTIMES_PAR_EURO = 100; // constante : unité de monnaie

const entier = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) > 0;

// Réduit la demande reçue à ce qui est attendu ; null si elle est illisible.
export function lireCommandeDeCoupe(recu: unknown): CommandeDeCoupe | null {
  const { type, lot, prix, scierie = null } = (recu ?? {}) as Record<string, unknown>;
  if (type !== 'offrir_pour_une_coupe' || !entier(lot) || !entier(prix)) return null;
  return scierie === null || (Number.isSafeInteger(scierie) && (scierie as number) >= 0) ? { type, lot, prix, scierie: scierie as number | null } : null;
}

// Ce qu'il peut engager : le bois acheté se paie plus tard, donc tout ce qu'il doit déjà est réservé.
export const disponiblePourUneCoupe = (lire: LireModule, jourDeJeu: number, monde: Monde): Centimes =>
  Math.max(0, tresorerieLibre({ lire, jourDeJeu }, monde, monde.joueur, Infinity) - promisParLeJoueur(lire, monde));

export function creerVerificationDesCoupes(monde: () => Monde, p: Parametres) {
  // Pourquoi cette scierie ne peut pas recevoir ce lot, quel que soit le prix.
  function empechementDeLaScierie(lot: LotSurPied, scierie: Scierie, lire: LireModule): RefusDeCoupe | null {
    if (estSaisie(lire, scierie.id)) return 'scierie_saisie';
    return peutAcheterLeLot(scierie, lot, monde()) ? null : 'bois_inadapte';
  }

  // Pourquoi il ne peut faire aucune offre sur ce lot. D-0326 P4 : sans scierie, il revend le bois au
  // bord de la route.
  function empechement(lot: LotSurPied, lire: LireModule): RefusDeCoupe | null {
    const causes = scieriesDuJoueur(lire, monde()).map((s) => empechementDeLaScierie(lot, s, lire));
    return causes.includes(null) ? null : causes[0] ?? null;
  }

  // D-0329 P5 : seule, sa scierie est prise sans question.
  function destination({ scierie: choisie }: CommandeDeCoupe, lire: LireModule): Scierie | null | 'a_choisir' {
    const siennes = scieriesDuJoueur(lire, monde());
    if (siennes.length <= 1 && choisie === null) return siennes[0] ?? null;
    return siennes.find((s) => s.rang === choisie) ?? 'a_choisir';
  }

  function refus(demande: CommandeDeCoupe, jour: number, lire: LireModule): RefusDeCoupe | null {
    const { lot: id, prix } = demande;
    const lot = lire<EtatDuMarche>('marche').lots.find((l) => l.id === id);
    if (lot === undefined || lot.enVenteDepuis === null || leJoueurVend(monde(), lire<EtatDesForets>('forets'), lot)) return 'coupe_plus_a_vendre';
    const scierie = destination(demande, lire);
    if (scierie === 'a_choisir') return 'scierie_a_choisir';
    const cause = scierie === null ? null : empechementDeLaScierie(lot, scierie, lire);
    if (cause !== null) return cause;
    const { offres, negociations } = lire<EtatDesOffresDeCoupe>(MODULE_DES_OFFRES);
    const derniere = negociations.find((n) => n.lot === id);
    if (derniere?.echanges === null && !peutRelancer(derniere.jour, jour, lireNombre(p, 'delai_relance_jours'))) return 'vendeur_a_relancer';
    // Une nouvelle offre remplace la précédente, dont l'argent se libère.
    const dejaPromis = offres.find((o) => o.lot === id)?.prix ?? 0;
    return prix > disponiblePourUneCoupe(lire, jour, monde()) + dejaPromis ? 'tresorerie_insuffisante' : null;
  }

  return { empechement, empechementDeLaScierie, destination, refus };
}

export function creerCoupesAcheteesParLeJoueur(monde: () => Monde, p: Parametres, { refus, destination }: ReturnType<typeof creerVerificationDesCoupes>): ModuleDuNoyau {
  const vendeurs = creerVendeursDeCoupes(monde, p);

  // I-0061 §2, comme pour une forêt : le vendeur accepte, demande plus, ou refuse net.
  function negocier(etat: EtatDesOffresDeCoupe, lot: LotSurPied, offre: Centimes, pour: number | null, contexte: ContexteDePas): EtatDesOffresDeCoupe {
    const m3 = versM3(lot.volumeAnnonce);
    const derniere = etat.negociations.find((n) => n.lot === lot.id);
    const reponse: Reponse = tientSaContreProposition(offre, derniere, contexte.jourDeJeu, lireNombre(p, 'delai_relance_jours'))
      ? { action: 'accepte' }
      : vendeurs.reponse(lot, vendeurs.position(lot, contexte), offre / m3);
    const autres = etat.negociations.filter((n) => n !== derniere);
    if (reponse.action === 'accepte') {
      annoncer(contexte, { unite: lot.unite, nom: 'offre_de_coupe_acceptee', montant: offre });
      contexte.ordonner('marche', { type: 'conclure', lot: lot.id, acheteur: monde().joueur, prix: offre, ...(pour === null ? {} : { pour }) });
      return { ...etat, negociations: autres };
    }
    const echanges = (derniere?.echanges ?? 0) + 1;
    const rompt = reponse.action === 'refuse' || echanges > lireNombre(p, 'echanges_max');
    // Une offre se fait en euros : à l'euro au-dessus, le vendeur retrouve bien son prix.
    const contreProposition = rompt ? null : Math.ceil(((reponse as { prix: Centimes }).prix * m3) / CENTIMES_PAR_EURO) * CENTIMES_PAR_EURO;
    const suite: NegociationDeCoupe = { lot: lot.id, jour: contexte.jourDeJeu, offre, echanges: rompt ? null : echanges, contreProposition };
    annoncer(contexte, { unite: lot.unite, nom: rompt ? 'offre_de_coupe_refusee' : 'contre_proposition_de_coupe', montant: contreProposition ?? offre });
    return { ...etat, negociations: [...autres, suite] };
  }

  // Le lendemain d'une séance, ou quand la coupe a quitté le marché : les offres sans suite se ferment.
  function fermer({ offres, negociations }: EtatDesOffresDeCoupe, contexte: ContexteDePas): EtatDesOffresDeCoupe {
    const { lots, ventes } = contexte.lire<EtatDuMarche>('marche');
    const enVente = (lot: number) => lots.some((l) => l.id === lot);
    const restent = offres.filter(({ lot, prix, enSeanceLe }) => {
      if (enSeanceLe === null && enVente(lot)) return true;
      const vente = ventes.find((v) => v.lot === lot);
      const unite = vente?.unite ?? lots.find((l) => l.id === lot)?.unite ?? null;
      if (vente?.acheteur !== monde().joueur) annoncer(contexte, { unite, nom: 'offre_de_coupe_perdue', montant: prix });
      return false;
    });
    return { offres: restent, negociations: negociations.filter((n) => enVente(n.lot)) };
  }

  function deposerLesPlis(etat: EtatDesOffresDeCoupe, contexte: ContexteDePas): EtatDesOffresDeCoupe {
    const { jourDeJeu, lire } = contexte;
    if (etat.offres.length === 0 || !estJourDeSeance(jourDeJeu, monde(), p)) return etat;
    const catalogue = new Set(lotsDeLaSeance(lire<EtatDuMarche>('marche'), jourDeJeu, monde()).map((l) => l.id));
    const acheteur = acheteurs(monde()).indexOf(monde().joueur);
    const offres = etat.offres.map((offre) => {
      if (!catalogue.has(offre.lot)) return offre;
      // Son argent est déjà mis de côté pour ce pli.
      contexte.ordonner('marche', { type: 'offrir', offre: { acheteur, lot: offre.lot, montantCentimes: offre.prix, engageCentimes: 0, ...(offre.pour === null ? {} : { pour: offre.pour }) } });
      return { ...offre, enSeanceLe: jourDeJeu };
    });
    return { ...etat, offres };
  }

  return {
    nom: MODULE_DES_OFFRES,
    rythme: 'jour',
    // Avant que les bots décident : sa scierie laisse au joueur les coupes dont il s'occupe.
    etape: 'bots',
    etatInitial: (): EtatDesOffresDeCoupe => ({ offres: [], negociations: [] }),
    agir: (etat, contexte) => deposerLesPlis(fermer(etat as EtatDesOffresDeCoupe, contexte), contexte),
    // Le contenu a été lu à la réception (lireCommandeDeCoupe).
    appliquerCommande(recu, commande: CommandeDatee, contexte) {
      const etat = recu as EtatDesOffresDeCoupe;
      const { lire, jourDeJeu } = contexte;
      const demande = commande as unknown as CommandeDeCoupe;
      const lot = lire<EtatDuMarche>('marche').lots.find((l) => l.id === demande.lot);
      if (lot === undefined || refus(demande, jourDeJeu, lire) !== null) {
        annoncer(contexte, { unite: lot?.unite ?? null, nom: 'commande_sans_effet' });
        return etat;
      }
      const pour = (destination(demande, lire) as Scierie | null)?.rang ?? null;
      if (lot.enGreAGre) return negocier(etat, lot, demande.prix, pour, contexte);
      return { ...etat, offres: [...etat.offres.filter((o) => o.lot !== lot.id), { lot: lot.id, prix: demande.prix, pour, enSeanceLe: null }] };
    },
  };
}
