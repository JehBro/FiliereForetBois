// Ce que le joueur peut demander sur une forêt, et pourquoi une demande serait refusée.
//
// Vérifié deux fois avec les mêmes règles : quand le serveur reçoit la commande, puis le jour
// où elle s'applique, car la partie a pu bouger entre-temps.

import type { Centimes } from '../argent/argent';
import { peutRelancer } from '../bots/gre-a-gre';
import { autreTraitement, type TraitementChoisi } from '../foret/changement-de-traitement';
import type { EtatDeLaForet } from '../foret/module-croissance';
import { lireNombre, type Parametres } from '../parametres';
import { creerAssurances, type Garantie } from './assurances-des-forets';
import type { EtatDeLExploitation } from './chantiers';
import { coupeDuJoueur, SORTES_DE_COUPE, type SorteDeCoupe } from './coupes-du-joueur';
import { creerVerificationDesPrets, lirePretDemande, type RefusDePret } from './emprunts';
import type { creerExpertises } from './expertises';
import type { EtatDuMarche } from './marche-du-bois';
import type { Monde } from './monde';
import { promisEnSeance } from './offres-de-coupe';
import { rangDuCompte, type EtatDeLEconomie } from './ordres';
import { proprietesActuelles, type EtatDesForets, type PretDemande } from './proprietes';
import type { creerValeurDesForets } from './valeur-des-forets';

export type CommandeDeForet =
  | { type: 'commander_une_expertise'; unite: number }
  // `pret` : versé à la signature, gagé sur la forêt achetée (D-0256).
  | { type: 'faire_une_offre'; unite: number; prix: Centimes; pret: PretDemande | null }
  // `sansAutorisation` : le joueur n'attend pas la réponse et risque une amende (D-0161).
  | { type: 'vendre_une_coupe'; unite: number; coupe: SorteDeCoupe; enSeance: boolean; prixMinimum: Centimes; sansAutorisation?: true }
  | { type: 'retirer_la_coupe'; unite: number }
  // U-0038.
  | { type: 'changer_de_traitement'; unite: number; vers: TraitementChoisi }
  // D-0331 P7 : dégager ou non les jeunes plants de sa plantation.
  | { type: 'decider_du_degagement'; unite: number; accepte: boolean }
  // U-0154.
  | { type: 'demander_l_aide'; unite: number }
  // U-0153.
  | { type: 'assurer_une_foret'; unite: number; garantie: Garantie }
  | { type: 'resilier_une_assurance'; unite: number };

export type RefusDeForet =
  | 'parcelle_inconnue' | 'tresorerie_insuffisante' | 'expertise_en_cours' | 'pas_a_vendre' | 'achat_en_cours'
  | 'vendeur_a_relancer' | 'pas_a_vous' | 'chantier_en_cours' | 'deja_en_vente' | 'inexploitable' | 'rien_a_couper' | 'pas_en_vente' | 'rien_a_degager' | 'pas_d_aide'
  | 'traitement_impossible' | 'deja_assuree' | 'pas_assuree' | 'garantie_inconnue'
  | RefusDePret;

export type LireModule = <T>(module: string) => T;

const montantPermis = (v: unknown): v is Centimes => Number.isSafeInteger(v) && (v as number) > 0;

// Réduit la demande reçue à ce qui est attendu ; null si elle est illisible.
export function lireCommandeDeForet(recu: unknown): CommandeDeForet | null {
  const { type, unite, prix, pret, coupe, enSeance, prixMinimum, sansAutorisation, vers, accepte, garantie } = (recu ?? {}) as Record<string, unknown>;
  if (!Number.isSafeInteger(unite) || (unite as number) < 0) return null;
  const rang = unite as number;
  if (type === 'commander_une_expertise' || type === 'retirer_la_coupe' || type === 'resilier_une_assurance' || type === 'demander_l_aide') return { type, unite: rang };
  if (type === 'changer_de_traitement' && (vers === 'regulier' || vers === 'irregulier')) return { type, unite: rang, vers };
  if (type === 'decider_du_degagement' && typeof accepte === 'boolean') return { type, unite: rang, accepte };
  if (type === 'assurer_une_foret') {
    const { formule, capitalParHa } = (garantie ?? {}) as Record<string, unknown>;
    return typeof formule === 'string' && montantPermis(capitalParHa) ? { type, unite: rang, garantie: { formule: formule as Garantie['formule'], capitalParHa } } : null;
  }
  if (type === 'faire_une_offre' && montantPermis(prix)) {
    const demande = pret === undefined || pret === null ? null : lirePretDemande(pret);
    return demande === null && pret ? null : { type, unite: rang, prix, pret: demande };
  }
  if (type === 'vendre_une_coupe' && SORTES_DE_COUPE.includes(coupe as SorteDeCoupe) && typeof enSeance === 'boolean' && montantPermis(prixMinimum)) {
    return { type, unite: rang, coupe: coupe as SorteDeCoupe, enSeance, prixMinimum, ...(sansAutorisation === true ? { sansAutorisation } : {}) };
  }
  return null;
}

// U-0036 : on ne dépense pas plus que sa trésorerie, achats déjà promis compris.
export const disponibleDuJoueur = (lire: LireModule, monde: Monde): Centimes => lire<EtatDeLEconomie>('economie').soldes[rangDuCompte(monde, monde.joueur)] - promisParLeJoueur(lire, monde);

export const promisParLeJoueur = (lire: LireModule, { joueur }: Monde): Centimes =>
  lire<EtatDesForets>('forets').promesses.filter((v) => v.acheteur === joueur).reduce((s, v) => s + v.prix + v.frais - (v.pret?.montant ?? 0), promisEnSeance(lire));

export function creerVerification(monde: () => Monde, p: Parametres, expertises: ReturnType<typeof creerExpertises>, valeurs: ReturnType<typeof creerValeurDesForets>) {
  const prets = creerVerificationDesPrets(monde, p);
  const assurances = creerAssurances(monde, p);

  const disponible = (lire: LireModule) => disponibleDuJoueur(lire, monde());

  function refus(commande: CommandeDeForet, jour: number, lire: LireModule): RefusDeForet | null {
    const { unite } = commande;
    const forets = lire<EtatDesForets>('forets');
    const uniteDuMonde = monde().unites[unite];
    if (uniteDuMonde === undefined) return 'parcelle_inconnue';
    const estAMoi = proprietesActuelles(monde(), forets).de(unite).id === monde().joueur;
    const { lots } = lire<EtatDuMarche>('marche');
    switch (commande.type) {
      case 'commander_une_expertise':
        if (forets.expertisesCommandees.some((e) => e.unite === unite)) return 'expertise_en_cours';
        return expertises.prix(uniteDuMonde, unite in forets.expertises) > disponible(lire) ? 'tresorerie_insuffisante' : null;
      case 'faire_une_offre': {
        if (estAMoi) return 'pas_a_vendre';
        if (forets.promesses.some((v) => v.unite === unite && v.acheteur === monde().joueur)) return 'achat_en_cours';
        if (!forets.annonces.some((a) => a.unite === unite)) return 'pas_a_vendre';
        const derniere = forets.negociations.find((n) => n.unite === unite);
        if (derniere?.echanges === null && !peutRelancer(derniere.jour, jour, lireNombre(p, 'delai_relance_jours'))) return 'vendeur_a_relancer';
        const { prix, pret } = commande;
        const emprunte = pret?.montant ?? 0;
        // Le prix seul d'abord : les frais d'un montant absurde ne se calculent pas.
        if (prix > disponible(lire) + emprunte) return 'tresorerie_insuffisante';
        const cout = prix + valeurs.fraisDeLAcheteur(prix);
        if (cout > disponible(lire) + emprunte) return 'tresorerie_insuffisante';
        if (emprunte > cout) return 'plafond_emprunt_depasse';
        return pret === null ? null : prets.refusDuPret(pret, prix, jour, lire);
      }
      case 'vendre_une_coupe': {
        if (!estAMoi) return 'pas_a_vous';
        if (forets.saisies.includes(unite)) return 'foret_saisie';
        if (lots.some((l) => l.unite === unite)) return 'deja_en_vente';
        if (lire<EtatDeLExploitation>('exploitation').bois.some((b) => b.unite === unite)) return 'chantier_en_cours';
        const auCable = uniteDuMonde.terrain === 'cable' && !monde().equipes.some((e) => e.chaine === 'cable');
        if (!uniteDuMonde.exploitable || auCable) return 'inexploitable';
        return coupeDuJoueur(commande.coupe, lire<EtatDeLaForet>('croissance').unites[unite], monde(), p) === null ? 'rien_a_couper' : null;
      }
      // Une coupe en vente ou en chantier a été préparée pour la forêt d'aujourd'hui.
      case 'changer_de_traitement':
        if (!estAMoi) return 'pas_a_vous';
        if (forets.saisies.includes(unite)) return 'foret_saisie';
        if (lots.some((l) => l.unite === unite)) return 'deja_en_vente';
        if (lire<EtatDeLExploitation>('exploitation').bois.some((b) => b.unite === unite)) return 'chantier_en_cours';
        return autreTraitement(lire<EtatDeLaForet>('croissance').unites[unite]) === commande.vers ? null : 'traitement_impossible';
      // Payé avec la plantation, plus tard : la trésorerie d'aujourd'hui n'y change rien.
      case 'decider_du_degagement':
        if (!estAMoi) return 'pas_a_vous';
        return forets.degagements.some((d) => d.unite === unite) ? null : 'rien_a_degager';
      case 'demander_l_aide':
        if (!estAMoi) return 'pas_a_vous';
        return forets.dossiersDAide.some((d) => d.unite === unite) ? null : 'pas_d_aide';
      case 'assurer_une_foret':
        if (!estAMoi) return 'pas_a_vous';
        if (forets.saisies.includes(unite)) return 'foret_saisie';
        if (forets.assurances.some((a) => a.unite === unite)) return 'deja_assuree';
        if (!assurances.estProposee(commande.garantie)) return 'garantie_inconnue';
        return assurances.prime(unite, commande.garantie) > disponible(lire) ? 'tresorerie_insuffisante' : null;
      case 'resilier_une_assurance':
        if (!estAMoi) return 'pas_a_vous';
        return forets.assurances.some((a) => a.unite === unite && !a.resiliee) ? null : 'pas_assuree';
      case 'retirer_la_coupe':
        if (!estAMoi) return 'pas_a_vous';
        return lots.some((l) => l.unite === unite) ? null : 'pas_en_vente';
    }
  }

  return { disponible, refus };
}
