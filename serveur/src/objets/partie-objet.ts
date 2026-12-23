// Durable Object d'une partie : un par compte (D-0057). Il garde la partie, la calcule
// à la demande (D-0119) et tient le journal des échecs de la partie (D-0209 R6).

import { DurableObject } from 'cloudflare:workers';
import { creerHorloge, dateCible, noterRequete, type CommandeDeVitesse, type Horloge } from '../../../noyau/src/horloge/horloge';
import { etatInitial, type EtatPartie, type ModuleDuNoyau } from '../../../noyau/src/ordonnanceur/ordonnanceur';
import { lireNombre } from '../../../noyau/src/parametres/lecture';
import { anneeAffichee, positionDansLAnnee } from '../../../noyau/src/temps/calendrier';
import { dureeConservationJournalMs, parametresDuJeu, type Env } from '../configuration';
import { consigner, purger as purgerLeJournal, type EntreeTechnique } from '../journal/journal-technique';
import type { Depart } from '../partie/depart';
import { noyauDuJeu } from '../partie/noyau-du-jeu';
import { rattraper, recevoirCommande, reponseAuNavigateur, type Partie as PartieDeJeu } from '../partie/serveur-de-partie';
import { prendre, type Instantane } from '../retours/instantane';

// Choix technique, pas une règle du jeu : jours calculés par requête, pour rester sous la
// limite de calcul d'un Worker. Une semaine de jeu ; à ajuster quand le coût d'un jour sera mesuré (O4).
const BUDGET_JOURS_PAR_REQUETE = 7;

// Les modules de la filière ne sont pas encore branchés dans l'ordonnanceur :
// la partie avance son calendrier, sans forêt ni marché pour l'instant.
const MODULES_DU_JEU: ModuleDuNoyau[] = [];

interface EtatDeLaPartie {
  // Choisi une fois, au premier lancement (D-0263).
  depart: Depart;
  partie: PartieDeJeu<EtatPartie>;
  horloge: Horloge;
  // Changements de vitesse (U-0125) : ils règlent l'horloge, aucun module du noyau ne les applique.
  journalDesVitesses: CommandeDeVitesse[];
}

const CLE_PARTIE = 'partie';
const CLE_JOURNAL = 'journal_technique';

export class Partie extends DurableObject<Env> {
  // null tant que le joueur n'a pas choisi son départ (V16).
  private async lire(): Promise<EtatDeLaPartie | null> {
    return (await this.ctx.storage.get<EtatDeLaPartie>(CLE_PARTIE)) ?? null;
  }

  async estCommencee(): Promise<boolean> {
    return (await this.lire()) !== null;
  }

  // L'horloge de la partie part du choix du joueur, pas de sa connexion.
  // Rend false si la partie existe déjà : le départ ne se choisit qu'une fois.
  async commencer(depart: Depart): Promise<boolean> {
    if (await this.estCommencee()) return false;
    const parametres = parametresDuJeu(this.env);
    const horloge = creerHorloge(Date.now(), parametres);
    const jour = dateCible(horloge, Date.now());
    // La graine vient de l'aléa du serveur, une fois pour toutes : ensuite tout est déterministe (D-0136).
    const graine = crypto.getRandomValues(new Uint32Array(1))[0];
    const etat = etatInitial(MODULES_DU_JEU, graine, jour);
    const partie: PartieDeJeu<EtatPartie> = { etat, jourCalcule: jour, journal: [], photos: [{ jour, etat }], essai: false };
    await this.ranger({ depart, partie, horloge, journalDesVitesses: [] });
    return true;
  }

  private async ranger(etat: EtatDeLaPartie): Promise<void> {
    await this.ctx.storage.put(CLE_PARTIE, etat);
  }

  // Rattachée à la partie, jamais à l'e-mail ; gardée duree_conservation_journal (R6).
  async consigner(entree: Omit<EntreeTechnique, 'partie' | 'instant'>): Promise<void> {
    const journal = (await this.ctx.storage.get<EntreeTechnique[]>(CLE_JOURNAL)) ?? [];
    const complete: EntreeTechnique = { ...entree, partie: this.ctx.id.toString(), instant: Date.now() };
    const maintenant = Date.now();
    const purge = purgerLeJournal(journal, maintenant, dureeConservationJournalMs(this.env, maintenant));
    await this.ctx.storage.put(CLE_JOURNAL, consigner(purge, complete));
  }

  // Une requête du joueur : constate une absence éventuelle (U-0125), puis rattrape au
  // plus BUDGET_JOURS_PAR_REQUETE jours. Le client relance tant que termine vaut false ;
  // une partie qui n'a pas fini son rattrapage le signale au journal (calcul trop long).
  async avancer(acteur: string) {
    const parametres = parametresDuJeu(this.env);
    const etat = await this.lire();
    if (etat === null) return null;
    const { horloge, commandes } = noterRequete(etat.horloge, Date.now(), parametres);
    const cible = dateCible(horloge, Date.now());
    const noyau = noyauDuJeu(MODULES_DU_JEU, parametres);
    const partie = rattraper(etat.partie, cible, BUDGET_JOURS_PAR_REQUETE, noyau, lireNombre(parametres, 'intervalle_photo'));
    await this.ranger({ ...etat, partie, horloge, journalDesVitesses: [...etat.journalDesVitesses, ...commandes] });
    const termine = partie.jourCalcule === cible;
    if (!termine) await this.consigner({ sorte: 'calcul_trop_long', detail: `jour ${partie.jourCalcule} sur ${cible}` });
    const jour = partie.jourCalcule;
    const date = { annee: anneeAffichee(jour, parametres), ...positionDansLAnnee(jour) };
    return { ...reponseAuNavigateur(partie, acteur, noyau), region: etat.depart.region, date, dateCible: cible, termine };
  }

  // La commande s'applique au prochain jour calculé : le passé ne se réécrit pas (D-0140).
  // Un refus entre au journal avec son motif (R6). Rend false si la partie n'a pas commencé.
  async commander(acteur: string, contenu: unknown): Promise<boolean> {
    const etat = await this.lire();
    if (etat === null) return false;
    const commande = { id: etat.partie.journal.length + 1, acteur, jour: etat.partie.jourCalcule + 1, contenu };
    try {
      await this.ranger({ ...etat, partie: recevoirCommande(etat.partie, commande) });
      return true;
    } catch (erreur) {
      await this.consigner({ sorte: 'commande_refusee', motif: erreur instanceof Error ? erreur.message : String(erreur) });
      throw erreur;
    }
  }

  // D-0210 : pris par le serveur au moment du feedback, limité à ce que le joueur voit.
  async instantane(acteur: string): Promise<Instantane<unknown> | null> {
    const etat = await this.lire();
    if (etat === null) return null;
    return prendre(etat.partie, acteur, noyauDuJeu(MODULES_DU_JEU, parametresDuJeu(this.env)));
  }

  // U-0013 : la partie et son journal, dans un format lisible.
  async exporter(): Promise<{ partie: unknown; journal: unknown[] }> {
    const etat = await this.lire();
    if (etat === null) return { partie: null, journal: [] };
    return { partie: { jour: etat.partie.jourCalcule, depart: etat.depart }, journal: [...etat.partie.journal, ...etat.journalDesVitesses] };
  }

  async supprimer(): Promise<void> {
    await this.ctx.storage.deleteAll();
  }
}
