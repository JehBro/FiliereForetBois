// Module « emprunts » : les prêts du joueur, leurs échéances, l'impayé et la saisie
// (U-0049, D-0064, D-0246 P8, D-0256, D-0309 P10).
//
// Un prêt porte jusqu'au bout le taux du jour de sa signature ; le taux des nouveaux prêts
// bouge chaque 1er janvier (scenario_taux).

import { depuisEuros, type Centimes } from '../argent/argent';
import { creerFinances, mensualite, relancePossible, reventeDUnCamionGage, saisir, type CategorieSaisissable } from '../economie/dette';
import { venteDeLaForetSaisie } from '../economie/patrimoine';
import { dureeAcceptee, laBanque } from '../economie/preteurs';
import type { CommandeDatee, ContexteDePas, ModuleDuNoyau, Ordre } from '../ordonnanceur/ordonnanceur';
import { lireNombre, type Parametres } from '../parametres';
import { estPremierJourDeLAnnee, estPremierJourDuMois } from '../temps/calendrier';
import type { LireModule } from './commandes-de-foret';
import { creerReglesDuDepot, depotDuLot, depotsDuJoueur, MODULE_DU_DEPOT, parcelleDuDepot } from './depot-du-joueur';
import type { EtatDesStocks } from './stocks-et-transport';
import { versM3 } from '../foret/grandeurs';
import { estSaisie, MODULE_DU_PARC, scieriesDuJoueur } from './exploitants';
import { camionsDuJoueur, MODULE_DE_LA_FLOTTE } from './flotte-du-joueur';
import { creerMateriel, equipesDuJoueur, MODULE_DU_MATERIEL } from './materiel-du-joueur';
import type { Monde } from './monde';
import { creerValeurDesScieries } from './valeur-des-scieries';
import { annoncer, EXTERIEUR, payer, tresorerie, uniformePour } from './ordres';
import { creerPatrimoineDuJoueur, detteTotale } from './patrimoine-du-joueur';
import type { EtatDesForets, PretDemande } from './proprietes';

const MOIS_PAR_AN = 12; // constante : calendrier
// Les forêts ont pour numéro leur rang, à partir de 0 ; les scieries, un nombre négatif.
const numeroDeLaScierie = (rang: number) => -1 - rang;

export type NatureDePret = 'pret' | 'credit_de_tresorerie';

export interface Pret {
  signeLe: number;
  nature: NatureDePret;
  montant: Centimes;
  tauxAnnuel: number;
  dureeAnnees: number;
  mensualite: Centimes;
  // Capital pas encore échu.
  restantDu: Centimes;
  echeancesRestantes: number;
  // Le bien qu'il a payé et qui le garantit (D-0256, D-0333 P1).
  gage?: Gage;
}

export interface Gage {
  bien: 'camion' | 'depot' | 'foret';
  numero: number;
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
  // Intérêts de toutes les échéances appelées depuis le début de la partie.
  interetsDus: Centimes;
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
  const materiel = creerMateriel(p);
  const depots = creerReglesDuDepot(p);
  const delaiDeChoix = lireNombre(p, 'delai_choix_saisie_jours');

  const verser = (contexte: ContexteDePas, montant: Centimes, poste: 'echeance_de_pret' | 'remboursement_de_pret') =>
    payer(contexte, { de: monde().joueur, vers: EXTERIEUR, montant, motif: { poste } });

  function signer(etat: EtatDesEmprunts, { montant, dureeAnnees }: PretDemande, contexte: ContexteDePas, nature: NatureDePret = 'pret', gage?: Gage): EtatDesEmprunts {
    const tauxAnnuel = etat.tauxAnnuel + ecartDeLaBanque;
    const pret: Pret = {
      signeLe: contexte.jourDeJeu, nature, montant, tauxAnnuel, dureeAnnees,
      mensualite: mensualite(montant, tauxAnnuel, dureeAnnees),
      restantDu: montant,
      echeancesRestantes: Math.round(dureeAnnees * MOIS_PAR_AN),
      ...(gage === undefined ? {} : { gage }),
    };
    payer(contexte, { de: EXTERIEUR, vers: monde().joueur, montant, motif: { poste: 'pret_recu' } });
    return { ...etat, prets: [...etat.prets, pret] };
  }

  // Une échéance se paie en entier ou pas du tout ; impayée, elle reste due.
  function appelerLesEcheances(etat: EtatDesEmprunts, contexte: ContexteDePas): EtatDesEmprunts {
    let { impayeCentimes } = etat;
    let manquees = 0;
    const interets = etat.prets.filter((pret) => pret.signeLe !== contexte.jourDeJeu).reduce((s, pret) => s + interetsDuMois(pret), 0);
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
    return { ...etat, prets: solder(prets, contexte), impayeCentimes, saisieLe, interetsDus: etat.interetsDus + interets };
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

  // D-0326 P5, D-0333 P1 : camions, machines et dépôts hors forêt partent le jour même, au prix
  // d'occasion ; un dépôt emporte le bois qu'il contient, compté à la valeur que retient la banque.
  // Rend ce qu'elle en a tiré.
  function saisirLeMateriel(aCouvrir: Centimes, contexte: ContexteDePas): Centimes {
    const { lire, jourDeJeu, ordonner } = contexte;
    const { lots } = lire<EtatDesStocks>('stocks');
    const boisDuDepot = (id: number) => Math.round(lots.reduce((s, l) => (l.proprietaire === monde().joueur && depotDuLot(l) === id ? s + versM3(l.volume) * (l.coutM3 ?? 0) : s), 0) * (1 - decoteSaisie));
    const biens = [
      ...camionsDuJoueur(lire).map((c) => ({ categorie: 'camion' as const, id: c.id, prix: materiel.prixDOccasion(c, jourDeJeu) })),
      ...equipesDuJoueur(lire).map((e) => ({ categorie: 'machines' as const, id: e.id, prix: materiel.prixDesMachines(e, jourDeJeu) })),
      ...depotsDuJoueur(lire).filter((d) => parcelleDuDepot(d) === null).map((d) => ({ categorie: 'depot' as const, id: d.id, prix: d.foncier + depots.reventeDeLEquipement(d, jourDeJeu) + boisDuDepot(d.id) })),
    ];
    const ordre = finances.ordreDeSaisie(biens.map(({ categorie }, id) => ({ id, categorie })));
    let produit = 0;
    const saisis = ordre.map((rang) => biens[rang]).filter(({ prix }) => {
      const manque = produit < aCouvrir;
      if (manque) produit += prix;
      return manque;
    });
    const ids = (categorie: 'camion' | 'machines' | 'depot') => saisis.filter((b) => b.categorie === categorie).map((b) => b.id);
    if (ids('camion').length > 0) ordonner(MODULE_DE_LA_FLOTTE, { type: 'saisir', camions: ids('camion') });
    if (ids('machines').length > 0) ordonner(MODULE_DU_MATERIEL, { type: 'saisir', equipes: ids('machines') });
    if (ids('depot').length > 0) {
      const bois = ids('depot').reduce((s, id) => s + boisDuDepot(id), 0);
      if (bois > 0) payer(contexte, { de: EXTERIEUR, vers: monde().joueur, montant: bois, motif: { poste: 'vente_de_bois_abattu' } });
      ordonner('stocks', { type: 'vider_les_depots', depots: ids('depot'), saisis: true });
      ordonner(MODULE_DU_DEPOT, { type: 'saisir', depots: ids('depot') });
    }
    return produit;
  }

  // La banque compte chaque bien à sa valeur comptable × decote_saisie, et s'arrête dès que
  // l'impayé est couvert. Les forêts choisies par le joueur d'abord, puis camions, machines,
  // dépôts, scieries, et forêts dans l'ordre d'achat (ordre_saisie). Chaque forêt ou scierie saisie part aux enchères (D-0315 P3,
  // D-0316 P2) ; en attendant, ce qu'il couvre n'est pas saisi une seconde fois.
  function saisirDesBiens(etat: EtatDesEmprunts, contexte: ContexteDePas): EtatDesEmprunts {
    const { lire, jourDeJeu } = contexte;
    const forets = lire<EtatDesForets>('forets');
    // Dans l'ordre d'achat, comme les forêts.
    const siennes = scieriesDuJoueur(lire, monde()).map((scierie) => ({ id: numeroDeLaScierie(scierie.rang), scierie, saisie: estSaisie(lire, scierie.id) }));
    const scierieDe = new Map(siennes.map(({ id, scierie }) => [id, scierie]));
    const actif = (id: number) => ({ id, valeurCentimes: scierieDe.has(id) ? scieries.comptable(scierieDe.get(id)!, jourDeJeu, lire) : forets.achetees[id].prix });
    const libres = patrimoine.foretsDuJoueur(forets).filter((rang) => !forets.saisies.includes(rang));
    const choisies = etat.choix.filter((rang) => libres.includes(rang));
    const autres = libres.filter((rang) => !choisies.includes(rang)).map((id) => ({ id, categorie: 'foret' as CategorieSaisissable }));
    const suivantes = finances.ordreDeSaisie([...autres, ...siennes.filter((s) => !s.saisie).map(({ id }) => ({ id, categorie: 'ligne_scierie' as const }))]);
    const dejaSaisis = [...forets.saisies, ...siennes.filter((s) => s.saisie).map((s) => s.id)];
    const { produitCentimes: dejaCouvert } = saisir(dejaSaisis.map(actif), etat.impayeCentimes, decoteSaisie, dejaSaisis);
    const aCouvrir = etat.impayeCentimes - dejaCouvert;
    const surChoix = saisir(choisies.map(actif), aCouvrir, decoteSaisie, choisies);
    const duMateriel = saisirLeMateriel(aCouvrir - surChoix.produitCentimes, contexte);
    const ensuite = saisir(suivantes.map(actif), aCouvrir - surChoix.produitCentimes - duMateriel, decoteSaisie, suivantes);
    const saisis = [...surChoix.saisis, ...ensuite.saisis];
    const unites = saisis.filter((id) => !scierieDe.has(id));
    if (unites.length > 0) contexte.ordonner('forets', { type: 'saisir', unites });
    for (const { id, scierie } of siennes) if (saisis.includes(id)) contexte.ordonner(MODULE_DU_PARC, { type: 'saisir', scierie });
    return encaisserUneSaisie({ ...etat, saisieLe: null, choix: [] }, duMateriel, contexte);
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

  // D-0309 P10 : le prix d'un bien saisi rembourse toute la dette, le retard d'abord ; ce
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

  // D-0331 P8 : la vente d'un bien acheté à crédit rembourse d'abord ses prêts ; le reste reste dû.
  function rembourserLeGage(etat: EtatDesEmprunts, vendu: Gage, prix: Centimes, contexte: ContexteDePas): EtatDesEmprunts {
    let reste = prix;
    const prets = etat.prets.map((garanti): Pret => {
      const { gage, ...pret } = garanti;
      if (gage?.bien !== vendu.bien || gage.numero !== vendu.numero) return garanti;
      const { remboursementDuPret, auVendeur, pretEncoreDu } = reventeDUnCamionGage(reste, pret.restantDu);
      reste = auVendeur;
      if (remboursementDuPret > 0) verser(contexte, remboursementDuPret, 'remboursement_de_pret');
      return { ...pret, restantDu: pretEncoreDu };
    });
    // Le module des forêts ne reçoit pas de nouvelle pendant qu'il signe : il dit lui-même que le prêt est payé.
    return { ...etat, prets: vendu.bien === 'foret' ? prets.filter((x) => x.restantDu > 0) : solder(prets, contexte) };
  }

  // La forêt `avec` a rejoint `unite` (D-0384 P1) : elle garantit toujours le prêt qui l'a payée.
  function suivreLaForet(etat: EtatDesEmprunts, unite: number, avec: number): EtatDesEmprunts {
    const prets = etat.prets.map((pret): Pret => (pret.gage?.bien === 'foret' && pret.gage.numero === avec ? { ...pret, gage: { bien: 'foret', numero: unite } } : pret));
    return { ...etat, prets, choix: [...new Set(etat.choix.map((choisie) => (choisie === avec ? unite : choisie)))] };
  }

  return {
    nom: 'emprunts',
    rythme: 'jour',
    // Après le module « economie » : les impôts du mois passent avant les échéances.
    etape: 'economie',
    etatInitial: (): EtatDesEmprunts => ({ tauxAnnuel: lireNombre(p, 'taux_interet_depart'), prets: [], impayeCentimes: 0, saisieLe: null, choix: [], relances: 0, interetsDus: 0 }),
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
    // Reçus du marché des forêts et des scieries, qui racontent eux-mêmes au joueur ce qui s'est passé.
    executerOrdre(etat, ordre: Ordre, contexte) {
      if (ordre.type === 'signer') return signer(etat as EtatDesEmprunts, ordre.pret as PretDemande, contexte, ordre.nature as NatureDePret | undefined, ordre.gage as Gage | undefined);
      if (ordre.type === 'bien_vendu') return rembourserLeGage(etat as EtatDesEmprunts, ordre.gage as Gage, ordre.prix as Centimes, contexte);
      if (ordre.type === 'foret_reunie') return suivreLaForet(etat as EtatDesEmprunts, ordre.unite as number, ordre.avec as number);
      return encaisserUneSaisie(etat as EtatDesEmprunts, ordre.montant as Centimes, contexte);
    },
  };
}
