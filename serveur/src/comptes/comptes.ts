// Comptes des joueurs : e-mail et pseudonyme, connexion par lien, sessions.
//
// D-0058 : un compte par adresse e-mail, la partie rattachée au compte.
// D-0062 : pas de mot de passe ; un lien de connexion à usage unique, valable duree_validite_lien.
// D-0074 : on ne collecte que l'adresse et le pseudonyme ; export et suppression en libre-service.
// U-0002 : adresse et pseudonyme uniques ; le premier lien vaut confirmation de l'adresse.
// U-0006 : la session dure duree_session ; la réponse est la même que l'adresse existe ou non.
// U-0008 : déconnexion d'un appareil, ou de tous.
// U-0014 : après suppression, l'e-mail est effacé après delai_effacement et le
// pseudonyme devient « ancien joueur » dans l'historique partagé.
//
// Les jetons ne sont jamais stockés en clair : seule leur empreinte l'est.

import type { Coffre } from '../coffre';
import type { Outils } from '../outils';

export type Role = 'joueur' | 'administrateur';

export interface Compte {
  id: string;
  // null une fois effacée, après la suppression du compte.
  email: string | null;
  pseudonyme: string;
  role: Role;
  adresseConfirmee: boolean;
  creeLeMs: number;
  supprimeLeMs?: number;
}

export interface ParametresComptes {
  dureeValiditeLienMs: number;
  dureeSessionMs: number;
  delaiEffacementMs: number;
}

// Ce que le Worker doit envoyer par e-mail, s'il y a lieu.
export interface CourrielAEnvoyer {
  a: string;
  type: 'activation' | 'connexion';
  jeton: string;
}

interface LienStocke {
  compte: string;
  expireLeMs: number;
}

interface SessionStockee {
  compte: string;
  expireLeMs: number;
}

const NOM_D_UN_COMPTE_SUPPRIME = 'ancien joueur';

export const CODES_D_ERREUR = ['adresse_invalide', 'pseudonyme_invalide', 'pseudonyme_pris', 'confirmation_manquante', 'compte_inconnu'] as const;
export type CodeDErreur = (typeof CODES_D_ERREUR)[number];

// Le message est le code : il traverse ainsi l'appel entre Worker et Durable Object.
export class ErreurDeCompte extends Error {
  constructor(readonly code: CodeDErreur) {
    super(code);
  }
}

export function creerServiceDeComptes(coffre: Coffre, outils: Outils, parametres: ParametresComptes) {
  async function nouveauLien(compte: string, type: CourrielAEnvoyer['type'], a: string): Promise<CourrielAEnvoyer> {
    const jeton = outils.jetonAleatoire();
    const lien: LienStocke = { compte, expireLeMs: outils.maintenantMs() + parametres.dureeValiditeLienMs };
    await coffre.put(`lien:${await outils.empreinte(jeton)}`, lien);
    return { a, type, jeton };
  }

  async function deconnecterPartout(compte: string): Promise<void> {
    for (const empreinteSession of (await coffre.get<string[]>(`sessions:${compte}`)) ?? []) {
      await coffre.delete(`session:${empreinteSession}`);
    }
    await coffre.delete(`sessions:${compte}`);
  }

  async function compteActif(id: string): Promise<Compte | undefined> {
    const compte = await coffre.get<Compte>(`compte:${id}`);
    return compte === undefined || compte.supprimeLeMs !== undefined ? undefined : compte;
  }

  return {
    // Si l'adresse a déjà un compte, on envoie un lien de connexion à la place :
    // la réponse ne révèle pas qu'un compte existe (U-0006).
    async creerCompte(emailSaisi: string, pseudonymeSaisi: string): Promise<CourrielAEnvoyer> {
      const email = normaliserEmail(emailSaisi);
      const pseudonyme = pseudonymeSaisi.trim();
      if (pseudonyme === '' || pseudonyme.toLowerCase() === NOM_D_UN_COMPTE_SUPPRIME) {
        throw new ErreurDeCompte('pseudonyme_invalide');
      }
      const existant = await coffre.get<string>(`email:${email}`);
      if (existant !== undefined) return nouveauLien(existant, 'connexion', email);
      // Pseudonyme unique sans tenir compte des majuscules : « Chene » et « chene » se confondraient à l'écran.
      if ((await coffre.get<string>(`pseudo:${pseudonyme.toLowerCase()}`)) !== undefined) {
        throw new ErreurDeCompte('pseudonyme_pris');
      }
      const compte: Compte = {
        id: outils.jetonAleatoire(),
        email,
        pseudonyme,
        role: 'joueur',
        adresseConfirmee: false,
        creeLeMs: outils.maintenantMs(),
      };
      await coffre.put(`compte:${compte.id}`, compte);
      await coffre.put(`email:${email}`, compte.id);
      await coffre.put(`pseudo:${pseudonyme.toLowerCase()}`, compte.id);
      return nouveauLien(compte.id, 'activation', email);
    },

    // Rend un courriel à envoyer seulement si l'adresse a un compte ; le Worker
    // répond la même chose dans les deux cas (U-0006).
    async demanderConnexion(emailSaisi: string): Promise<CourrielAEnvoyer | null> {
      const email = normaliserEmail(emailSaisi);
      const id = await coffre.get<string>(`email:${email}`);
      if (id === undefined || (await compteActif(id)) === undefined) return null;
      return nouveauLien(id, 'connexion', email);
    },

    // Usage unique : le lien est effacé dès qu'il sert, même s'il a expiré.
    async utiliserLien(jeton: string): Promise<{ jetonDeSession: string; compte: Compte } | null> {
      const cle = `lien:${await outils.empreinte(jeton)}`;
      const lien = await coffre.get<LienStocke>(cle);
      if (lien === undefined) return null;
      await coffre.delete(cle);
      if (outils.maintenantMs() > lien.expireLeMs) return null;
      const compte = await compteActif(lien.compte);
      if (compte === undefined) return null;
      const confirme: Compte = { ...compte, adresseConfirmee: true };
      await coffre.put(`compte:${compte.id}`, confirme);
      const jetonDeSession = outils.jetonAleatoire();
      const empreinteSession = await outils.empreinte(jetonDeSession);
      const session: SessionStockee = { compte: compte.id, expireLeMs: outils.maintenantMs() + parametres.dureeSessionMs };
      await coffre.put(`session:${empreinteSession}`, session);
      const sessions = (await coffre.get<string[]>(`sessions:${compte.id}`)) ?? [];
      await coffre.put(`sessions:${compte.id}`, [...sessions, empreinteSession]);
      return { jetonDeSession, compte: confirme };
    },

    async compteDeLaSession(jetonDeSession: string): Promise<Compte | null> {
      const session = await coffre.get<SessionStockee>(`session:${await outils.empreinte(jetonDeSession)}`);
      if (session === undefined || outils.maintenantMs() > session.expireLeMs) return null;
      return (await compteActif(session.compte)) ?? null;
    },

    async deconnecter(jetonDeSession: string): Promise<void> {
      await coffre.delete(`session:${await outils.empreinte(jetonDeSession)}`);
    },

    deconnecterPartout,

    // U-0013 : la partie et le journal s'ajoutent à l'export côté partie.
    async exporter(id: string): Promise<{ email: string | null; pseudonyme: string; creeLeMs: number }> {
      const compte = await compteActif(id);
      if (compte === undefined) throw new ErreurDeCompte('compte_inconnu');
      return { email: compte.email, pseudonyme: compte.pseudonyme, creeLeMs: compte.creeLeMs };
    },

    // L'adresse est libérée tout de suite (elle peut servir à un nouveau compte),
    // mais n'est effacée du compte supprimé qu'après delai_effacement.
    async supprimerCompte(id: string, confirmation: boolean): Promise<void> {
      if (!confirmation) throw new ErreurDeCompte('confirmation_manquante');
      const compte = await compteActif(id);
      if (compte === undefined) throw new ErreurDeCompte('compte_inconnu');
      await deconnecterPartout(id);
      if (compte.email !== null) await coffre.delete(`email:${compte.email}`);
      await coffre.delete(`pseudo:${compte.pseudonyme.toLowerCase()}`);
      await coffre.put(`compte:${id}`, { ...compte, supprimeLeMs: outils.maintenantMs() });
      const aEffacer = (await coffre.get<string[]>('comptes_a_effacer')) ?? [];
      await coffre.put('comptes_a_effacer', [...aEffacer, id]);
    },

    // À appeler régulièrement : efface l'adresse des comptes supprimés depuis delai_effacement.
    async effacerLesAdressesEchues(): Promise<number> {
      const aEffacer = (await coffre.get<string[]>('comptes_a_effacer')) ?? [];
      const restants: string[] = [];
      let effaces = 0;
      for (const id of aEffacer) {
        const compte = await coffre.get<Compte>(`compte:${id}`);
        if (compte === undefined || compte.supprimeLeMs === undefined) continue;
        if (outils.maintenantMs() - compte.supprimeLeMs < parametres.delaiEffacementMs) {
          restants.push(id);
          continue;
        }
        await coffre.put(`compte:${id}`, { ...compte, email: null });
        effaces += 1;
      }
      await coffre.put('comptes_a_effacer', restants);
      return effaces;
    },

    // Nom affiché dans l'historique partagé (marché, contrats).
    async nomAffiche(id: string): Promise<string> {
      const compte = await coffre.get<Compte>(`compte:${id}`);
      if (compte === undefined || compte.supprimeLeMs !== undefined) return NOM_D_UN_COMPTE_SUPPRIME;
      return compte.pseudonyme;
    },
  };
}

export type ServiceDeComptes = ReturnType<typeof creerServiceDeComptes>;

function normaliserEmail(saisie: string): string {
  const email = saisie.trim().toLowerCase();
  // Contrôle de forme minimal : la vraie vérification est le lien reçu (U-0002).
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new ErreurDeCompte('adresse_invalide');
  return email;
}
