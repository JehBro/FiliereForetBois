// Module « emprunts » : les prêts du joueur, leurs échéances, l'impayé et la saisie
// (U-0049, D-0064, D-0246 P8, D-0256, D-0309 P10).
//
// Un prêt porte jusqu'au bout le taux du jour de sa signature ; le taux des nouveaux prêts
// bouge chaque 1er janvier (scenario_taux).

import { depuisEuros, type Centimes } from '../argent/argent';
import { creerFinances, mensualite, relancePossible, saisir, type CategorieSaisissable } from '../economie/dette';
import { venteDeLaForetSaisie } from '../economie/patrimoine';
import { dureeAcceptee, laBanque } from '../economie/preteurs';
import type { CommandeDatee, ContexteDePas, ModuleDuNoyau, Ordre } from '../ordonnanceur/ordonnanceur';
import { lireNombre, type Parametres } from '../parametres';
import { estPremierJourDeLAnnee, estPremierJourDuMois } from '../temps/calendrier';
import type { LireModule } from './commandes-de-foret';
import { MODULE_DE_LA_SCIERIE, scierieDuJoueur } from './exploitants';
import type { Monde, Scierie } from './monde';
import { creerValeurDesScieries } from './valeur-des-scieries';
import { annoncer, EXTERIEUR, payer, tresorerie, uniformePour } from './ordres';
import { creerPatrimoineDuJoueur, detteTotale } from './patrimoine-du-joueur';
import type { EtatDesForets, PretDemande } from './proprietes';

const MOIS_PAR_AN = 12; // constante : calendrier
const LA_SCIERIE = -1; // les forêts ont pour numéro leur rang, à partir de 0

export interface Pret {
  signeLe: number;
  montant: Centimes;
  tauxAnnuel: number;
  dureeAnnees: number;
  mensualite: Centimes;
  // Capital pas encore échu.
  restantDu: Centimes;
  echeancesRestantes: number;
}

export interface EtatDesEmprunts {
  // Celui du moment ; un prêteur y ajoute son écart.
  tauxAnnuel: number;
  prets: Pret[];
  // Échéances que la trésorerie n'a pas pu payer.
  impayeCentimes: Centimes;
  // Jour où la banque saisit, tant que le joueur peut encore choisir ou payer.
  saisieLe: number | null;
  // Forêts que le joueur cède en premier.
  choix: number[];
  // Relances déjà reçues (U-0041).
  relances: number;
}

export type CommandeDePret = ({ type: 'signer_un_pret' } & PretDemande) | { type: 'choisir_la_saisie'; unite: number };
export type RefusDePret = 'pret_hors_bornes' | 'plafond_emprunt_depasse' | 'echeance_impayee' | 'pas_de_saisie' | 'pas_a_vous' | 'foret_saisie';

// Réduit la demande reçue à ce qui est attendu ; null si elle est illisible.
export function lirePretDemande(recu: unknown): PretDemande | null {
  const { montant, dureeAnnees } = (recu ?? {}) as Record<string, unknown>;
  const lisible = Number.isSafeInteger(montant) && (montant as number) > 0 && Number.isSafeInteger(dureeAnnees);
  return lisible ? { montant: montant as number, dureeAnnees: dureeAnnees as number } : null;
}

export function lireCommandeDePret(recu: unknown): CommandeDePret | null {
  const { type, unite } = (recu ?? {}) as Record<string, unknown>;
  if (type === 'choisir_la_saisie' && Number.isSafeInteger(unite) && (unite as number) >= 0) return { type, unite: unite as number };
  const pret = lirePretDemande(recu);
  return type === 'signer_un_pret' && pret !== null ? { type, ...pret } : null;
}

export const interetsDuMois = ({ restantDu, tauxAnnuel }: Pret): Centimes => Math.round((restantDu * tauxAnnuel) / MOIS_PAR_AN);

// La dernière échéance solde le prêt, au centime près.
export function prochaineEcheance(pret: Pret): Centimes {
  const solde = pret.restantDu + interetsDuMois(pret);
  return pret.echeancesRestantes <= 1 ? solde : Math.min(pret.mensualite, solde);
}

export function creerVerificationDesPrets(monde: () => Monde, p: Parametres) {
  const patrimoine = creerPatrimoineDuJoueur(monde, p);
  const banque = laBanque(p);
  const dureePermise = (annees: number) => dureeAcceptee(banque, annees);

  // `prixDeLAchat` : la forêt que ce prêt sert à payer.
  function refusDuPret({ montant, dureeAnnees }: PretDemande, prixDeLAchat: Centimes, jour: number, lire: LireModule): RefusDePret | null {
    if (!dureePermise(dureeAnnees)) return 'pret_hors_bornes';
    if (lire<EtatDesEmprunts>('emprunts').impayeCentimes > 0) return 'echeance_impayee';
    return montant > patrimoine.capaciteDEmprunt(lire, jour, prixDeLAchat) ? 'plafond_emprunt_depasse' : null;
  }

  function refus(commande: CommandeDePret, jour: number, lire: LireModule): RefusDePret | null {
    if (commande.type === 'signer_un_pret') return refusDuPret(commande, 0, jour, lire);
    const forets = lire<EtatDesForets>('forets');
    if (lire<EtatDesEmprunts>('emprunts').saisieLe === null) return 'pas_de_saisie';
    if (!patrimoine.foretsDuJoueur(forets).includes(commande.unite)) return 'pas_a_vous';
    return forets.saisies.includes(commande.unite) ? 'foret_saisie' : null;
  }

  return { refusDuPret, refus, dureePermise };
}

export function creerEmprunts(monde: () => Monde, p: Parametres): ModuleDuNoyau {
  const finances = creerFinances(p);
  const patrimoine = creerPatrimoineDuJoueur(monde, p);
  const verification = creerVerificationDesPrets(monde, p);
  const { ecart_taux: ecartDeLaBanque } = laBanque(p);
  // D-0313 P5 : le bien saisi compte pour son prix d'achat × decote_saisie.
  const decoteSaisie = 1 - lireNombre(p, 'decote_saisie');
  const relance = finances.parametresDeRelance(depuisEuros(lireNombre(p, 'credit_initial')));
  const scieries = creerValeurDesScieries(p);
  const delaiDeChoix = lireNombre(p, 'delai_choix_saisie_jours');

  const verser = (contexte: ContexteDePas, montant: Centimes, poste: 'echeance_de_pret' | 'remboursement_de_pret') =>
    payer(contexte, { de: monde().joueur, vers: EXTERIEUR, montant, motif: { poste } });

  function signer(etat: EtatDesEmprunts, { montant, dureeAnnees }: PretDemande, contexte: ContexteDePas): EtatDesEmprunts {
    const tauxAnnuel = etat.tauxAnnuel + ecartDeLaBanque;
    const pret: Pret = {
      signeLe: contexte.jourDeJeu, montant, tauxAnnuel, dureeAnnees,
      mensualite: mensualite(montant, tauxAnnuel, dureeAnnees),
      restantDu: montant,
      echeancesRestantes: dureeAnnees * MOIS_PAR_AN,
    };
    payer(contexte, { de: EXTERIEUR, vers: monde().joueur, montant, motif: { poste: 'pret_recu' } });
    return { ...etat, prets: [...etat.prets, pret] };
  }

  // Une échéance se paie en entier ou pas du tout ; impayée, elle reste due.
  function appelerLesEcheances(etat: EtatDesEmprunts, contexte: ContexteDePas): EtatDesEmprunts {
    let { impayeCentimes } = etat;
    let manquees = 0;
    const prets = etat.prets.map((pret): Pret => {
      if (pret.signeLe === contexte.jourDeJeu) return pret;
      const montant = prochaineEcheance(pret);
      if (tresorerie(contexte, monde(), monde().joueur) >= montant) verser(contexte, montant, 'echeance_de_pret');
      else manquees += montant;
      return { ...pret, restantDu: pret.restantDu + interetsDuMois(pret) - montant, echeancesRestantes: pret.echeancesRestantes - 1 };
    });
    if (manquees > 0) annoncer(contexte, { unite: null, nom: 'echeance_impayee', montant: manquees });
    impayeCentimes += manquees;
    const saisieLe = manquees > 0 && etat.saisieLe === null ? contexte.jourDeJeu + delaiDeChoix : etat.saisieLe;
    return { ...etat, prets: solder(prets, contexte), impayeCentimes, saisieLe };
  }

  function solder(prets: Pret[], contexte: ContexteDePas): Pret[] {
    for (const pret of prets.filter((x) => x.restantDu === 0)) annoncer(contexte, { unite: null, nom: 'pret_rembourse', montant: pret.montant });
    return prets.filter((x) => x.restantDu > 0);
  }

  // Dès que l'argent rentre, il paie d'abord le retard.
  function rattraperLeRetard(etat: EtatDesEmprunts, contexte: ContexteDePas): EtatDesEmprunts {
    const montant = Math.min(etat.impayeCentimes, Math.max(0, tresorerie(contexte, monde(), monde().joueur)));
    if (montant === 0) return etat;
    verser(contexte, montant, 'echeance_de_pret');
    const impayeCentimes = etat.impayeCentimes - montant;
    return impayeCentimes === 0 ? { ...etat, impayeCentimes, saisieLe: null, choix: [] } : { ...etat, impayeCentimes };
  }

  // La banque compte chaque bien à sa valeur comptable × decote_saisie, et s'arrête dès que
  // l'impayé est couvert. Les forêts choisies par le joueur d'abord, puis la scierie, puis les
  // forêts dans l'ordre d'achat (ordre_saisie).
  function saisirDesBiens(etat: EtatDesEmprunts, contexte: ContexteDePas): EtatDesEmprunts {
    const { lire, jourDeJeu } = contexte;
    const forets = lire<EtatDesForets>('forets');
    const actif = (id: number) => ({ id, valeurCentimes: id === LA_SCIERIE ? patrimoine.valeurDeLaScierie(lire, jourDeJeu) : forets.achetees[id].prix });
    const libres = patrimoine.foretsDuJoueur(forets).filter((rang) => !forets.saisies.includes(rang));
    const choisies = etat.choix.filter((rang) => libres.includes(rang));
    const scierie = scierieDuJoueur(lire, monde());
    const autres = libres.filter((rang) => !choisies.includes(rang)).map((id) => ({ id, categorie: 'foret' as CategorieSaisissable }));
    const suivantes = finances.ordreDeSaisie([...autres, ...(scierie === null ? [] : [{ id: LA_SCIERIE, categorie: 'ligne_scierie' as const }])]);
    const { produitCentimes: dejaCouvert } = saisir(forets.saisies.map(actif), etat.impayeCentimes, decoteSaisie, forets.saisies);
    const { saisis } = saisir([...choisies, ...suivantes].map(actif), etat.impayeCentimes - dejaCouvert, decoteSaisie, [...choisies, ...suivantes]);
    const unites = saisis.filter((id) => id !== LA_SCIERIE);
    if (unites.length > 0) contexte.ordonner('forets', { type: 'saisir', unites });
    const suivant = { ...etat, saisieLe: null, choix: [] };
    return scierie !== null && saisis.includes(LA_SCIERIE) ? vendreLaScierie(suivant, scierie, contexte) : suivant;
  }

  // Aucun bot n'achète de scierie : l'acheteur d'occasion la prend aussitôt (D-0234 A3).
  function vendreLaScierie(etat: EtatDesEmprunts, scierie: Scierie, contexte: ContexteDePas): EtatDesEmprunts {
    const montant = scieries.rachatImmediat(scierie, contexte.jourDeJeu);
    contexte.ordonner(MODULE_DE_LA_SCIERIE, { type: 'ceder', montant });
    payer(contexte, { de: EXTERIEUR, vers: monde().joueur, montant, motif: { poste: 'vente_de_scierie' } });
    return encaisserUneSaisie(etat, montant, contexte);
  }

  // U-0041, D-0246 P8, D-0290 P7 : sans dette et presque sans rien, le joueur reçoit de quoi
  // repartir, un nombre limité de fois. Il ne lui reste alors rien à vendre qui le sauverait.
  function relancer(etat: EtatDesEmprunts, contexte: ContexteDePas): EtatDesEmprunts {
    const valeurNette = patrimoine.valeurNette(contexte.lire, contexte.jourDeJeu);
    const situation = { tresorerieCentimes: valeurNette, detteCentimes: detteTotale(etat), actifsVendables: 0, relancesDejaRecues: etat.relances };
    if (!relancePossible(situation, relance)) return etat;
    payer(contexte, { de: EXTERIEUR, vers: monde().joueur, montant: relance.montantCentimes, motif: { poste: 'relance' } });
    annoncer(contexte, { unite: null, nom: 'relance_recue', montant: relance.montantCentimes });
    return { ...etat, relances: etat.relances + 1 };
  }

  // D-0309 P10 : le prix d'une forêt saisie rembourse toute la dette, le retard d'abord ; ce
  // qui dépasse reste au joueur, déjà payé par l'acheteur.
  function encaisserUneSaisie(etat: EtatDesEmprunts, montant: Centimes, contexte: ContexteDePas): EtatDesEmprunts {
    let aRembourser = detteTotale(etat) - venteDeLaForetSaisie(montant, detteTotale(etat)).resteDu;
    if (aRembourser === 0) return etat;
    verser(contexte, aRembourser, 'remboursement_de_pret');
    const impayeCentimes = Math.max(0, etat.impayeCentimes - aRembourser);
    aRembourser -= etat.impayeCentimes - impayeCentimes;
    const prets = etat.prets.map((pret) => {
      const part = Math.min(pret.restantDu, aRembourser);
      aRembourser -= part;
      return { ...pret, restantDu: pret.restantDu - part };
    });
    const saisieLe = impayeCentimes > 0 ? contexte.jourDeJeu + delaiDeChoix : null;
    return { ...etat, impayeCentimes, saisieLe, prets: prets.filter((x) => x.restantDu > 0) };
  }

  return {
    nom: 'emprunts',
    rythme: 'jour',
    // Après le module « economie » : les impôts du mois passent avant les échéances.
    etape: 'economie',
    etatInitial: (): EtatDesEmprunts => ({ tauxAnnuel: lireNombre(p, 'taux_interet_depart'), prets: [], impayeCentimes: 0, saisieLe: null, choix: [], relances: 0 }),
    agir(etat, contexte) {
      const { jourDeJeu } = contexte;
      let suivant = etat as EtatDesEmprunts;
      if (estPremierJourDeLAnnee(jourDeJeu)) suivant = { ...suivant, tauxAnnuel: finances.tauxDeLAnneeSuivante(suivant.tauxAnnuel, uniformePour(contexte, 'taux_interet')) };
      suivant = rattraperLeRetard(suivant, contexte);
      if (estPremierJourDuMois(jourDeJeu)) suivant = relancer(appelerLesEcheances(suivant, contexte), contexte);
      return suivant.saisieLe !== null && jourDeJeu >= suivant.saisieLe ? saisirDesBiens(suivant, contexte) : suivant;
    },
    // Le contenu a été lu à la réception (lireCommandeDePret).
    appliquerCommande(recu, commande: CommandeDatee, contexte) {
      const etat = recu as EtatDesEmprunts;
      const demande = commande as unknown as CommandeDePret;
      if (verification.refus(demande, contexte.jourDeJeu, contexte.lire) !== null) {
        annoncer(contexte, { unite: demande.type === 'choisir_la_saisie' ? demande.unite : null, nom: 'commande_sans_effet' });
        return etat;
      }
      if (demande.type === 'choisir_la_saisie') return { ...etat, choix: [...etat.choix.filter((u) => u !== demande.unite), demande.unite] };
      annoncer(contexte, { unite: null, nom: 'pret_signe', montant: demande.montant });
      return signer(etat, demande, contexte);
    },
    // Reçus du marché des forêts, qui raconte lui-même au joueur ce qui s'est passé.
    executerOrdre(etat, ordre: Ordre, contexte) {
      if (ordre.type === 'signer') return signer(etat as EtatDesEmprunts, ordre.pret as PretDemande, contexte);
      return encaisserUneSaisie(etat as EtatDesEmprunts, ordre.montant as Centimes, contexte);
    },
  };
}
