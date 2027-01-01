// Module « scierie_du_joueur » : acheter une scierie à un bot, avec un prêt gagé sur elle
// (U-0036, D-0256, D-0257, D-0314), et suivre ce qu'il lui reste à acheter chaque semaine. Il peut en
// avoir plusieurs (D-0329 P5).
//
// Pas encore construits : la revente (D-0357) et le tronçonnage.

import type { Centimes } from '../argent/argent';
import { peutRelancer, tientSaContreProposition } from '../bots/gre-a-gre';
import { repondre, type Reponse } from '../bots/moule';
import { creditDeTresorerieScierie } from '../economie/preteurs';
import type { CommandeDatee, ContexteDePas, ModuleDuNoyau, Ordre } from '../ordonnanceur/ordonnanceur';
import { lireNombre, type Parametres } from '../parametres';
import { jourDeLaSemaine } from '../temps/calendrier';
import { cleDuBois, lignesDAchat, resteAAcheter } from './achats-du-scieur';
import { JOURS_PAR_SEMAINE, lignesDeLaSemaine } from './programme';
import type { EtatDesPlans } from './sciage';
import { chantierDeLigne, creerChangementDeLigne } from './changement-de-ligne';
import type { LireModule } from './commandes-de-foret';
import { scierieRemiseCeSoir } from './depart-des-scolytes';
import { creerVerificationDesPrets, lirePretDemande, type RefusDePret } from './emprunts';
import { enchereDe, estSaisie, MODULE_DE_LA_SCIERIE, MODULE_DU_PARC, scierieActuelle, scieriesDuJoueur, scieriesOuvertes, type EtatDeLaScierieDuJoueur, type NegociationDeScierie } from './exploitants';
import type { EtatDuMarche } from './marche-du-bois';
import type { Monde, Scierie } from './monde';
import { annoncer, caractere, EXTERIEUR, payer } from './ordres';
import type { PretDemande } from './proprietes';
import { creerValeurDesScieries } from './valeur-des-scieries';
import { TAILLES_DE_LIGNE, type TailleDeLigne } from './valeurs';

export interface CommandeDeScierie {
  type: 'offrir_pour_une_scierie' | 'encherir_pour_une_scierie';
  scierie: number;
  prix: Centimes;
  pret: PretDemande | null;
  // Le crédit de trésorerie que la banque ouvre à l'achat (D-0314 P1).
  credit: boolean;
  // Écrit par le serveur : le joueur a choisi le métier de scieur au départ (D-0289 P2).
  scieurDeDepart: boolean;
}

// U-0070 : une ligne neuve, de la même taille ou d'une autre.
export interface RemplacementDeLigne {
  type: 'remplacer_la_ligne';
  scierie: number;
  ligne: TailleDeLigne;
  pret: PretDemande | null;
}

export type OffreAuxEncheres = CommandeDeScierie & { type: 'encherir_pour_une_scierie' };
type Achat = Omit<CommandeDeScierie, 'type'>;

export type RefusDeScierie = 'scierie_inconnue' | 'scierie_fermee' | 'aux_encheres' | 'pas_aux_encheres' | 'deja_la_votre' | 'pas_votre_scierie' | 'scierie_saisie' | 'ligne_en_chantier' | 'vendeur_a_relancer' | 'tresorerie_insuffisante' | RefusDePret;

// Celui qui applique la commande.
export const moduleDeLaCommande = ({ type }: Pick<CommandeDeScierie | RemplacementDeLigne, 'type'>) => (type === 'offrir_pour_une_scierie' ? MODULE_DE_LA_SCIERIE : MODULE_DU_PARC);

const MOIS_PAR_AN = 12; // constante : calendrier
const JOURS_PAR_AN = 365; // constante : année de jeu, D-0183

// Réduit la demande reçue à ce qui est attendu ; null si elle est illisible.
export function lireCommandeDeScierie(recu: unknown, scieurDeDepart: boolean): CommandeDeScierie | RemplacementDeLigne | null {
  const { type, scierie, ligne, prix, pret, credit } = (recu ?? {}) as Record<string, unknown>;
  const demande = pret === undefined || pret === null ? null : lirePretDemande(pret);
  if (!Number.isSafeInteger(scierie) || (demande === null && pret)) return null;
  if (type === 'remplacer_la_ligne') return TAILLES_DE_LIGNE.includes(ligne as TailleDeLigne) ? { type, scierie: scierie as number, ligne: ligne as TailleDeLigne, pret: demande } : null;
  if ((type !== 'offrir_pour_une_scierie' && type !== 'encherir_pour_une_scierie') || !Number.isSafeInteger(prix) || (prix as number) <= 0) return null;
  return { type, scierie: scierie as number, prix: prix as number, pret: demande, credit: credit === true, scieurDeDepart };
}

// `disponible` : ce que le joueur peut dépenser, achats de forêts promis déduits.
export function creerVerificationDesScieries(monde: () => Monde, p: Parametres, disponible: (lire: LireModule) => Centimes) {
  const prets = creerVerificationDesPrets(monde, p);

  const changement = creerChangementDeLigne(p);

  function refusDePaiement(prix: Centimes, pret: PretDemande | null, jour: number, lire: LireModule): RefusDeScierie | null {
    const emprunte = pret?.montant ?? 0;
    if (prix > disponible(lire) + emprunte) return 'tresorerie_insuffisante';
    if (emprunte > prix) return 'plafond_emprunt_depasse';
    return pret === null ? null : prets.refusDuPret(pret, prix, jour, lire);
  }

  return function refus(commande: CommandeDeScierie | RemplacementDeLigne, jour: number, lire: LireModule): RefusDeScierie | null {
    if (monde().scieries[commande.scierie] === undefined) return 'scierie_inconnue';
    const scierie = scierieActuelle(lire, monde(), commande.scierie);
    if (commande.type === 'remplacer_la_ligne') {
      if (!scieriesDuJoueur(lire, monde()).includes(scierie)) return 'pas_votre_scierie';
      if (estSaisie(lire, scierie.id)) return 'scierie_saisie';
      return chantierDeLigne(lire, scierie) !== null ? 'ligne_en_chantier' : refusDePaiement(changement.prix(scierie, commande.ligne), commande.pret, jour, lire);
    }
    const { type, prix, pret } = commande;
    const { negociations } = lire<EtatDeLaScierieDuJoueur>(MODULE_DE_LA_SCIERIE);
    if (scieriesDuJoueur(lire, monde()).includes(scierie)) return 'deja_la_votre';
    if (!scieriesOuvertes(lire, monde()).includes(scierie)) return 'scierie_fermee';
    const enchere = enchereDe(lire, scierie.id) !== null;
    if (type === 'encherir_pour_une_scierie' && !enchere) return 'pas_aux_encheres';
    if (type === 'offrir_pour_une_scierie' && enchere) return 'aux_encheres';
    const derniere = negociations.find((n) => n.scierie === scierie.id);
    if (type === 'offrir_pour_une_scierie' && derniere?.echanges === null && !peutRelancer(derniere.jour, jour, lireNombre(p, 'delai_relance_jours'))) return 'vendeur_a_relancer';
    return refusDePaiement(prix, pret, jour, lire);
  };
}

// Ce que la scierie a dépensé en bois sur pied par mois, depuis un an.
export function achatsDeBoisMensuels(scierie: Scierie, jour: number, lire: LireModule): Centimes {
  const depuis = jour - JOURS_PAR_AN;
  return Math.round(lire<EtatDuMarche>('marche').ventes.filter((v) => v.acheteur === scierie.id && v.jour > depuis).reduce((s, v) => s + v.prix, 0) / MOIS_PAR_AN);
}

export const creditDeLaBanque = (scierie: Scierie, jour: number, lire: LireModule, p: Parametres): Centimes =>
  creditDeTresorerieScierie(achatsDeBoisMensuels(scierie, jour, lire), lireNombre(p, 'credit_tresorerie_scierie_mois'));

export function creerScierieDuJoueur(monde: () => Monde, p: Parametres, refus: ReturnType<typeof creerVerificationDesScieries>): ModuleDuNoyau {
  const valeurs = creerValeurDesScieries(p);

  // D-0289 P2 : deux mois d'achats de bois, au rythme de cette scierie depuis un an.
  const tresorerieDeDepart = (scierie: Scierie, { jourDeJeu, lire }: ContexteDePas): Centimes =>
    achatsDeBoisMensuels(scierie, jourDeJeu, lire) * lireNombre(p, 'tresorerie_depart_scieur_joueur_mois_achats');

  function acheter(etat: EtatDeLaScierieDuJoueur, { scierie: rang, prix, pret, credit, scieurDeDepart }: Achat, contexte: ContexteDePas): EtatDeLaScierieDuJoueur {
    const { joueur } = monde();
    const scierie = scierieActuelle(contexte.lire, monde(), rang);
    if (pret !== null) contexte.ordonner('emprunts', { type: 'signer', pret });
    // D-0314 P1 : il s'ajoute au prêt d'achat, hors du plafond de celui-ci.
    const avance = credit ? creditDeLaBanque(scierie, contexte.jourDeJeu, contexte.lire, p) : 0;
    if (avance > 0) contexte.ordonner('emprunts', { type: 'signer', nature: 'credit_de_tresorerie', pret: { montant: avance, dureeAnnees: lireNombre(p, 'duree_credit_tresorerie_mois') / MOIS_PAR_AN } });
    payer(contexte, { de: joueur, vers: scierie.id, montant: prix, motif: { poste: 'achat_de_scierie' } });
    const aideDue = scieurDeDepart && !etat.aideAuDepartRecue;
    if (aideDue) payer(contexte, { de: EXTERIEUR, vers: joueur, montant: tresorerieDeDepart(scierie, contexte), motif: { poste: 'aide_au_depart' } });
    annoncer(contexte, { unite: null, scierie: scierie.rang, nom: 'scierie_achetee', montant: prix });
    return {
      ...etat,
      possedees: [...etat.possedees, { scierie: scierie.id, acheteeLe: contexte.jourDeJeu, prix }],
      negociations: etat.negociations.filter((n) => n.scierie !== scierie.id),
      aideAuDepartRecue: etat.aideAuDepartRecue || aideDue,
    };
  }

  // I-0061 §2, comme pour une forêt : le vendeur accepte, demande plus, ou refuse net.
  function negocier(etat: EtatDeLaScierieDuJoueur, commande: CommandeDeScierie, contexte: ContexteDePas): EtatDeLaScierieDuJoueur {
    const { jourDeJeu: jour, graine } = contexte;
    const scierie = scierieActuelle(contexte.lire, monde(), commande.scierie);
    const { prix: offre } = commande;
    const derniere = etat.negociations.find((n) => n.scierie === scierie.id);
    const reponse: Reponse = tientSaContreProposition(offre, derniere, contexte.jourDeJeu, lireNombre(p, 'delai_relance_jours'))
      ? { action: 'accepte' }
      : repondre('vendeur', valeurs.position(scierie, jour, caractere(scierie.id, graine, p), contexte.lire), offre);
    if (reponse.action === 'accepte') return acheter(etat, commande, contexte);
    const echanges = (derniere?.echanges ?? 0) + 1;
    const rompt = reponse.action === 'refuse' || echanges > lireNombre(p, 'echanges_max');
    const suite: NegociationDeScierie = { scierie: scierie.id, jour, offre, echanges: rompt ? null : echanges, contreProposition: rompt ? null : (reponse as { prix: Centimes }).prix };
    annoncer(contexte, { unite: null, scierie: scierie.rang, nom: rompt ? 'offre_refusee' : 'contre_proposition', montant: suite.contreProposition ?? offre });
    return { ...etat, negociations: [...etat.negociations.filter((n) => n !== derniere), suite] };
  }

  // Le lundi, la consigne ajoute la semaine à ce qu'il reste à acheter. Une semaine fixée part de rien, et ne laisse rien à la suivante.
  function ajouterLaSemaine(etat: EtatDeLaScierieDuJoueur, contexte: ContexteDePas): EtatDeLaScierieDuJoueur {
    if (jourDeLaSemaine(contexte.jourDeJeu, p) !== 0) return etat;
    const deLaSemaine = (scierie: Scierie) => {
      const { jourDeJeu: jour, lire } = contexte;
      const programme = lire<EtatDesPlans>('plans').achats?.[scierie.rang];
      const fixee = [jour, jour - JOURS_PAR_SEMAINE].some((lundi) => lignesDeLaSemaine(programme, lundi) !== null);
      const reste = fixee ? {} : resteAAcheter(lire, scierie);
      const lignes = lignesDAchat(lire, monde(), scierie, jour, p) ?? [];
      return Object.fromEntries(lignes.map((l) => [cleDuBois(l), (reste[cleDuBois(l)] ?? 0) + l.volumeM3ParSemaine]));
    };
    return { ...etat, resteAAcheterM3: Object.fromEntries(scieriesDuJoueur(contexte.lire, monde()).map((s) => [s.id, deLaSemaine(s)])) };
  }

  // D-0216 P2 : la scierie d'un scénario est au joueur sans qu'il l'ait achetée.
  function recevoirCelleDuScenario(etat: EtatDeLaScierieDuJoueur, jour: number): EtatDeLaScierieDuJoueur {
    const remise = scierieRemiseCeSoir(monde(), jour);
    return remise === null ? etat : { ...etat, possedees: [{ scierie: monde().scieries[remise.rang].id, acheteeLe: jour, prix: 0 }] };
  }

  function executer(etat: EtatDeLaScierieDuJoueur, ordre: Ordre, contexte: ContexteDePas): EtatDeLaScierieDuJoueur {
    if (ordre.type === 'ceder') return { ...etat, possedees: etat.possedees.filter((s) => s.scierie !== ordre.scierie) };
    // Il a remporté une enchère.
    if (ordre.type === 'acheter') return acheter(etat, ordre.achat as Achat, contexte);
    const bois = ordre.bois as Record<string, number>;
    const { id } = monde().scieries[ordre.pour as number];
    const reste = Object.fromEntries(Object.entries(etat.resteAAcheterM3[id] ?? {}).map(([cle, m3]) => [cle, m3 - (bois[cle] ?? 0)]));
    return { ...etat, resteAAcheterM3: { ...etat.resteAAcheterM3, [id]: reste } };
  }

  return {
    nom: MODULE_DE_LA_SCIERIE,
    rythme: 'jour',
    // Avant que les bots décident : les achats de la scierie partent avec les leurs.
    etape: 'bots',
    etatInitial: (): EtatDeLaScierieDuJoueur => ({ possedees: [], negociations: [], resteAAcheterM3: {}, aideAuDepartRecue: false }),
    agir: (etat, contexte) => recevoirCelleDuScenario(ajouterLaSemaine(etat as EtatDeLaScierieDuJoueur, contexte), contexte.jourDeJeu),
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
