/**
 * Données et modules de test, partagés par les fichiers de test du socle.
 *
 * Les valeurs ci-dessous sont des VALEURS DE TEST, pas des valeurs du jeu.
 * Celles qui viennent d'une décision le disent ; les autres sont choisies
 * seulement pour rendre les tests lisibles.
 */
import type {
  CommandeDatee,
  FichierParametres,
  ModuleDuNoyau,
  Parametres,
} from './contrat';

export const MINUTE_MS = 60 * 1000;
export const HEURE_MS = 60 * MINUTE_MS;
export const JOUR_REEL_MS = 24 * HEURE_MS;

/** Fichier de paramètres de test, au format de D-0139 (nom, valeur, unité, source, version). */
export const FICHIER_DE_TEST: FichierParametres = {
  version: 'test-1',
  entrees: [
    // D-0112 : 1 an de jeu par jour réel (vitesse par défaut).
    { nom: 'annees_de_jeu_par_jour_reel', valeur: 1, unite: 'an de jeu / jour réel', source: 'sans source', decision: 'D-0112', version: 'test-1' },
    // D-0125 + D-0131. La valeur 2 h est DÉDUITE du calage « nuit = décembre à février »
    // sur des tranches 0-6 h / 6-12 h / 12-18 h / 18-24 h : PARAMÈTRE non tranché.
    { nom: 'heure_paris_debut_annee', valeur: 2, unite: 'heure (UTC+1)', source: 'provisoire', decision: 'D-0125', version: 'test-1' },
    // D-0131 : l'heure d'été n'est pas suivie.
    { nom: 'suivre_heure_ete', valeur: false, unite: 'booléen', source: 'sans source', decision: 'D-0131', version: 'test-1' },
    // D-0183 : paramètres de scénario. 3 (= jeudi) est une valeur de test.
    { nom: 'jour_semaine_depart', valeur: 3, unite: 'jour (0 = lundi)', source: 'provisoire', decision: 'D-0183', portee: 'scenario', version: 'test-1' },
    { nom: 'annee_affichee_depart', valeur: 1, unite: 'année', source: 'sans source', decision: 'D-0183', portee: 'scenario', version: 'test-1' },
    // D-0149 : la pause est permise, donc la borne basse est 0.
    { nom: 'vitesse_min_absence', valeur: 0, unite: 'an de jeu / jour réel', source: 'sans source', decision: 'D-0149', version: 'test-1' },
    // D-0148 et D-0149 : borne basse de la vitesse d'absence (0 = pause permise).
    // Valeur de test : vitesse_max sera calée par mesure (U-0125, point ouvert O6).
    { nom: 'vitesse_max', valeur: 10, unite: 'an de jeu / jour réel', source: 'provisoire', portee: 'global', version: 'test-1' },
    // Valeur de test : delai_absence reste à fixer (point ouvert O5).
    { nom: 'delai_absence', valeur: 30, unite: 'minute réelle', source: 'provisoire', version: 'test-1' },
    // Valeur de test : intervalle_photo est un paramètre de construction (D-0138).
    { nom: 'intervalle_photo', valeur: 30, unite: 'jour de jeu', source: 'provisoire', version: 'test-1' },
  ],
};

export function parametresDeTest(): Parametres {
  const valeurs: Record<string, unknown> = {};
  for (const entree of FICHIER_DE_TEST.entrees) {
    valeurs[entree.nom] = entree.valeur;
  }
  return { version: FICHIER_DE_TEST.version, valeurs };
}

/**
 * Instant réel (UTC) où commence une année de jeu dans le calendrier commun,
 * avec heure_paris_debut_annee = 2 h en UTC+1 fixe, soit 1 h UTC.
 * Le 15 janvier 2027 est choisi au hasard ; seule l'heure compte.
 */
export const DEBUT_D_ANNEE_COMMUNE_UTC_MS = Date.UTC(2027, 0, 15, 1, 0, 0);

// ---------------------------------------------------------------------------
// Modules témoins : ils ne simulent rien de la filière. Ils laissent une trace
// de chaque passage et consomment de l'aléa, pour vérifier l'ordonnanceur.
// ---------------------------------------------------------------------------

interface EtatTemoin {
  passages: number;
  sommeDesTirages: number;
}

function temoin(nom: string, rythme: 'annee' | 'mois' | 'jour'): ModuleDuNoyau {
  return {
    nom,
    rythme,
    etatInitial: (): EtatTemoin => ({ passages: 0, sommeDesTirages: 0 }),
    agir(etatDuModule, contexte) {
      const etat = etatDuModule as EtatTemoin;
      const tirage = contexte.tirerEntier(0, 999);
      contexte.emettre({ type: 'passage', module: nom, rythme });
      return { passages: etat.passages + 1, sommeDesTirages: etat.sommeDesTirages + tirage };
    },
  };
}

interface EtatCuve {
  niveau: number;
}

/** Témoin qui reçoit des commandes : il se remplit chaque jour, une commande le vide. */
function cuve(): ModuleDuNoyau {
  return {
    nom: 'cuve',
    rythme: 'jour',
    etatInitial: (): EtatCuve => ({ niveau: 0 }),
    agir(etatDuModule, contexte) {
      const etat = etatDuModule as EtatCuve;
      return { niveau: etat.niveau + contexte.tirerEntier(0, 10) };
    },
    appliquerCommande(_etatDuModule, commande, contexte) {
      contexte.emettre({ type: 'commande_appliquee', commande: commande.id });
      return { niveau: 0 };
    },
  };
}

/** Témoin qui fait une « estimation » liée à un objet, le 1er de chaque mois. */
function estimateur(): ModuleDuNoyau {
  return {
    nom: 'estimateur',
    rythme: 'mois',
    etatInitial: () => ({}),
    agir(etatDuModule, contexte) {
      const valeur = contexte.tirerEntierPourObjet('parcelle-7', 0, 1_000_000);
      contexte.emettre({ type: 'estimation', objet: 'parcelle-7', valeur });
      return etatDuModule;
    },
  };
}

/** Témoin qui ne fait que consommer le flux séquentiel, pour le perturber. */
function gourmand(): ModuleDuNoyau {
  return {
    nom: 'gourmand',
    rythme: 'jour',
    etatInitial: () => ({}),
    agir(etatDuModule, contexte) {
      for (let i = 0; i < 5; i++) contexte.tirerEntier(0, 9);
      return etatDuModule;
    },
  };
}

export function modulesAvecEstimateur(avecGourmand: boolean): ModuleDuNoyau[] {
  return avecGourmand ? [gourmand(), estimateur()] : [estimateur()];
}

export const VERSION_REGLES_DE_TEST = 'regles-test-1';

export function modulesTemoins(): ModuleDuNoyau[] {
  return [temoin('temoin_annuel', 'annee'), temoin('temoin_mensuel', 'mois'), temoin('temoin_journalier', 'jour'), cuve()];
}

export function commandeVider(id: number, jourDeJeu: number): CommandeDatee {
  return { id, jourDeJeu, type: 'vider', module: 'cuve' };
}

export const GRAINE_DE_TEST = 20261218;

/**
 * Vérifie qu'un appel est refusé PAR LE CODE DU JEU. Un module pas encore
 * construit lève aussi une erreur : elle ne compte pas comme un refus, sinon
 * le test serait vert avant que le code existe.
 */
export function verifierRefus(appel: () => unknown): void {
  let erreur: unknown = null;
  try {
    appel();
  } catch (e) {
    erreur = e;
  }
  if (erreur === null) throw new Error('aucun refus : l\'appel a été accepté');
  if (erreur instanceof Error && /pas encore construit/.test(erreur.message)) throw erreur;
}
