// Module « parc_des_scieries » : l'âge des lignes, les enchères, et les scieries qui ferment
// (D-0314 P6, D-0315, D-0316, D-0317). Seul le joueur enchérit (D-0317 P6).

import type { Centimes } from '../argent/argent';
import { departSansRepreneur, issueDesEncheresApresDepart, ligneEnFinDeVie, margeMoyenne, margesPasseesDeDepart, racheterOuFermer, type LigneDeScierie } from '../bots/vie-des-scieries';
import { ageDeDepartDuSite, ageDeDepartDUneLigne, type TrancheDAge } from '../economie/actifs';
import { mensualite } from '../economie/dette';
import { encheresDUneScierieSaisie } from '../economie/encheres';
import { laBanque } from '../economie/preteurs';
import { creerHasard, deriverGraine, tirerEntier } from '../hasard/hasard';
import { NOMBRE_DE_MOTS_32 } from '../hasard/mots32';
import type { CommandeDatee, ContexteDePas, ModuleDuNoyau, Ordre } from '../ordonnanceur/ordonnanceur';
import { lireNombre, lireTable, lireValeur, type Parametres } from '../parametres';
import { creerChangementDeLigne } from './changement-de-ligne';
import type { EtatDesEmprunts } from './emprunts';
import { estSonAnniversaire, MODULE_DE_LA_SCIERIE, MODULE_DU_PARC, scierieActuelle, scierieNommee, scieriesDuJoueur, scieriesOuvertes, type EnchereDeScierie, type EtatDuParc, type LigneInstallee, type MargesDUneAnnee } from './exploitants';
import type { Monde, Scierie } from './monde';
import { annoncer, EXTERIEUR, payer, uniformePour } from './ordres';
import type { EtatDesScieries } from './sciage';
import type { CommandeDeScierie, creerVerificationDesScieries, OffreAuxEncheres, RemplacementDeLigne } from './scierie-du-joueur';
import { creerValeurDesScieries } from './valeur-des-scieries';

const JOURS_PAR_AN = 365; // constante : année de jeu, D-0183
const JOURS_PAR_SEMAINE = 7; // constante : calendrier
const MOIS_PAR_AN = 12; // constante : calendrier

export function creerParcDesScieries(monde: () => Monde, p: Parametres, refus: ReturnType<typeof creerVerificationDesScieries>): ModuleDuNoyau {
  const valeurs = creerValeurDesScieries(p);
  const changement = creerChangementDeLigne(p);
  const chances = lireTable(p, 'chance_depart_sans_repreneur') as Record<LigneDeScierie, number>;
  const ages = lireValeur(p, 'age_lignes_scierie_ans') as Record<LigneDeScierie, TrancheDAge[]>;
  const dureeDesEncheres = lireNombre(p, 'duree_encheres_semaines') * JOURS_PAR_SEMAINE;
  const decoteOccasion = lireNombre(p, 'decote_occasion');
  const banque = laBanque(p);
  const anneesDeJugement = lireNombre(p, 'annees_jugement_fin_de_vie');
  const agesDesSites = lireValeur(p, 'age_site_scierie_ans') as Record<LigneDeScierie, TrancheDAge[]>;
  const ecartDesMarges = lireNombre(p, 'ecart_marges_passees');

  // D-0315 P1, D-0320 P8 : jour de mise en service de la ligne, et jour où le site a été bâti.
  function datesDeDepart({ id, ligne }: Scierie, jourDeDepart: number, graine: number): { ligne: number; site: number } {
    const uniforme = (tirage: string) => tirerEntier(creerHasard(deriverGraine(graine, `${tirage}:${id}`, 0)), 0, NOMBRE_DE_MOTS_32 - 1).valeur / NOMBRE_DE_MOTS_32;
    const age = ageDeDepartDUneLigne(ages[ligne], uniforme('tranche_d_age'), uniforme('age_de_la_ligne'));
    const ageDuSite = ageDeDepartDuSite(agesDesSites[ligne], uniforme('tranche_d_age_du_site'), uniforme('age_du_site'), age);
    return { ligne: jourDeDepart - Math.round(age * JOURS_PAR_AN), site: jourDeDepart - Math.round(ageDuSite * JOURS_PAR_AN) };
  }

  // D-0320 P2 : tirées autour de ce que l'année des bots seuls lui a laissé.
  function margesDAvantLaPartie(scierie: Scierie, { jourDeJeu, lire, graine }: ContexteDePas): MargesDUneAnnee[] {
    const avantChargesFixes = lire<EtatDesScieries>('scierie').margeDeLaPremiereAnnee[scierie.rang] ?? 0;
    const marge = avantChargesFixes - valeurs.chargesFixesDuMois(scierie, jourDeJeu, lire) * MOIS_PAR_AN;
    const tirages = Array.from({ length: anneesDeJugement }, (_, annee) =>
      tirerEntier(creerHasard(deriverGraine(graine, `marge_passee:${scierie.id}`, annee)), 0, NOMBRE_DE_MOTS_32 - 1).valeur / NOMBRE_DE_MOTS_32);
    return margesPasseesDeDepart(marge, tirages, ecartDesMarges).map((tiree) => ({ marge: tiree, avantChargesFixes: tiree + avantChargesFixes - marge }));
  }

  // ---------------------------------------------------------------- la vie des scieries bots

  const fermer = (etat: EtatDuParc, { id, rang }: Scierie, contexte: ContexteDePas): EtatDuParc => {
    annoncer(contexte, { unite: null, scierie: rang, nom: 'scierie_fermee' });
    return { ...etat, fermees: [...etat.fermees, { scierie: id, jour: contexte.jourDeJeu }] };
  };

  function ouvrirUneEnchere(etat: EtatDuParc, { id, rang }: Scierie, motif: EnchereDeScierie['motif'], contexte: ContexteDePas): EtatDuParc {
    annoncer(contexte, { unite: null, scierie: rang, nom: motif === 'saisie' ? 'scierie_saisie' : 'scierie_aux_encheres' });
    return { ...etat, encheres: [...etat.encheres, { scierie: id, motif, clotureLe: contexte.jourDeJeu + dureeDesEncheres, offreDuJoueur: null }] };
  }

  // D-0316 P3 a, D-0317 P1. Ventes et bois scié sont ceux que l'âge de la ligne a permis ; une ligne
  // neuve scierait plus, avec la même marge par m³.
  function deciderDeLaLigne(etat: EtatDuParc, scierie: Scierie, contexte: ContexteDePas): EtatDuParc {
    const { jourDeJeu: jour, lire } = contexte;
    // Une ligne qui n'a pas dépassé sa durée d'amortissement n'est pas usée.
    if (valeurs.age(scierie, jour, lire) <= valeurs.dureeDAmortissement) return etat;
    const annees = [...etat.margesPassees![scierie.rang], ...(lire<EtatDesScieries>('scierie').annees[scierie.rang] ?? [])];
    if (!ligneEnFinDeVie(annees.map((a) => a.marge), anneesDeJugement)) return etat;
    const avantCharges = margeMoyenne(annees.map((a) => a.avantChargesFixes), anneesDeJugement)!;
    const attendue = Math.round(avantCharges / valeurs.partDeCadence(scierie, jour, lire)) - (scierie.entretienMensuel + scierie.entretienMensuelDesSechoirs + scierie.salairesMensuels) * MOIS_PAR_AN;
    const taux = lire<EtatDesEmprunts>('emprunts').tauxAnnuel + banque.ecart_taux;
    const parMois = mensualite(valeurs.prixDesLignesNeuves(scierie), taux, valeurs.dureeDAmortissement);
    if (racheterOuFermer(attendue, parMois * MOIS_PAR_AN) === 'fermer') return fermer(etat, scierie, contexte);
    const neuve: LigneInstallee = { enServiceLe: jour, rachat: { mensualite: parMois, jusquAu: jour + valeurs.dureeDAmortissement * JOURS_PAR_AN } };
    return installer(etat, scierie, neuve);
  }

  // Les séchoirs gardent leur âge.
  const installer = (etat: EtatDuParc, { rang: installee, ligne }: Scierie, neuve: LigneInstallee): EtatDuParc =>
    ({ ...etat, lignes: etat.lignes.map((ancienne, rang) => (rang === installee ? { taille: ligne, ...neuve, sechoirsLe: ancienne.sechoirsLe ?? ancienne.enServiceLe } : ancienne)) });

  // U-0070 : le joueur paie sa ligne neuve en entier, avec un prêt s'il le veut. De la même taille, elle
  // tourne le jour même, comme chez un bot (D-0364 P1).
  function remplacerLaLigne(etat: EtatDuParc, { scierie: rang, ligne, pret }: RemplacementDeLigne, contexte: ContexteDePas): EtatDuParc {
    const scierie = scierieActuelle(contexte.lire, monde(), rang);
    const montant = changement.prix(scierie, ligne);
    if (pret !== null) contexte.ordonner('emprunts', { type: 'signer', pret });
    payer(contexte, { de: monde().joueur, vers: EXTERIEUR, montant, motif: { poste: 'achat_de_ligne' } });
    annoncer(contexte, { unite: null, scierie: rang, nom: ligne === scierie.ligne ? 'ligne_remplacee' : 'ligne_commandee', montant });
    if (ligne === scierie.ligne) return installer(etat, scierie, { enServiceLe: contexte.jourDeJeu, rachat: null });
    const chantier = changement.ouvrirLeChantier(scierie, ligne, contexte);
    return { ...etat, lignes: etat.lignes.map((l, i) => (i === rang ? { ...l, chantier } : l)) };
  }

  // D-0364 P3.
  function suivreLesChantiers(etat: EtatDuParc, contexte: ContexteDePas): EtatDuParc {
    return monde().scieries.reduce((suivant, { rang }) => {
      const { chantier } = suivant.lignes[rang];
      if (chantier === undefined) return suivant;
      if (contexte.jourDeJeu === chantier.finDuDelaiLe + 1) annoncer(contexte, { unite: null, scierie: rang, nom: 'scierie_a_l_arret' });
      if (contexte.jourDeJeu < chantier.enServiceLe) return suivant;
      annoncer(contexte, { unite: null, scierie: rang, nom: 'ligne_en_service' });
      return installer(suivant, monde().avecLaLigne(monde().scieries[rang], chantier.ligne), { enServiceLe: chantier.enServiceLe, rachat: null });
    }, etat);
  }

  // D-0320 P2 : chaque scierie à sa date. La première année, celle des bots seuls, ne juge personne.
  function jugerLesScieries(etat: EtatDuParc, contexte: ContexteDePas): EtatDuParc {
    const { jourDeJeu: jour, lire } = contexte;
    if (jour < JOURS_PAR_AN) return etat;
    const duJoueur = scieriesDuJoueur(lire, monde());
    const enVente = new Set(etat.encheres.map((e) => e.scierie));
    // Celle que le joueur d'un scénario reprendra doit tourner encore à l'ouverture.
    const { scenario } = monde();
    const promise = scenario?.nom === 'scolytes' && jour < scenario.ouvertureLe ? scenario.scierie.rang : null;
    let suivant = etat;
    for (const scierie of scieriesOuvertes(lire, monde()).filter((s) => estSonAnniversaire(lire, s, jour) && !duJoueur.includes(s) && !enVente.has(s.id) && s.rang !== promise)) {
      suivant = deciderDeLaLigne(suivant, scierie, contexte);
      if (suivant.fermees.some((f) => f.scierie === scierie.id)) continue;
      if (departSansRepreneur(scierie.ligne, uniformePour(contexte, `depart:${scierie.id}`), chances)) suivant = ouvrirUneEnchere(suivant, scierie, 'depart_sans_repreneur', contexte);
    }
    return suivant;
  }

  // ---------------------------------------------------------------- clôture des enchères

  // La scierie change de main avec le bois de son parc (D-0315 P3).
  const cederLeParc = ({ rang }: Scierie, vers: string, contexte: ContexteDePas) => contexte.ordonner('stocks', { type: 'ceder_le_parc', scierie: rang, vers });

  // La banque se paie sur le prix ; son ancien exploitant la fait tourner pour l'acheteur d'occasion.
  function vendreLaScierieSaisie(scierie: Scierie, contexte: ContexteDePas): void {
    const { joueur } = monde();
    const { prix } = encheresDUneScierieSaisie([], valeurs.comptable(scierie, contexte.jourDeJeu, contexte.lire), decoteOccasion, 0);
    cederLeParc(scierie, scierie.id, contexte);
    contexte.ordonner(MODULE_DE_LA_SCIERIE, { type: 'ceder', scierie: scierie.id });
    annoncer(contexte, { unite: null, scierie: scierie.rang, nom: 'scierie_saisie_vendue', montant: prix });
    payer(contexte, { de: EXTERIEUR, vers: joueur, montant: prix, motif: { poste: 'vente_de_scierie' } });
    contexte.ordonner('emprunts', { type: 'encaisser', montant: prix });
  }

  // Le joueur a pu dépenser son argent depuis son offre.
  function offreTenable({ offreDuJoueur: offre }: EnchereDeScierie, scierie: Scierie, contexte: ContexteDePas): Omit<CommandeDeScierie, 'type'> | null {
    if (offre === null) return null;
    const demande = { ...offre, scierie: scierie.rang };
    if (refus({ type: 'encherir_pour_une_scierie', ...demande }, contexte.jourDeJeu, contexte.lire) === null) return demande;
    annoncer(contexte, { unite: null, scierie: scierie.rang, nom: 'signature_impossible' });
    return null;
  }

  function clore(etat: EtatDuParc, enchere: EnchereDeScierie, contexte: ContexteDePas): EtatDuParc {
    const scierie = scierieNommee(contexte.lire, monde(), enchere.scierie);
    const offre = offreTenable(enchere, scierie, contexte);
    const suivant = { ...etat, encheres: etat.encheres.filter((e) => e !== enchere) };
    if (enchere.motif === 'saisie') {
      vendreLaScierieSaisie(scierie, contexte);
      return suivant;
    }
    const issue = issueDesEncheresApresDepart(offre === null ? 0 : 1);
    if (offre === null || issue === 'fermeture') return fermer(suivant, scierie, contexte);
    contexte.ordonner(MODULE_DE_LA_SCIERIE, { type: 'acheter', achat: offre });
    cederLeParc(scierie, monde().joueur, contexte);
    return suivant;
  }

  return {
    nom: MODULE_DU_PARC,
    rythme: 'jour',
    // Avant que les bots décident : une scierie fermée ce matin n'achète plus.
    etape: 'bots',
    etatInitial(jourDeDepart, graine): EtatDuParc {
      const dates = monde().scieries.map((s) => datesDeDepart(s, jourDeDepart, graine));
      return { lignes: dates.map((d) => ({ enServiceLe: d.ligne, rachat: null })), sitesBatisLe: dates.map((d) => d.site), margesPassees: null, fermees: [], encheres: [] };
    },
    agir(precedent, contexte) {
      const recu = precedent as EtatDuParc;
      const connues = recu.margesPassees !== null || contexte.jourDeJeu < JOURS_PAR_AN;
      const etat = suivreLesChantiers(connues ? recu : { ...recu, margesPassees: monde().scieries.map((s) => margesDAvantLaPartie(s, contexte)) }, contexte);
      const finies = etat.encheres.filter((e) => e.clotureLe <= contexte.jourDeJeu);
      return jugerLesScieries(finies.reduce((suivant, enchere) => clore(suivant, enchere, contexte), etat), contexte);
    },
    // Le contenu a été lu à la réception (lireCommandeDeScierie). La dernière offre remplace la précédente.
    appliquerCommande(recu, commande: CommandeDatee, contexte) {
      const etat = recu as EtatDuParc;
      const demande = commande as unknown as OffreAuxEncheres | RemplacementDeLigne;
      if (refus(demande, contexte.jourDeJeu, contexte.lire) !== null) {
        annoncer(contexte, { unite: null, scierie: demande.scierie, nom: 'commande_sans_effet' });
        return etat;
      }
      if (demande.type === 'remplacer_la_ligne') return remplacerLaLigne(etat, demande, contexte);
      const { scierie: rang, prix, pret, credit, scieurDeDepart } = demande;
      const { id } = monde().scieries[rang];
      annoncer(contexte, { unite: null, scierie: rang, nom: 'enchere_deposee', montant: prix });
      return { ...etat, encheres: etat.encheres.map((e) => (e.scierie === id ? { ...e, offreDuJoueur: { prix, pret, credit, scieurDeDepart } } : e)) };
    },
    // Reçu des emprunts, quand la banque saisit.
    executerOrdre: (etat, ordre: Ordre, contexte) => ouvrirUneEnchere(etat as EtatDuParc, ordre.scierie as Scierie, 'saisie', contexte),
  };
}
