// Durable Object des comptes : un seul pour tous (adresse et pseudonyme uniques, D-0058).
// Il garde aussi les feedbacks (D-0209 R3) et les compteurs anonymes de difficultés (R7).
// Chaque méthode relit l'état, appelle une fonction testée, et range le nouvel état.

import { DurableObject } from 'cloudflare:workers';
import type { Passage } from '../../../noyau/src/economie/boutique';
import { AUCUN_PASSAGE, compterUnPassage, type ParcoursDAchat } from '../telemetrie/telemetrie';
import * as comptes from '../comptes/comptes';
import * as retours from '../retours/retours';
import { octetsDuBase64 } from '../retours/retours';
import { compterDifficulte, type SorteDeDifficulte } from '../journal/journal-technique';
import { estAdministrateurDesigne, parametresComptes, parametresRetours, type Env } from '../configuration';

export interface Session {
  compte: string;
  role: comptes.Role;
  doitAccepterLesConditions: boolean;
}

export interface NouveauFeedback {
  compte: string;
  localisation: retours.Localisation;
  categorie: retours.CategorieRetour;
  texte: string;
  // Image en base64 ; sa taille est mesurée ici, jamais crue sur parole.
  image: { source: retours.Image['source']; donnees: string } | null;
  instantane: retours.Depot['instantane'];
}

const CLE_COMPTES = 'comptes';
const CLE_RETOURS = 'retours';
const CLE_BOUTIQUE = 'boutique';
const CLE_DIFFICULTES = 'difficultes';
const cleImage = (id: string) => `image:${id}`;

export class Comptes extends DurableObject<Env> {
  // ------------------------------------------------------------ lecture et rangement

  private async lireComptes(): Promise<comptes.EtatComptes> {
    const etat = (await this.ctx.storage.get<comptes.EtatComptes>(CLE_COMPTES)) ?? comptes.etatVide();
    // Les adresses des comptes supprimés s'effacent au fil des appels, delai_effacement passé.
    return comptes.purger(etat, Date.now(), parametresComptes(this.env));
  }

  private async rangerComptes(etat: comptes.EtatComptes): Promise<void> {
    await this.ctx.storage.put(CLE_COMPTES, etat);
  }

  // Les feedbacks traités depuis duree_conservation_retours s'effacent, images comprises (R9).
  private async lireRetours(): Promise<retours.EtatRetours> {
    const etat = (await this.ctx.storage.get<retours.EtatRetours>(CLE_RETOURS)) ?? retours.etatVide();
    const maintenant = Date.now();
    const purge = retours.purger(etat, maintenant, parametresRetours(this.env, maintenant));
    const restants = new Set(purge.retours.map((r) => r.id));
    const effaces = etat.retours.filter((r) => !restants.has(r.id)).map((r) => cleImage(r.id));
    if (effaces.length > 0) await this.ctx.storage.delete(effaces);
    return purge;
  }

  private async rangerRetours(etat: retours.EtatRetours): Promise<void> {
    await this.ctx.storage.put(CLE_RETOURS, etat);
  }

  private async administrateur(auteur: string): Promise<comptes.EtatComptes> {
    const etat = await this.lireComptes();
    if (comptes.role(etat, auteur) !== 'administrateur') throw new comptes.ErreurDeCompte('reserve_aux_administrateurs');
    return etat;
  }

  // ------------------------------------------------------------ inscription et connexion

  async inscrire(email: string, pseudonyme: string, conditionsAcceptees: boolean): Promise<comptes.Envoi[]> {
    const r = comptes.inscrire(await this.lireComptes(), email, pseudonyme, conditionsAcceptees, Date.now(), parametresComptes(this.env));
    await this.rangerComptes(r.etat);
    return r.envois;
  }

  async demanderLien(email: string): Promise<comptes.Envoi[]> {
    const r = comptes.demanderLien(await this.lireComptes(), email, Date.now(), parametresComptes(this.env));
    await this.rangerComptes(r.etat);
    return r.envois;
  }

  // Les adresses désignées dans la configuration deviennent administrateurs à leur connexion (U-0015).
  async utiliserLien(jeton: string): Promise<{ session: string; pseudonyme: string } | null> {
    let ouverture: comptes.Ouverture;
    try {
      ouverture = comptes.utiliserLien(await this.lireComptes(), jeton, Date.now(), parametresComptes(this.env));
    } catch (erreur) {
      if (erreur instanceof comptes.ErreurDeCompte) return null;
      throw erreur;
    }
    let etat = ouverture.etat;
    if (estAdministrateurDesigne(this.env, comptes.emailDuCompte(etat, ouverture.compte))) {
      etat = comptes.nommerAdministrateur(etat, ouverture.compte);
    }
    await this.rangerComptes(etat);
    return { session: ouverture.session, pseudonyme: comptes.nomAffiche(etat, ouverture.compte) };
  }

  async session(jeton: string): Promise<Session | null> {
    const etat = await this.lireComptes();
    const compte = comptes.compteDeLaSession(etat, jeton, Date.now(), parametresComptes(this.env));
    if (compte === null) return null;
    return {
      compte,
      role: comptes.role(etat, compte),
      doitAccepterLesConditions: comptes.doitAccepterLesConditions(etat, compte, this.env.VERSION_DES_CONDITIONS),
    };
  }

  async accepterLesConditions(compte: string): Promise<void> {
    await this.rangerComptes(comptes.accepterLesConditions(await this.lireComptes(), compte, this.env.VERSION_DES_CONDITIONS, Date.now()));
  }

  async changerDAdresse(compte: string, nouvelEmail: string): Promise<comptes.Envoi[]> {
    const r = comptes.changerDAdresse(await this.lireComptes(), compte, nouvelEmail, Date.now(), parametresComptes(this.env));
    await this.rangerComptes(r.etat);
    return r.envois;
  }

  async pseudonyme(compte: string): Promise<string> {
    return comptes.nomAffiche(await this.lireComptes(), compte);
  }

  async changerDePseudonyme(compte: string, pseudonyme: string): Promise<void> {
    await this.rangerComptes(comptes.changerDePseudonyme(await this.lireComptes(), compte, pseudonyme));
  }

  async deconnecter(jeton: string): Promise<void> {
    await this.rangerComptes(comptes.deconnecter(await this.lireComptes(), jeton));
  }

  async deconnecterPartout(compte: string): Promise<void> {
    await this.rangerComptes(comptes.deconnecterPartout(await this.lireComptes(), compte));
  }

  async identite(compte: string): Promise<{ email: string; pseudonyme: string }> {
    const etat = await this.lireComptes();
    return { email: comptes.emailDuCompte(etat, compte) ?? '', pseudonyme: comptes.nomAffiche(etat, compte) };
  }

  async exporter(compte: string, partie: unknown, journal: unknown[]) {
    return comptes.exporter(await this.lireComptes(), compte, partie, journal);
  }

  // U-0014 et D-0209 R8 : la suppression emporte les feedbacks du compte et leurs images.
  async supprimer(compte: string): Promise<void> {
    const etatRetours = await this.lireRetours();
    const images = retours.idsDuCompte(etatRetours, compte).map(cleImage);
    if (images.length > 0) await this.ctx.storage.delete(images);
    await this.rangerRetours(retours.supprimerCeuxDuCompte(etatRetours, compte));
    await this.rangerComptes(comptes.supprimer(await this.lireComptes(), compte, Date.now()));
  }

  // ------------------------------------------------------------ feedback (D-0209, D-0210)

  async peutFaireUnFeedback(compte: string, vue: string): Promise<boolean> {
    const groupes = comptes.groupesDuCompte(await this.lireComptes(), compte);
    return retours.peutFaireUnFeedback(await this.lireRetours(), compte, groupes, vue);
  }

  async deposerUnFeedback(nouveau: NouveauFeedback): Promise<string> {
    const etatComptes = await this.lireComptes();
    const image = nouveau.image === null ? null : { source: nouveau.image.source, octets: octetsDuBase64(nouveau.image.donnees), donnees: '' };
    const depot: retours.Depot = {
      compte: nouveau.compte,
      pseudonyme: comptes.nomAffiche(etatComptes, nouveau.compte),
      groupes: comptes.groupesDuCompte(etatComptes, nouveau.compte),
      localisation: nouveau.localisation,
      categorie: nouveau.categorie,
      texte: nouveau.texte,
      image,
      instantane: nouveau.instantane,
    };
    const { etat, id } = retours.deposer(await this.lireRetours(), depot, Date.now(), parametresRetours(this.env, Date.now()));
    // D-0209 R4 : en attendant de savoir si R2 s'active sans carte bancaire, l'image va dans la base.
    if (nouveau.image !== null) await this.ctx.storage.put(cleImage(id), nouveau.image.donnees);
    await this.rangerRetours(etat);
    return id;
  }

  // R7 : un compteur par vue et par sorte, sans aucun identifiant.
  async compterDifficulte(sorte: SorteDeDifficulte, vue: string): Promise<void> {
    const compteurs = (await this.ctx.storage.get<Record<string, number>>(CLE_DIFFICULTES)) ?? {};
    await this.ctx.storage.put(CLE_DIFFICULTES, compterDifficulte(compteurs, sorte, vue));
  }

  // D-0312 point 4 : des nombres, sans aucun identifiant.
  async compterUnPassageEnBoutique(passage: Passage): Promise<void> {
    await this.ctx.storage.put(CLE_BOUTIQUE, compterUnPassage((await this.ctx.storage.get<ParcoursDAchat>(CLE_BOUTIQUE)) ?? AUCUN_PASSAGE, passage));
  }

  // ------------------------------------------------------------ administration (U-0015, U-0016, D-0209)

  async autoriserLeFeedback(auteur: string, cible: retours.Cible, vues: string[]): Promise<void> {
    const role = comptes.role(await this.lireComptes(), auteur);
    await this.rangerRetours(retours.autoriser(await this.lireRetours(), role, cible, vues));
  }

  async exporterLesFeedbacks(auteur: string): Promise<retours.RetourExporte[]> {
    return retours.exporter(await this.lireRetours(), comptes.role(await this.lireComptes(), auteur));
  }

  async imageDUnFeedback(auteur: string, id: string): Promise<string | null> {
    await this.administrateur(auteur);
    return (await this.ctx.storage.get<string>(cleImage(id))) ?? null;
  }

  async marquerTraite(auteur: string, id: string): Promise<void> {
    await this.administrateur(auteur);
    await this.rangerRetours(retours.marquerTraite(await this.lireRetours(), id, Date.now()));
  }

  async difficultes(auteur: string): Promise<Record<string, number>> {
    await this.administrateur(auteur);
    return (await this.ctx.storage.get<Record<string, number>>(CLE_DIFFICULTES)) ?? {};
  }

  async parcoursEnBoutique(auteur: string): Promise<ParcoursDAchat> {
    await this.administrateur(auteur);
    return (await this.ctx.storage.get<ParcoursDAchat>(CLE_BOUTIQUE)) ?? AUCUN_PASSAGE;
  }

  async suspendre(auteur: string, compte: string): Promise<void> {
    await this.rangerComptes(comptes.suspendre(await this.lireComptes(), auteur, compte, Date.now()));
  }

  async reactiver(auteur: string, compte: string): Promise<void> {
    await this.rangerComptes(comptes.reactiver(await this.lireComptes(), auteur, compte, Date.now()));
  }

  async ajouterAuGroupe(auteur: string, compte: string, groupe: string): Promise<void> {
    await this.rangerComptes(comptes.ajouterAuGroupe(await this.lireComptes(), auteur, compte, groupe, Date.now()));
  }

  async retirerDuGroupe(auteur: string, compte: string, groupe: string): Promise<void> {
    await this.rangerComptes(comptes.retirerDuGroupe(await this.lireComptes(), auteur, compte, groupe, Date.now()));
  }

  async fiche(auteur: string, compte: string): Promise<comptes.FicheAdministrateur> {
    return comptes.ficheAdministrateur(await this.lireComptes(), auteur, compte);
  }

  async journalAdministrateur(auteur: string): Promise<comptes.EntreeJournalAdmin[]> {
    return comptes.journalAdministrateur(await this.administrateur(auteur));
  }
}
