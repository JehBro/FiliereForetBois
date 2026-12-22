/**
 * Données de test du serveur et des comptes. Les durées sont des VALEURS DE TEST : `duree_validite_lien`,
 * `duree_session`, `limite_liens_par_heure` et `delai_effacement` sont des PARAMÈTRES sans valeur décidée.
 */
import type { Commande, Noyau, ParametresComptes, Partie as PartieDeJeu } from './contrat';

export const MINUTE = 60_000;
export const HEURE = 60 * MINUTE;
export const JOUR = 24 * HEURE;
export const T0 = 1_800_000_000_000; // un instant réel quelconque

export const PARAMETRES: ParametresComptes = {
  dureeValiditeLienMs: 15 * MINUTE,
  dureeSessionMs: 30 * JOUR,
  limiteLiensParHeure: 3,
  delaiEffacementMs: 30 * JOUR,
  versionConditions: 'v1',
};

/** Vérifie un refus sans le confondre avec un module pas encore construit. */
export function verifierRefus(appel: () => unknown): void {
  let erreur: unknown = null;
  try {
    appel();
  } catch (e) {
    erreur = e;
  }
  if (erreur === null) throw new Error("aucun refus : l'appel a été accepté");
  if (erreur instanceof Error && /pas encore construit/.test(erreur.message)) throw erreur;
}

// ---------------------------------------------------------------- un faux noyau, minuscule

/** Monde de test : un compteur que les commandes font bouger, et une vérité que nul ne doit voir. */
export interface MondeDeTest {
  jour: number;
  compteur: number;
  /** Comme la vérité d'une estimation (M1) : présente dans l'état, absente de toute vue. */
  verite: string;
  appliquees: number[];
}

export interface VueDeTest {
  jour: number;
  compteur: number;
}

export const VERITE = 'VERITE-CACHEE-7319';

/** Faux noyau : chaque jour ajoute le jour au compteur, chaque commande y ajoute son contenu. Il compte ses appels. */
export function fauxNoyau(): Noyau<MondeDeTest, VueDeTest> & { appels: number } {
  const noyau = {
    appels: 0,
    avancerUnJour(etat: MondeDeTest, jour: number, commandes: Commande[]): MondeDeTest {
      noyau.appels++;
      const ajout = commandes.reduce((s, c) => s + (c.contenu as number), 0);
      return {
        ...etat,
        jour,
        compteur: (etat.compteur * 31 + jour + ajout) % 1_000_003,
        appliquees: [...etat.appliquees, ...commandes.map((c) => c.id)],
      };
    },
    vue: (_acteur: string, etat: MondeDeTest): VueDeTest => ({ jour: etat.jour, compteur: etat.compteur }),
    empreinte: (etat: MondeDeTest) => JSON.stringify(etat),
  };
  return noyau;
}

export function nouvellePartie(essai = false): PartieDeJeu<MondeDeTest> {
  const depart: MondeDeTest = { jour: 0, compteur: 1, verite: VERITE, appliquees: [] };
  return { etat: depart, jourCalcule: 0, journal: [], photos: [{ jour: 0, etat: depart }], essai };
}

export const commande = (id: number, jour: number, contenu = 1000): Commande => ({ id, acteur: 'joueur-1', jour, contenu });
