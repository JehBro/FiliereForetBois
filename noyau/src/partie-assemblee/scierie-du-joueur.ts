// Module « scierie_du_joueur » : acheter une scierie à un bot, avec un prêt gagé sur elle
// (U-0036, D-0256, D-0257), et suivre ce qu'il lui reste à acheter chaque semaine.
//
// Pas encore construits : la revente (U-0045), le changement de ligne (U-0070), le séchoir, le
// carnet de commandes et le tronçonnage.

import type { Centimes } from '../argent/argent';
import { peutRelancer } from '../bots/gre-a-gre';
import { repondre } from '../bots/moule';
import type { CommandeDatee, ContexteDePas, ModuleDuNoyau, Ordre } from '../ordonnanceur/ordonnanceur';
import { lireNombre, type Parametres } from '../parametres';
import { jourDeLaSemaine } from '../temps/calendrier';
import { cleDuBois, lignesDAchat } from './achats-du-scieur';
import type { LireModule } from './commandes-de-foret';
import { creerVerificationDesPrets, lirePretDemande, type RefusDePret } from './emprunts';
import { MODULE_DE_LA_SCIERIE, type EtatDeLaScierieDuJoueur, type NegociationDeScierie } from './exploitants';
import type { EtatDuMarche } from './marche-du-bois';
import type { Monde, Scierie } from './monde';
import { annoncer, caractere, EXTERIEUR, payer } from './ordres';
import type { PretDemande } from './proprietes';
import { creerValeurDesScieries } from './valeur-des-scieries';

export interface CommandeDeScierie {
  type: 'offrir_pour_une_scierie';
  scierie: number;
  prix: Centimes;
  pret: PretDemande | null;
  // Écrit par le serveur : le joueur a choisi le métier de scieur au départ (D-0289 P2).
  scieurDeDepart: boolean;
}

export type RefusDeScierie = 'scierie_inconnue' | 'deja_une_scierie' | 'vendeur_a_relancer' | 'tresorerie_insuffisante' | RefusDePret;

const MOIS_PAR_AN = 12; // constante : calendrier
const JOURS_PAR_AN = 365; // constante : année de jeu, D-0183

// Réduit la demande reçue à ce qui est attendu ; null si elle est illisible.
export function lireCommandeDeScierie(recu: unknown, scieurDeDepart: boolean): CommandeDeScierie | null {
  const { type, scierie, prix, pret } = (recu ?? {}) as Record<string, unknown>;
  if (type !== 'offrir_pour_une_scierie' || !Number.isSafeInteger(scierie) || !Number.isSafeInteger(prix) || (prix as number) <= 0) return null;
  const demande = pret === undefined || pret === null ? null : lirePretDemande(pret);
  return demande === null && pret ? null : { type, scierie: scierie as number, prix: prix as number, pret: demande, scieurDeDepart };
}

// `disponible` : ce que le joueur peut dépenser, achats de forêts promis déduits.
export function creerVerificationDesScieries(monde: () => Monde, p: Parametres, disponible: (lire: LireModule) => Centimes) {
  const prets = creerVerificationDesPrets(monde, p);

  return function refus({ scierie: rang, prix, pret }: CommandeDeScierie, jour: number, lire: LireModule): RefusDeScierie | null {
    const scierie = monde().scieries[rang];
    if (scierie === undefined) return 'scierie_inconnue';
    const { possedee, negociations } = lire<EtatDeLaScierieDuJoueur>(MODULE_DE_LA_SCIERIE);
    if (possedee !== null) return 'deja_une_scierie';
    const derniere = negociations.find((n) => n.scierie === scierie.id);
    if (derniere?.echanges === null && !peutRelancer(derniere.jour, jour, lireNombre(p, 'delai_relance_jours'))) return 'vendeur_a_relancer';
    const emprunte = pret?.montant ?? 0;
    if (prix > disponible(lire) + emprunte) return 'tresorerie_insuffisante';
    if (emprunte > prix) return 'plafond_emprunt_depasse';
    return pret === null ? null : prets.refusDuPret(pret, prix, jour, lire);
  };
}

export function creerScierieDuJoueur(monde: () => Monde, p: Parametres, refus: ReturnType<typeof creerVerificationDesScieries>): ModuleDuNoyau {
  const valeurs = creerValeurDesScieries(p);

  // D-0289 P2 : deux mois d'achats de bois, au rythme de cette scierie depuis un an.
  function tresorerieDeDepart(scierie: Scierie, contexte: ContexteDePas): Centimes {
    const depuis = contexte.jourDeJeu - JOURS_PAR_AN;
    const achatsDeLAnnee = contexte.lire<EtatDuMarche>('marche').ventes.filter((v) => v.acheteur === scierie.id && v.jour > depuis).reduce((s, v) => s + v.prix, 0);
    return Math.round((achatsDeLAnnee * lireNombre(p, 'tresorerie_depart_scieur_joueur_mois_achats')) / MOIS_PAR_AN);
  }

  function acheter(scierie: Scierie, { prix, pret, scieurDeDepart }: CommandeDeScierie, contexte: ContexteDePas): EtatDeLaScierieDuJoueur {
    const { joueur } = monde();
    if (pret !== null) contexte.ordonner('emprunts', { type: 'signer', pret });
    payer(contexte, { de: joueur, vers: scierie.id, montant: prix, motif: { poste: 'achat_de_scierie' } });
    if (scieurDeDepart) payer(contexte, { de: EXTERIEUR, vers: joueur, montant: tresorerieDeDepart(scierie, contexte), motif: { poste: 'aide_au_depart' } });
    annoncer(contexte, { unite: null, scierie: scierie.rang, nom: 'scierie_achetee', montant: prix });
    return { possedee: { scierie: scierie.id, acheteeLe: contexte.jourDeJeu, prix }, negociations: [], resteAAcheterM3: {} };
  }

  // I-0061 §2, comme pour une forêt : le vendeur accepte, demande plus, ou refuse net.
  function negocier(etat: EtatDeLaScierieDuJoueur, commande: CommandeDeScierie, contexte: ContexteDePas): EtatDeLaScierieDuJoueur {
    const { jourDeJeu: jour, graine } = contexte;
    const scierie = monde().scieries[commande.scierie];
    const { prix: offre } = commande;
    const reponse = repondre('vendeur', valeurs.position(scierie, jour, caractere(scierie.id, graine, p)), offre);
    if (reponse.action === 'accepte') return acheter(scierie, commande, contexte);
    const derniere = etat.negociations.find((n) => n.scierie === scierie.id);
    const echanges = (derniere?.echanges ?? 0) + 1;
    const rompt = reponse.action === 'refuse' || echanges > lireNombre(p, 'echanges_max');
    const suite: NegociationDeScierie = { scierie: scierie.id, jour, offre, echanges: rompt ? null : echanges, contreProposition: rompt ? null : (reponse as { prix: Centimes }).prix };
    annoncer(contexte, { unite: null, scierie: scierie.rang, nom: rompt ? 'offre_refusee' : 'contre_proposition', montant: suite.contreProposition ?? offre });
    return { ...etat, negociations: [...etat.negociations.filter((n) => n !== derniere), suite] };
  }

  // Le lundi, la consigne ajoute la semaine à ce qu'il reste à acheter.
  function ajouterLaSemaine(etat: EtatDeLaScierieDuJoueur, contexte: ContexteDePas): EtatDeLaScierieDuJoueur {
    if (etat.possedee === null || jourDeLaSemaine(contexte.jourDeJeu, p) !== 0) return etat;
    const lignes = lignesDAchat(contexte.lire, monde().joueur, p) ?? [];
    return { ...etat, resteAAcheterM3: Object.fromEntries(lignes.map((l) => [cleDuBois(l), (etat.resteAAcheterM3[cleDuBois(l)] ?? 0) + l.volumeM3ParSemaine])) };
  }

  function executer(etat: EtatDeLaScierieDuJoueur, ordre: Ordre, contexte: ContexteDePas): EtatDeLaScierieDuJoueur {
    if (ordre.type === 'ceder') {
      const { rang } = monde().scieries.find((s) => s.id === etat.possedee!.scierie)!;
      annoncer(contexte, { unite: null, scierie: rang, nom: 'scierie_saisie', montant: ordre.montant as Centimes });
      return { ...etat, possedee: null, resteAAcheterM3: {} };
    }
    const bois = ordre.bois as Record<string, number>;
    return { ...etat, resteAAcheterM3: Object.fromEntries(Object.entries(etat.resteAAcheterM3).map(([cle, reste]) => [cle, reste - (bois[cle] ?? 0)])) };
  }

  return {
    nom: MODULE_DE_LA_SCIERIE,
    rythme: 'jour',
    // Avant que les bots décident : les achats de la scierie partent avec les leurs.
    etape: 'bots',
    etatInitial: (): EtatDeLaScierieDuJoueur => ({ possedee: null, negociations: [], resteAAcheterM3: {} }),
    agir: (etat, contexte) => ajouterLaSemaine(etat as EtatDeLaScierieDuJoueur, contexte),
    // Le contenu a été lu à la réception (lireCommandeDeScierie).
    appliquerCommande(recu, commande: CommandeDatee, contexte) {
      const etat = recu as EtatDeLaScierieDuJoueur;
      const demande = commande as unknown as CommandeDeScierie;
      if (refus(demande, contexte.jourDeJeu, contexte.lire) === null) return negocier(etat, demande, contexte);
      annoncer(contexte, { unite: null, scierie: demande.scierie, nom: 'commande_sans_effet' });
      return etat;
    },
    executerOrdre: (etat, ordre, contexte) => executer(etat as EtatDeLaScierieDuJoueur, ordre, contexte),
  };
}
