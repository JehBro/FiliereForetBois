// Module « parc_des_scieries » : l'âge des lignes, les enchères, et les scieries qui ferment
// (D-0314 P6, D-0315, D-0316, D-0317). Seul le joueur enchérit (D-0317 P6).

import type { Centimes } from '../argent/argent';
import { departSansRepreneur, issueDesEncheresApresDepart, ligneEnFinDeVie, margeMoyenne, racheterOuFermer, type LigneDeScierie } from '../bots/vie-des-scieries';
import { ageDeDepartDUneLigne, type TrancheDAge } from '../economie/actifs';
import { mensualite } from '../economie/dette';
import { encheresDUneScierieSaisie } from '../economie/encheres';
import { laBanque } from '../economie/preteurs';
import { creerHasard, deriverGraine, tirerEntier } from '../hasard/hasard';
import { NOMBRE_DE_MOTS_32 } from '../hasard/mots32';
import type { CommandeDatee, ContexteDePas, ModuleDuNoyau, Ordre } from '../ordonnanceur/ordonnanceur';
import { lireNombre, lireTable, lireValeur, type Parametres } from '../parametres';
import { estPremierJourDeLAnnee } from '../temps/calendrier';
import type { EtatDesEmprunts } from './emprunts';
import { MODULE_DE_LA_SCIERIE, MODULE_DU_PARC, scierieDuJoueur, scieriesOuvertes, type EnchereDeScierie, type EtatDuParc, type LigneInstallee } from './exploitants';
import type { Monde, Scierie } from './monde';
import { annoncer, EXTERIEUR, payer, uniformePour } from './ordres';
import type { EtatDesScieries } from './sciage';
import type { CommandeDeScierie, creerVerificationDesScieries, OffreAuxEncheres } from './scierie-du-joueur';
import { creerValeurDesScieries } from './valeur-des-scieries';

const JOURS_PAR_AN = 365; // constante : année de jeu, D-0183
const JOURS_PAR_SEMAINE = 7; // constante : calendrier
const MOIS_PAR_AN = 12; // constante : calendrier

export function creerParcDesScieries(monde: () => Monde, p: Parametres, refus: ReturnType<typeof creerVerificationDesScieries>): ModuleDuNoyau {
  const valeurs = creerValeurDesScieries(p);
  const chances = lireTable(p, 'chance_depart_sans_repreneur') as Record<LigneDeScierie, number>;
  const ages = lireValeur(p, 'age_lignes_scierie_ans') as Record<LigneDeScierie, TrancheDAge[]>;
  const dureeDesEncheres = lireNombre(p, 'duree_encheres_semaines') * JOURS_PAR_SEMAINE;
  const decoteOccasion = lireNombre(p, 'decote_occasion');
  const banque = laBanque(p);
  const anneesDeJugement = lireNombre(p, 'annees_jugement_fin_de_vie');

  function ligneDeDepart({ id, ligne }: Scierie, jourDeDepart: number, graine: number): LigneInstallee {
    const uniforme = (tirage: string) => tirerEntier(creerHasard(deriverGraine(graine, `${tirage}:${id}`, 0)), 0, NOMBRE_DE_MOTS_32 - 1).valeur / NOMBRE_DE_MOTS_32;
    const age = ageDeDepartDUneLigne(ages[ligne], uniforme('tranche_d_age'), uniforme('age_de_la_ligne'));
    return { enServiceLe: jourDeDepart - Math.round(age * JOURS_PAR_AN), rachat: null };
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
    const annees = lire<EtatDesScieries>('scierie').annees[scierie.rang] ?? [];
    if (!ligneEnFinDeVie(annees.map((a) => a.marge), anneesDeJugement)) return etat;
    const avantCharges = margeMoyenne(annees.map((a) => a.avantChargesFixes), anneesDeJugement)!;
    const attendue = Math.round(avantCharges / valeurs.partDeCadence(scierie, jour, lire)) - (scierie.entretienMensuel + scierie.salairesMensuels) * MOIS_PAR_AN;
    const taux = lire<EtatDesEmprunts>('emprunts').tauxAnnuel + banque.ecart_taux;
    const parMois = mensualite(valeurs.prixDesLignesNeuves(scierie), taux, valeurs.dureeDAmortissement);
    if (racheterOuFermer(attendue, parMois * MOIS_PAR_AN) === 'fermer') return fermer(etat, scierie, contexte);
    const neuve: LigneInstallee = { enServiceLe: jour, rachat: { mensualite: parMois, jusquAu: jour + valeurs.dureeDAmortissement * JOURS_PAR_AN } };
    return { ...etat, lignes: etat.lignes.map((l, rang) => (rang === scierie.rang ? neuve : l)) };
  }

  function bilanDeLAnnee(etat: EtatDuParc, contexte: ContexteDePas): EtatDuParc {
    const { jourDeJeu: jour, lire } = contexte;
    if (!estPremierJourDeLAnnee(jour) || jour < JOURS_PAR_AN) return etat;
    const duJoueur = scierieDuJoueur(lire, monde())?.id;
    const enVente = new Set(etat.encheres.map((e) => e.scierie));
    let suivant = etat;
    for (const scierie of scieriesOuvertes(lire, monde()).filter((s) => s.id !== duJoueur && !enVente.has(s.id))) {
      suivant = deciderDeLaLigne(suivant, scierie, contexte);
      if (suivant.fermees.some((f) => f.scierie === scierie.id)) continue;
      if (departSansRepreneur(scierie.ligne, uniformePour(contexte, `depart:${scierie.id}`), chances)) suivant = ouvrirUneEnchere(suivant, scierie, 'depart_sans_repreneur', contexte);
    }
    return suivant;
  }

  // ---------------------------------------------------------------- clôture des enchères

  // La scierie change de main avec le bois de son parc (D-0315 P3).
  const cederLeParc = (de: string, vers: string, contexte: ContexteDePas) => contexte.ordonner('stocks', { type: 'ceder_le_parc', de, vers });

  // La banque se paie sur le prix ; son ancien exploitant la fait tourner pour l'acheteur d'occasion.
  function vendreLaScierieSaisie(scierie: Scierie, contexte: ContexteDePas): void {
    const { joueur } = monde();
    const { prix } = encheresDUneScierieSaisie([], valeurs.comptable(scierie, contexte.jourDeJeu, contexte.lire), decoteOccasion, 0);
    cederLeParc(joueur, scierie.id, contexte);
    contexte.ordonner(MODULE_DE_LA_SCIERIE, { type: 'ceder' });
    annoncer(contexte, { unite: null, scierie: scierie.rang, nom: 'scierie_saisie_vendue', montant: prix });
    payer(contexte, { de: EXTERIEUR, vers: joueur, montant: prix, motif: { poste: 'vente_de_scierie' } });
    contexte.ordonner('emprunts', { type: 'encaisser', montant: prix });
  }

  // Le joueur a pu dépenser son argent, ou acheter une autre scierie, depuis son offre.
  function offreTenable({ offreDuJoueur: offre }: EnchereDeScierie, scierie: Scierie, contexte: ContexteDePas): Omit<CommandeDeScierie, 'type'> | null {
    if (offre === null) return null;
    const demande = { ...offre, scierie: scierie.rang };
    if (refus({ type: 'encherir_pour_une_scierie', ...demande }, contexte.jourDeJeu, contexte.lire) === null) return demande;
    annoncer(contexte, { unite: null, scierie: scierie.rang, nom: 'signature_impossible' });
    return null;
  }

  function clore(etat: EtatDuParc, enchere: EnchereDeScierie, contexte: ContexteDePas): EtatDuParc {
    const scierie = monde().scieries.find((s) => s.id === enchere.scierie)!;
    const offre = offreTenable(enchere, scierie, contexte);
    const suivant = { ...etat, encheres: etat.encheres.filter((e) => e !== enchere) };
    if (enchere.motif === 'saisie') {
      vendreLaScierieSaisie(scierie, contexte);
      return suivant;
    }
    const issue = issueDesEncheresApresDepart(offre === null ? 0 : 1);
    if (offre === null || issue === 'fermeture') return fermer(suivant, scierie, contexte);
    contexte.ordonner(MODULE_DE_LA_SCIERIE, { type: 'acheter', achat: offre });
    cederLeParc(scierie.id, monde().joueur, contexte);
    return suivant;
  }

  return {
    nom: MODULE_DU_PARC,
    rythme: 'jour',
    // Avant que les bots décident : une scierie fermée ce matin n'achète plus.
    etape: 'bots',
    // La loi d'âge des bâtiments n'a pas de valeur : ils ont l'âge de la première ligne (R-39).
    etatInitial(jourDeDepart, graine): EtatDuParc {
      const lignes = monde().scieries.map((s) => ligneDeDepart(s, jourDeDepart, graine));
      return { lignes, sitesBatisLe: lignes.map((l) => l.enServiceLe), fermees: [], encheres: [] };
    },
    agir(etat, contexte) {
      const finies = (etat as EtatDuParc).encheres.filter((e) => e.clotureLe <= contexte.jourDeJeu);
      return bilanDeLAnnee(finies.reduce((suivant, enchere) => clore(suivant, enchere, contexte), etat as EtatDuParc), contexte);
    },
    // Le contenu a été lu à la réception (lireCommandeDeScierie). La dernière offre remplace la précédente.
    appliquerCommande(recu, commande: CommandeDatee, contexte) {
      const etat = recu as EtatDuParc;
      const { scierie: rang, prix, pret, credit, scieurDeDepart, type } = commande as unknown as OffreAuxEncheres;
      if (refus({ type, scierie: rang, prix, pret, credit, scieurDeDepart }, contexte.jourDeJeu, contexte.lire) !== null) {
        annoncer(contexte, { unite: null, scierie: rang, nom: 'commande_sans_effet' });
        return etat;
      }
      const { id } = monde().scieries[rang];
      annoncer(contexte, { unite: null, scierie: rang, nom: 'enchere_deposee', montant: prix });
      return { ...etat, encheres: etat.encheres.map((e) => (e.scierie === id ? { ...e, offreDuJoueur: { prix, pret, credit, scieurDeDepart } } : e)) };
    },
    // Reçu des emprunts, quand la banque saisit.
    executerOrdre: (etat, ordre: Ordre, contexte) => ouvrirUneEnchere(etat as EtatDuParc, ordre.scierie as Scierie, 'saisie', contexte),
  };
}
