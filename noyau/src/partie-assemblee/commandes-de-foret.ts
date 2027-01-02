// Ce que le joueur peut demander sur une forêt, et pourquoi une demande serait refusée.
//
// Vérifié deux fois avec les mêmes règles : quand le serveur reçoit la commande, puis le jour
// où elle s'applique, car la partie a pu bouger entre-temps.

import type { Centimes } from '../argent/argent';
import type { ParcelleCadastrale } from '../bassin/redessins';
import { peutRelancer } from '../bots/gre-a-gre';
import { autreTraitement, type TraitementChoisi } from '../foret/changement-de-traitement';
import { reglageDuJardinagePermis, type ReglageDuJardinage } from '../foret/jardinage';
import { MODES_D_ECLAIRCIE, type ModeEclaircie } from '../foret/eclaircie';
import type { EtatDeLaForet } from '../foret/module-croissance';
import { lireNombre, type Parametres } from '../parametres';
import { creerAssurances, type Garantie } from './assurances-des-forets';
import { creerDebroussaillement } from './debroussaillement-des-forets';
import { joueurPeutLivrerSaScierie, joueurPeutVendreLuiMeme } from '../marche/forets';
import { coupeProgrammee, refusDuMois, type DemandeDeCoupe } from './calendrier-de-coupes';
import { creerCertifications, REFERENTIELS, type Referentiel } from './certifications-des-forets';
import type { EtatDeLExploitation } from './chantiers';
import { peutToutScier } from './bots';
import { boisDeLaCoupe, intensitePermise, type ChoixDEclaircie } from './coupes';
import { coupeDuJoueur, SORTES_DE_COUPE, type SorteDeCoupe } from './coupes-du-joueur';
import { creerVerificationDesPrets, lirePretDemande, type RefusDePret } from './emprunts';
import type { creerExpertises } from './expertises';
import { contratDeGestionSur, creerGestionPourAutrui, offreDeGestionSur } from './gestion-pour-autrui';
import { estSaisie, scieriesDuJoueur } from './exploitants';
import type { EtatDuMarche } from './marche-du-bois';
import { sePeutCouper, type Monde } from './monde';
import { promisEnSeance } from './offres-de-coupe';
import { creerPlanDeGestion, SORTES_PREVUES, type CommandeDeRedessin, type CoupePrevue, type SortePrevue } from './plan-de-gestion';
import { rangDuCompte, type EtatDeLEconomie } from './ordres';
import { proprietesActuelles, type EtatDesForets, type PretDemande } from './proprietes';
import { creerRedessin, type CommandeDeDecoupe } from './redessin-des-forets';
import { creerSeriesDeForets, serieDe, type OrdreDeSerie } from './series-de-forets';
import type { creerValeurDesForets } from './valeur-des-forets';

export interface VendreUneCoupe {
  type: 'vendre_une_coupe';
  unite: number;
  coupe: SorteDeCoupe;
  enSeance: boolean;
  prixMinimum: Centimes;
  // U-0019 : pour une coupe d'entretien en futaie régulière ; absent, l'éclaircie par défaut.
  eclaircie?: ChoixDEclaircie;
  // Le joueur n'attend pas la réponse et risque une amende (D-0161).
  sansAutorisation?: true;
  auDelaDuVolume?: true;
}

// U-0155 : le bois de ses forêts pour sa propre scierie, sans vente. `scierie` : son rang.
export interface LivrerUneCoupe {
  type: 'livrer_une_coupe';
  unite: number;
  coupe: SorteDeCoupe;
  scierie: number;
  eclaircie?: ChoixDEclaircie;
}

export type CommandeDeForet =
  | { type: 'commander_une_expertise'; unite: number }
  // `pret` : versé à la signature, gagé sur la forêt achetée (D-0256).
  | { type: 'faire_une_offre'; unite: number; prix: Centimes; pret: PretDemande | null }
  | VendreUneCoupe
  | LivrerUneCoupe
  // U-0150 : `mois` est le premier jour du mois où la demande partira.
  | { type: 'programmer_une_coupe'; unite: number; mois: number; demande: DemandeDeCoupe }
  | { type: 'deprogrammer_la_coupe'; unite: number }
  // D-0397 : `unite` est l'une des siennes ; le réglage vaut pour toutes les coupes de son plan de gestion.
  | { type: 'automatiser_les_coupes'; unite: number; active: boolean }
  // U-0155 : la scierie que cette forêt sert, proposée d'abord pour ses coupes ; null pour aucune.
  | { type: 'rattacher_la_foret'; unite: number; scierie: number | null }
  | { type: 'retirer_la_coupe'; unite: number }
  // U-0045, D-0353 P1.
  | { type: 'vendre_la_foret'; unite: number; prixMinimum: Centimes }
  | { type: 'garder_la_foret'; unite: number }
  // U-0038.
  | { type: 'changer_de_traitement'; unite: number; vers: TraitementChoisi }
  // U-0020 : la rotation, le prélèvement et l'ordre des coupes d'une futaie irrégulière.
  | { type: 'regler_le_jardinage'; unite: number; reglage: ReglageDuJardinage }
  // D-0331 P7 : dégager ou non les jeunes plants de sa plantation.
  | { type: 'decider_du_degagement'; unite: number; accepte: boolean }
  // U-0154.
  | { type: 'demander_l_aide'; unite: number }
  // U-0153.
  | { type: 'assurer_une_foret'; unite: number; garantie: Garantie }
  | { type: 'resilier_une_assurance'; unite: number }
  // U-0078.
  | { type: 'debroussailler_une_foret'; unite: number }
  | { type: 'arreter_le_debroussaillement'; unite: number }
  // U-0110 : `unite` est l'une des parcelles du propriétaire ; le contrat porte sur toutes.
  | { type: 'prendre_en_gestion'; unite: number }
  | { type: 'rendre_la_gestion'; unite: number }
  // U-0111 : `unite` est l'une des siennes ; le contrat porte sur toutes. `taux` : part des ventes offerte.
  | { type: 'confier_la_gestion'; unite: number; volumeMaxM3: number; taux: number }
  | { type: 'reprendre_la_gestion'; unite: number }
  // U-0128 : `unite` est l'une des siennes ; le plan porte sur toutes. `coupes` : son programme.
  | { type: 'faire_un_plan' | 'modifier_le_plan'; unite: number; coupes: CoupePrevue[] }
  // U-0136.
  | { type: 'certifier_la_foret'; unite: number; referentiel: Referentiel }
  | { type: 'arreter_la_certification'; unite: number }
  // U-0167, D-0384 P2 : `unite` est l'une des forêts de la série.
  | { type: 'former_une_serie'; unite: number; avec: number[] }
  | { type: 'defaire_la_serie'; unite: number }
  | ({ type: 'ordonner_a_la_serie'; unite: number } & OrdreDeSerie)
  // U-0167, D-0384 P1.
  | { type: 'reunir_des_forets'; unite: number; avec: number[] }
  // Le joueur choisit les parcelles ; le serveur lit le reste dans le cadastre (lireDemandeDeDecoupe).
  | CommandeDeDecoupe;

export type RefusDeForet =
  | 'parcelle_inconnue' | 'tresorerie_insuffisante' | 'expertise_en_cours' | 'pas_a_vendre' | 'achat_en_cours'
  | 'vendeur_a_relancer' | 'pas_a_vous' | 'chantier_en_cours' | 'deja_en_vente' | 'inexploitable' | 'rien_a_couper' | 'eclaircie_impossible' | 'pas_en_vente' | 'rien_a_degager' | 'pas_d_aide'
  | 'foret_en_vente' | 'foret_pas_en_vente' | 'vente_de_foret_promise'
  | 'pas_a_gerer' | 'pas_en_gestion' | 'preavis_deja_donne' | 'deja_confiee' | 'pas_confiee' | 'foret_confiee' | 'gestionnaire_introuvable' | 'volume_de_gestion_depasse'
  | 'traitement_impossible' | 'rythme_impossible' | 'deja_assuree' | 'pas_assuree' | 'deja_debroussaillee' | 'pas_debroussaillee' | 'deja_certifiee' | 'pas_certifiee' | 'garantie_inconnue'
  | 'forets_pas_voisines' | 'types_differents' | 'traitements_differents' | 'terrains_differents' | 'contrats_differents' | 'depot_sur_la_plus_petite'
  | 'foret_gagee' | 'replantation_a_decider' | 'scenario_en_cours' | 'decoupe_impossible' | 'foret_redessinee_depuis'
  | 'plan_en_instruction' | 'pas_de_plan' | 'programme_impossible'
  | 'deja_en_serie' | 'pas_en_serie' | 'serie_sans_foret_a_servir'
  | 'mois_impossible' | 'pas_au_calendrier'
  | 'scierie_a_choisir' | 'scierie_saisie' | 'bois_inadapte'
  | RefusDePret;

export type LireModule = <T>(module: string) => T;

const montantPermis = (v: unknown): v is Centimes => Number.isSafeInteger(v) && (v as number) > 0;

function lireEclaircie(recu: unknown): ChoixDEclaircie | null {
  const { mode, taux } = (recu ?? {}) as Record<string, unknown>;
  return MODES_D_ECLAIRCIE.includes(mode as ModeEclaircie) && typeof taux === 'number' ? { mode: mode as ModeEclaircie, taux } : null;
}

function lireGarantie(recu: unknown): Garantie | null {
  const { formule, capitalParHa } = (recu ?? {}) as Record<string, unknown>;
  return typeof formule === 'string' && montantPermis(capitalParHa) ? { formule: formule as Garantie['formule'], capitalParHa } : null;
}

// Chaque coupe une seule fois ; null si une seule est illisible.
function lireProgramme(recu: unknown): CoupePrevue[] | null {
  if (!Array.isArray(recu)) return null;
  const estUnEntier = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) >= 0;
  const coupes = recu.map((coupe): CoupePrevue | null => {
    const { unite, sorte, annee } = (coupe ?? {}) as Record<string, unknown>;
    return estUnEntier(unite) && estUnEntier(annee) && SORTES_PREVUES.includes(sorte as SortePrevue) ? { unite, sorte: sorte as SortePrevue, annee } : null;
  });
  return coupes.every((c) => c !== null) ? coupes : null;
}

// Des arbres tombés ne se prévoient pas. Passer outre une autorisation ou un contrat se décide le jour même.
function lireDemandeProgrammee(recu: unknown, unite: number): DemandeDeCoupe | null {
  const type = (recu as { type?: unknown } | null)?.type;
  const lue = type === 'vendre_une_coupe' || type === 'livrer_une_coupe' ? lireCommandeDeForet(recu) : null;
  if (lue === null || (lue.type !== 'vendre_une_coupe' && lue.type !== 'livrer_une_coupe') || lue.unite !== unite || lue.coupe === 'chablis') return null;
  return lue.type === 'vendre_une_coupe' && (lue.sansAutorisation || lue.auDelaDuVolume) ? null : lue;
}

function lireReglageDuJardinage(recu: unknown): ReglageDuJardinage | null {
  const { rotationAnnees, prelevementMax, ordre } = (recu ?? {}) as Record<string, unknown>;
  if (!Number.isSafeInteger(rotationAnnees) || typeof prelevementMax !== 'number' || !Number.isFinite(prelevementMax) || (ordre !== 'gros_d_abord' && ordre !== 'petits_d_abord')) return null;
  return { rotationAnnees: rotationAnnees as number, prelevementMax, ordre };
}

// Réduit la demande reçue à ce qui est attendu ; null si elle est illisible.
export function lireCommandeDeForet(recu: unknown): CommandeDeForet | null {
  const { type, unite, active, prix, pret, coupe, enSeance, prixMinimum, sansAutorisation, auDelaDuVolume, vers, accepte, garantie, referentiel, volumeMaxM3, taux, scierie, avec, ordre, coupes, mois, demande, eclaircie, reglage } = (recu ?? {}) as Record<string, unknown>;
  if (!Number.isSafeInteger(unite) || (unite as number) < 0) return null;
  const rang = unite as number;
  if (type === 'commander_une_expertise' || type === 'retirer_la_coupe' || type === 'garder_la_foret' || type === 'arreter_la_certification' || type === 'resilier_une_assurance' || type === 'debroussailler_une_foret' || type === 'arreter_le_debroussaillement' || type === 'demander_l_aide' || type === 'prendre_en_gestion' || type === 'rendre_la_gestion' || type === 'reprendre_la_gestion' || type === 'defaire_la_serie' || type === 'deprogrammer_la_coupe') return { type, unite: rang };
  if (type === 'vendre_la_foret' && montantPermis(prixMinimum)) return { type, unite: rang, prixMinimum };
  if (type === 'confier_la_gestion' && Number.isSafeInteger(volumeMaxM3) && (volumeMaxM3 as number) > 0 && typeof taux === 'number' && taux >= 0 && taux <= 1) return { type, unite: rang, volumeMaxM3: volumeMaxM3 as number, taux };
  if (type === 'automatiser_les_coupes' && typeof active === 'boolean') return { type, unite: rang, active };
  if (type === 'changer_de_traitement' && (vers === 'regulier' || vers === 'irregulier')) return { type, unite: rang, vers };
  if (type === 'regler_le_jardinage') {
    const lu = lireReglageDuJardinage(reglage);
    return lu === null ? null : { type, unite: rang, reglage: lu };
  }
  if (type === 'decider_du_degagement' && typeof accepte === 'boolean') return { type, unite: rang, accepte };
  if (type === 'certifier_la_foret' && REFERENTIELS.includes(referentiel as Referentiel)) return { type, unite: rang, referentiel: referentiel as Referentiel };
  if (type === 'faire_un_plan' || type === 'modifier_le_plan') {
    const programme = lireProgramme(coupes);
    return programme === null ? null : { type, unite: rang, coupes: programme };
  }
  const garantieLue = lireGarantie(garantie);
  if (type === 'assurer_une_foret') return garantieLue === null ? null : { type, unite: rang, garantie: garantieLue };
  if (type === 'former_une_serie' || type === 'reunir_des_forets') {
    const autres = Array.isArray(avec) ? [...new Set(avec)].filter((u) => u !== rang) : [];
    return autres.length > 0 && autres.every((u) => Number.isSafeInteger(u) && u >= 0) ? { type, unite: rang, avec: autres } : null;
  }
  if (type === 'ordonner_a_la_serie') {
    if (ordre === 'debroussaillement') return { type, unite: rang, ordre };
    if (ordre === 'assurance') return garantieLue === null ? null : { type, unite: rang, ordre, garantie: garantieLue };
    return ordre === 'coupe' && SORTES_DE_COUPE.includes(coupe as SorteDeCoupe) && typeof enSeance === 'boolean' ? { type, unite: rang, ordre, coupe: coupe as SorteDeCoupe, enSeance } : null;
  }
  if (type === 'faire_une_offre' && montantPermis(prix)) {
    const demande = pret === undefined || pret === null ? null : lirePretDemande(pret);
    return demande === null && pret ? null : { type, unite: rang, prix, pret: demande };
  }
  const eclaircieLue = lireEclaircie(eclaircie);
  if (eclaircie !== undefined && eclaircieLue === null) return null;
  const choisie = eclaircieLue === null ? {} : { eclaircie: eclaircieLue };
  if (type === 'vendre_une_coupe' && SORTES_DE_COUPE.includes(coupe as SorteDeCoupe) && typeof enSeance === 'boolean' && montantPermis(prixMinimum)) {
    return { type, unite: rang, coupe: coupe as SorteDeCoupe, enSeance, prixMinimum, ...choisie, ...(sansAutorisation === true ? { sansAutorisation } : {}), ...(auDelaDuVolume === true ? { auDelaDuVolume } : {}) };
  }
  if (type === 'programmer_une_coupe') {
    const voulue = lireDemandeProgrammee(demande, rang);
    return voulue !== null && Number.isSafeInteger(mois) && (mois as number) >= 0 ? { type, unite: rang, mois: mois as number, demande: voulue } : null;
  }
  const versUneScierie = Number.isSafeInteger(scierie) && (scierie as number) >= 0;
  if (type === 'livrer_une_coupe' && SORTES_DE_COUPE.includes(coupe as SorteDeCoupe) && versUneScierie) {
    return { type, unite: rang, coupe: coupe as SorteDeCoupe, scierie: scierie as number, ...choisie };
  }
  if (type === 'rattacher_la_foret' && (versUneScierie || scierie === null)) return { type, unite: rang, scierie: scierie as number | null };
  return null;
}

// U-0167 : ce que le joueur envoie pour découper une forêt ; null si c'est illisible.
export interface DemandeDeDecoupe {
  type: 'decouper_la_foret';
  unite: number;
  parcelles: ParcelleCadastrale[];
}

export function lireDemandeDeDecoupe(recu: unknown): DemandeDeDecoupe | null {
  const { type, unite, parcelles } = (recu ?? {}) as Record<string, unknown>;
  const estUnRang = (v: unknown) => Number.isSafeInteger(v) && (v as number) >= 0;
  if (type !== 'decouper_la_foret' || !estUnRang(unite) || !Array.isArray(parcelles)) return null;
  const lisibles = parcelles.every((pa) => Array.isArray(pa) && pa.length === 2 && pa.every(estUnRang)); // constante : une forêt et un rang
  return lisibles ? { type, unite: unite as number, parcelles: parcelles as ParcelleCadastrale[] } : null;
}

// U-0036 : on ne dépense pas plus que sa trésorerie, achats déjà promis compris.
export const disponibleDuJoueur = (lire: LireModule, monde: Monde): Centimes => lire<EtatDeLEconomie>('economie').soldes[rangDuCompte(monde, monde.joueur)] - promisParLeJoueur(lire, monde);

export const promisParLeJoueur = (lire: LireModule, { joueur }: Monde): Centimes =>
  lire<EtatDesForets>('forets').promesses.filter((v) => v.acheteur === joueur).reduce((s, v) => s + v.prix + v.frais - (v.pret?.montant ?? 0), promisEnSeance(lire));

export function creerVerification(monde: () => Monde, p: Parametres, expertises: ReturnType<typeof creerExpertises>, valeurs: ReturnType<typeof creerValeurDesForets>) {
  const prets = creerVerificationDesPrets(monde, p);
  const assurances = creerAssurances(monde, p);
  const debroussaillement = creerDebroussaillement(monde, p);
  const certifications = creerCertifications(monde, p);
  const gestion = creerGestionPourAutrui(monde, p);
  const redessin = creerRedessin(monde);
  const plan = creerPlanDeGestion(monde, p);

  const disponible = (lire: LireModule) => disponibleDuJoueur(lire, monde());
  const series = creerSeriesDeForets(monde, p, valeurs, refus);

  function refus(commande: CommandeDeForet, jour: number, lire: LireModule): RefusDeForet | null {
    const { unite } = commande;
    const forets = lire<EtatDesForets>('forets');
    const uniteDuMonde = monde().unites[unite];
    if (uniteDuMonde === undefined || monde().videes.includes(unite)) return 'parcelle_inconnue';
    const estAMoi = proprietesActuelles(monde(), forets).de(unite).id === monde().joueur;
    const { lots, retires } = lire<EtatDuMarche>('marche');
    const enChantier = () => lire<EtatDeLExploitation>('exploitation').bois.some((b) => b.unite === unite);
    const contrat = contratDeGestionSur(monde(), forets, unite);
    const vendeur = contrat?.proprietaire ?? monde().joueur;
    // Une forêt à vendre ne change plus jusqu'à la signature.
    const foretEnVente = [...forets.annonces, ...forets.promesses].some((v) => v.unite === unite && v.vendeur === vendeur);

    // Pourquoi rien ne se coupe ici aujourd'hui, que le bois soit vendu ou livré.
    function refusDeCouper({ coupe: sorte, eclaircie }: VendreUneCoupe | LivrerUneCoupe): RefusDeForet | null {
      if (forets.saisies.includes(unite)) return 'foret_saisie';
      if (foretEnVente) return 'foret_en_vente';
      if (lots.some((l) => l.unite === unite)) return 'deja_en_vente';
      if (enChantier()) return 'chantier_en_cours';
      if (!sePeutCouper(monde(), unite)) return 'inexploitable';
      const coupe = coupeDuJoueur(sorte, lire<EtatDeLaForet>('croissance').unites[unite], monde(), p, eclaircie);
      if (coupe === null) return 'rien_a_couper';
      return eclaircie === undefined || (coupe.eclaircie !== undefined && intensitePermise(eclaircie.taux, p)) ? null : 'eclaircie_impossible';
    }

    // D-0403 P2 : le volume et la grosseur des arbres se jugeront le mois venu.
    const eclairciePrevisible = ({ coupe, eclaircie }: VendreUneCoupe | LivrerUneCoupe, rang: number): boolean =>
      coupe === 'entretien' && lire<EtatDeLaForet>('croissance').unites[rang].peuplement.traitement === 'regulier' && intensitePermise(eclaircie!.taux, p);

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
        // Le risque d'une coupe sans autorisation serait pour le propriétaire.
        if (!estAMoi && (contrat === null || commande.sansAutorisation)) return 'pas_a_vous';
        if (!joueurPeutVendreLuiMeme(estAMoi && forets.gestion.confiee !== null)) return 'foret_confiee';
        const cause = refusDeCouper(commande);
        if (cause !== null) return cause;
        const foret = lire<EtatDeLaForet>('croissance').unites[unite];
        const coupe = coupeDuJoueur(commande.coupe, foret, monde(), p, commande.eclaircie)!;
        const depasse = contrat !== null && !commande.auDelaDuVolume && gestion.depasserait(contrat, gestion.volumeDeLaCoupeM3(coupe, foret), { lire });
        return depasse ? 'volume_de_gestion_depasse' : null;
      }
      case 'livrer_une_coupe': {
        if (!estAMoi) return 'pas_a_vous';
        if (!joueurPeutLivrerSaScierie(forets.gestion.confiee !== null, forets.gestion.confiee?.finLe != null)) return 'foret_confiee';
        const cause = refusDeCouper(commande);
        if (cause !== null) return cause;
        const scierie = scieriesDuJoueur(lire, monde()).find((s) => s.rang === commande.scierie);
        if (scierie === undefined) return 'scierie_a_choisir';
        if (estSaisie(lire, scierie.id)) return 'scierie_saisie';
        const foret = lire<EtatDeLaForet>('croissance').unites[unite];
        const composants = boisDeLaCoupe(coupeDuJoueur(commande.coupe, foret, monde(), p, commande.eclaircie)!, foret, monde());
        return peutToutScier(scierie, { composants }, monde()) ? null : 'bois_inadapte';
      }
      // Le reste se vérifie le mois venu : d'ici là, la forêt aura poussé et le chantier en cours sera fini.
      case 'programmer_une_coupe': {
        const { demande, mois } = commande;
        if (!estAMoi && (contrat === null || demande.type === 'livrer_une_coupe')) return 'pas_a_vous';
        if (!joueurPeutVendreLuiMeme(estAMoi && forets.gestion.confiee !== null)) return 'foret_confiee';
        if (forets.saisies.includes(unite)) return 'foret_saisie';
        if (foretEnVente) return 'foret_en_vente';
        if (!sePeutCouper(monde(), unite)) return 'inexploitable';
        if (demande.coupe === 'finale' && coupeDuJoueur('finale', lire<EtatDeLaForet>('croissance').unites[unite], monde(), p) === null) return 'rien_a_couper';
        if (demande.eclaircie !== undefined && !eclairciePrevisible(demande, unite)) return 'eclaircie_impossible';
        if (demande.type === 'livrer_une_coupe' && !scieriesDuJoueur(lire, monde()).some((s) => s.rang === demande.scierie)) return 'scierie_a_choisir';
        return refusDuMois(mois, jour);
      }
      case 'deprogrammer_la_coupe':
        return coupeProgrammee(forets, unite) === null ? 'pas_au_calendrier' : null;
      case 'automatiser_les_coupes':
        if (!estAMoi) return 'pas_a_vous';
        return commande.active && plan.enVigueur(forets, jour) === null ? 'pas_de_plan' : null;
      case 'rattacher_la_foret':
        if (!estAMoi) return 'pas_a_vous';
        return commande.scierie === null || scieriesDuJoueur(lire, monde()).some((s) => s.rang === commande.scierie) ? null : 'scierie_a_choisir';
      // Comme pour un bot : une coupe en cours se finit avant que la forêt change de main.
      case 'vendre_la_foret':
        if (!estAMoi) return 'pas_a_vous';
        if (forets.saisies.includes(unite)) return 'foret_saisie';
        if (foretEnVente) return 'foret_en_vente';
        if ([...lots, ...retires].some((l) => l.unite === unite)) return 'deja_en_vente';
        return enChantier() ? 'chantier_en_cours' : null;
      case 'garder_la_foret':
        if (!estAMoi) return 'pas_a_vous';
        if (forets.promesses.some((v) => v.unite === unite)) return 'vente_de_foret_promise';
        return foretEnVente && !forets.saisies.includes(unite) ? null : 'foret_pas_en_vente';
      // Une coupe en vente ou en chantier a été préparée pour la forêt d'aujourd'hui.
      case 'changer_de_traitement':
        if (!estAMoi) return 'pas_a_vous';
        if (forets.saisies.includes(unite)) return 'foret_saisie';
        if (foretEnVente) return 'foret_en_vente';
        if (lots.some((l) => l.unite === unite)) return 'deja_en_vente';
        if (enChantier()) return 'chantier_en_cours';
        return autreTraitement(lire<EtatDeLaForet>('croissance').unites[unite]) === commande.vers ? null : 'traitement_impossible';
      case 'regler_le_jardinage':
        if (!estAMoi) return 'pas_a_vous';
        if (lire<EtatDeLaForet>('croissance').unites[unite].peuplement.traitement !== 'irregulier') return 'traitement_impossible';
        return reglageDuJardinagePermis(commande.reglage, p) ? null : 'rythme_impossible';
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
      case 'debroussailler_une_foret':
        if (!estAMoi) return 'pas_a_vous';
        if (forets.saisies.includes(unite)) return 'foret_saisie';
        if (forets.debroussaillees.some((d) => d.unite === unite)) return 'deja_debroussaillee';
        return debroussaillement.coutDuPremierPassage(unite) > disponible(lire) ? 'tresorerie_insuffisante' : null;
      case 'arreter_le_debroussaillement':
        if (!estAMoi) return 'pas_a_vous';
        return forets.debroussaillees.some((d) => d.unite === unite && !d.arretee) ? null : 'pas_debroussaillee';
      case 'certifier_la_foret':
        if (!estAMoi) return 'pas_a_vous';
        if (forets.saisies.includes(unite)) return 'foret_saisie';
        if (forets.certifications.some((c) => c.unite === unite)) return 'deja_certifiee';
        return certifications.coutParAn(unite) > disponible(lire) ? 'tresorerie_insuffisante' : null;
      case 'arreter_la_certification':
        if (!estAMoi) return 'pas_a_vous';
        return forets.certifications.some((c) => c.unite === unite && !c.arretee) ? null : 'pas_certifiee';
      case 'prendre_en_gestion':
        return offreDeGestionSur(monde(), forets, unite) === null ? 'pas_a_gerer' : null;
      case 'rendre_la_gestion':
        if (contrat === null) return 'pas_en_gestion';
        return contrat.finLe === null ? null : 'preavis_deja_donne';
      case 'confier_la_gestion':
        if (!estAMoi) return 'pas_a_vous';
        if (forets.gestion.confiee !== null) return 'deja_confiee';
        return gestion.trouveUnGestionnaire(commande.taux) ? null : 'gestionnaire_introuvable';
      case 'reprendre_la_gestion':
        if (!estAMoi) return 'pas_a_vous';
        if (forets.gestion.confiee === null) return 'pas_confiee';
        return forets.gestion.confiee.finLe === null ? null : 'preavis_deja_donne';
      case 'faire_un_plan':
      case 'modifier_le_plan':
        return estAMoi ? plan.refusDUnPlan(commande, disponible(lire), jour, forets) : 'pas_a_vous';
      case 'former_une_serie':
        return series.refusDeFormer([unite, ...commande.avec], lire);
      case 'defaire_la_serie':
        return serieDe(forets, unite) === null ? 'pas_en_serie' : null;
      case 'ordonner_a_la_serie': {
        const serie = serieDe(forets, unite);
        return serie === null ? 'pas_en_serie' : series.refusDOrdonner(serie, commande, disponible(lire), jour, lire);
      }
      case 'reunir_des_forets':
      case 'decouper_la_foret':
        return refusDeRedessiner(commande, jour, lire) ?? plan.refusDUnAvenant(disponible(lire), jour, forets);
      case 'retirer_la_coupe':
        if (!estAMoi && contrat === null) return 'pas_a_vous';
        return lots.some((l) => l.unite === unite) ? null : 'pas_en_vente';
    }
  }

  const refusDeRedessiner = (commande: CommandeDeRedessin, jour: number, lire: LireModule): RefusDeForet | null =>
    (commande.type === 'reunir_des_forets' ? redessin.refusDeReunir([commande.unite, ...commande.avec], jour, lire) : redessin.refusDeDecouper(commande, jour, lire));

  return { disponible, refus, refusDeRedessiner, series, redessin, plan };
}
