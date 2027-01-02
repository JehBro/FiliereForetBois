// Module « forets » : qui possède quoi, les forêts à vendre, les achats du joueur et ses
// expertises.
//
// U-0036, D-0163 J1, D-0224, D-0273, D-0302 à D-0304. Pas encore construits, donc absents
// d'ici : les ventes d'A4 pour rendement insuffisant, le réinvestissement des bots intégrés
// (D-0225, R-36).

import type { Centimes } from '../argent/argent';
import { vendSurEvenementDeVie, type ArchetypeProprietaire } from '../bots/marche-des-forets';
import { tientSaContreProposition } from '../bots/gre-a-gre';
import { repondre, type Reponse } from '../bots/moule';
import { meilleureOffre } from '../economie/encheres';
import type { EtatDeLaForet } from '../foret/module-croissance';
import { annonceRetiree, droitsDePriorite, titulaireTireAuSort, type TitulaireDePriorite } from '../marche/forets';
import type { CommandeDatee, ContexteDePas, ModuleDuNoyau, Ordre } from '../ordonnanceur/ordonnanceur';
import { lireListe, lireNombre, type Parametres } from '../parametres';
import { estPremierJourDeLAnnee, estPremierJourDuMois } from '../temps/calendrier';
import { avecLaCoupe, calendrierDuJoueur, retirerLaCoupe, sansLaForet } from './calendrier-de-coupes';
import { creerAssurances } from './assurances-des-forets';
import { creerDebroussaillement } from './debroussaillement-des-forets';
import { creerVerification, type CommandeDeForet } from './commandes-de-foret';
import { coupeDuJoueur } from './coupes-du-joueur';
import { creerAchatsDesBots } from './achats-de-forets-des-bots';
import { creerCertifications } from './certifications-des-forets';
import { creerExpertises } from './expertises';
import { contratDeGestionSur, creerGestionPourAutrui, offreDeGestionSur } from './gestion-pour-autrui';
import type { EtatDuMarche } from './marche-du-bois';
import { resumerLesVieillesAnnees } from './journal-du-joueur';
import { creerMiseEnVente } from './mise-en-vente';
import type { Monde } from './monde';
import { caractere, erreurDEstimation, EXTERIEUR, payer, payerPlusTard, tresorerie, uniformePour } from './ordres';
import { OBJECTIFS_ATTEINTS_PAR, proprietesActuelles, type Annonce, type DegagementADecider, type DossierDAide, type EtatDesForets, type Nouvelle, type PretDemande, type Promesse, type Proprietes } from './proprietes';
import type { EtatDeLExploitation } from './chantiers';
import type { SorteDeCoupe } from './coupes-du-joueur';
import type { CommandeDeRedessin } from './plan-de-gestion';
import { creerPrevisionsDeVentes } from './previsions-de-ventes';
import { creerPropositionsDeCoupes } from './propositions-de-coupes';
import { serieDe, seriesEncoreAuJoueur } from './series-de-forets';
import { creerValeurDesForets } from './valeur-des-forets';

const MOIS_PAR_AN = 12; // constante : calendrier
const JOURS_PAR_AN = 365; // constante : année de jeu, D-0183
const JOURS_PAR_SEMAINE = 7; // constante : calendrier
const M2_PAR_HA = 10_000; // constante : unité de surface

export function creerForets(monde: () => Monde, p: Parametres): ModuleDuNoyau {
  const valeurs = creerValeurDesForets(monde, p);
  const expertises = creerExpertises(p);
  const assurances = creerAssurances(monde, p);
  const debroussaillement = creerDebroussaillement(monde, p);
  const certifications = creerCertifications(monde, p);
  const gestion = creerGestionPourAutrui(monde, p);
  const verification = creerVerification(monde, p, expertises, valeurs);
  const propositions = creerPropositionsDeCoupes(monde, p, verification);
  const prevoirLesVentes = creerPrevisionsDeVentes(monde, p);
  const mettreEnVente = creerMiseEnVente(monde, p);
  const achatsDesBots = creerAchatsDesBots(monde, p, valeurs);
  const dureeDesEncheres = lireNombre(p, 'duree_encheres_semaines') * JOURS_PAR_SEMAINE;
  const anneesDetaillees = lireNombre(p, 'duree_detail_journal_joueur_annees');
  const enJours = (mois: number) => Math.round((mois * JOURS_PAR_AN) / MOIS_PAR_AN);
  const surfaceHa = (unite: number) => monde().unites[unite].surfaceM2 / M2_PAR_HA;

  function noter(etat: EtatDesForets, nouvelle: Nouvelle): EtatDesForets {
    const { nom } = nouvelle;
    const premiere = nom in OBJECTIFS_ATTEINTS_PAR && !etat.reussites.includes(nom);
    return {
      ...etat,
      nouvelles: [...etat.nouvelles, nouvelle],
      reussites: premiere ? [...etat.reussites, nom] : etat.reussites,
    };
  }

  // ---------------------------------------------------------------- mises en vente

  // Une coupe en vente ou en chantier, une vente de la forêt déjà lancée.
  function unitesOccupees(etat: EtatDesForets, contexte: ContexteDePas): Set<number> {
    const { lots, retires } = contexte.lire<EtatDuMarche>('marche');
    const { bois } = contexte.lire<EtatDeLExploitation>('exploitation');
    return new Set([...lots, ...retires, ...bois, ...etat.annonces, ...etat.promesses, ...etat.encheres].map((x) => x.unite));
  }

  // I-0061 §10 : A1 et A2 vendent sur un événement de vie. Le taux est annuel ; il se tire
  // chaque mois pour que les annonces ne tombent pas toutes le 1er janvier.
  function nouvellesAnnonces(etat: EtatDesForets, contexte: ContexteDePas): Annonce[] {
    const { indices } = contexte.lire<EtatDuMarche>('marche');
    const { unites } = contexte.lire<EtatDeLaForet>('croissance');
    const occupees = unitesOccupees(etat, contexte);
    const tauxDuMois = lireNombre(p, 'taux_mutation_annuel') / MOIS_PAR_AN;
    const annonces: Annonce[] = [];
    for (const { id, archetype, unites: siennes } of proprietesActuelles(monde(), etat).proprietaires) {
      if (!vendSurEvenementDeVie(archetype as ArchetypeProprietaire, tauxDuMois, { uniforme: () => uniformePour(contexte, `mutation:${id}`) })) continue;
      // Une coupe en cours se finit avant que la forêt change de main.
      for (const unite of siennes.filter((u) => !occupees.has(u))) {
        const estimation = valeurs.valeurDeLaForet(unites[unite], unite, indices, archetype, erreurDEstimation(p, true, contexte));
        annonces.push({ unite, vendeur: id, depuis: contexte.jourDeJeu, estimation });
      }
    }
    // D-0309 P10, D-0316 P2 : ce que les enchères n'ont pas vendu, la banque le met en vente.
    for (const unite of etat.sansOffre.filter((u) => !occupees.has(u))) {
      const estimation = valeurs.valeurDeLaForet(unites[unite], unite, indices, 'joueur', erreurDEstimation(p, true, contexte));
      annonces.push({ unite, vendeur: monde().joueur, depuis: contexte.jourDeJeu, estimation });
    }
    return annonces;
  }

  // D-0304 P7. Le joueur n'est prévenu que s'il négociait. La banque, elle, attend un acheteur.
  function retirerLesAnciennes(etat: EtatDesForets, jour: number): EtatDesForets {
    const enMois = (depuis: number) => ((jour - depuis) * MOIS_PAR_AN) / JOURS_PAR_AN;
    const retirees = etat.annonces.filter((a) => !etat.saisies.includes(a.unite) && annonceRetiree(enMois(a.depuis), lireNombre(p, 'delai_retrait_annonce_foret_mois')));
    return retirees.reduce((suivant, { unite, vendeur }) =>
      (vendeur === monde().joueur ? retirerLaSienne(suivant, unite, jour) : fermerLAnnonce(suivant, unite, { jour, unite, nom: 'annonce_retiree' })), etat);
  }

  const retirerLaSienne = (etat: EtatDesForets, unite: number, jour: number): EtatDesForets =>
    noter({ ...etat, annonces: etat.annonces.filter((a) => a.unite !== unite) }, { jour, unite, nom: 'foret_retiree_de_la_vente' });

  function fermerLAnnonce(etat: EtatDesForets, unite: number, pourLeJoueur: Nouvelle): EtatDesForets {
    const negociait = etat.negociations.some((n) => n.unite === unite);
    const suivant = { ...etat, annonces: etat.annonces.filter((a) => a.unite !== unite), negociations: etat.negociations.filter((n) => n.unite !== unite) };
    return negociait ? noter(suivant, pourLeJoueur) : suivant;
  }

  // ---------------------------------------------------------------- enchères de la banque

  // D-0316 P2 : une forêt saisie part aux enchères dès que ses coupes en cours sont finies.
  function ouvrirLesEncheres(etat: EtatDesForets, contexte: ContexteDePas): EtatDesForets {
    if (etat.saisies.length === 0) return etat;
    const occupees = unitesOccupees(etat, contexte);
    const nouvelles = etat.saisies.filter((u) => !occupees.has(u) && !etat.sansOffre.includes(u));
    return { ...etat, encheres: [...etat.encheres, ...nouvelles.map((unite) => ({ unite, clotureLe: contexte.jourDeJeu + dureeDesEncheres }))] };
  }

  // L'acte se signe le jour même. Le joueur saisi ne rachète pas sa propre forêt (R-38).
  function cloreLesEncheres(etat: EtatDesForets, contexte: ContexteDePas): EtatDesForets {
    const { jourDeJeu: jour } = contexte;
    let suivant = etat;
    for (const enchere of etat.encheres.filter((e) => e.clotureLe <= jour)) {
      const { unite } = enchere;
      suivant = { ...suivant, encheres: suivant.encheres.filter((e) => e !== enchere) };
      const offre = meilleureOffre(achatsDesBots.offresAuxEncheres(unite, suivant, contexte));
      if (offre === null) {
        suivant = noter({ ...suivant, sansOffre: [...suivant.sansOffre, unite] }, { jour, unite, nom: 'encheres_sans_offre' });
        continue;
      }
      const { acheteur, montant: prix } = offre;
      suivant = { ...suivant, promesses: [...suivant.promesses, { unite, vendeur: monde().joueur, acheteur, prix, frais: valeurs.fraisDeLAcheteur(prix), signatureLe: jour, pret: null, priorite: null }] };
    }
    return suivant;
  }

  // ---------------------------------------------------------------- achat

  // Sous 4 ha, un voisin, la commune ou l'État peut prendre la vente (D-0163 J1, D-0292).
  function prioriteExercee(annonce: Annonce, acheteur: string, prix: Centimes, proprietes: Proprietes, contexte: ContexteDePas): Promesse['priorite'] {
    const voisins = monde().unites[annonce.unite].voisines.map((u) => proprietes.de(u));
    const domaniale = voisins.find((pr) => pr.statut === 'domaniale');
    const candidat: Record<TitulaireDePriorite, string | undefined> = {
      etat: domaniale?.id,
      commune: (voisins.find((pr) => pr.statut === 'communale') ?? proprietes.proprietaires.find((pr) => pr.statut === 'communale'))?.id,
      voisins: voisins.find((pr) => pr.statut === undefined && pr.id !== annonce.vendeur && pr.id !== monde().joueur && pr.id !== acheteur && tresorerie(contexte, monde(), pr.id) >= prix + valeurs.fraisDeLAcheteur(prix))?.id,
    };
    const droits = droitsDePriorite(surfaceHa(annonce.unite), domaniale !== undefined).filter((d) => candidat[d.titulaire] !== undefined);
    if (droits.length === 0 || uniformePour(contexte, `priorite:${annonce.unite}`) >= lireNombre(p, 'probabilite_priorite_petite_foret')) return null;
    const titulaire = titulaireTireAuSort(uniformePour(contexte, `titulaire:${annonce.unite}`), droits.map((d) => d.titulaire));
    const droit = droits.find((d) => d.titulaire === titulaire)!;
    return { acheteur: candidat[titulaire]!, jour: contexte.jourDeJeu + enJours(droit.delaiMois) };
  }

  function promettre(annonce: Annonce, acheteur: string, prix: Centimes, pret: PretDemande | null, etat: EtatDesForets, contexte: ContexteDePas): Promesse {
    const [min, max] = lireListe(p, 'delai_vente_foret_mois');
    const delaiDeVente = contexte.tirerEntierPourObjet(`signature:${annonce.unite}`, enJours(min), enJours(max));
    const jouxteLaDomaniale = monde().unites[annonce.unite].voisines.some((u) => proprietesActuelles(monde(), etat).de(u).statut === 'domaniale');
    // On ne signe pas avant que les titulaires d'un droit aient eu leur délai pour répondre.
    const delaiDesDroits = Math.max(0, ...droitsDePriorite(surfaceHa(annonce.unite), jouxteLaDomaniale).map((d) => enJours(d.delaiMois)));
    return {
      unite: annonce.unite,
      vendeur: annonce.vendeur,
      acheteur,
      prix,
      frais: valeurs.fraisDeLAcheteur(prix),
      signatureLe: contexte.jourDeJeu + Math.max(delaiDeVente, delaiDesDroits),
      pret,
      priorite: prioriteExercee(annonce, acheteur, prix, proprietesActuelles(monde(), etat), contexte),
    };
  }

  // I-0061 §2 : le vendeur accepte, demande plus, ou refuse net ; après un refus ou trop
  // d'échanges, il faut attendre avant de le relancer.
  function negocier(etat: EtatDesForets, { unite, prix: offre, pret }: Extract<CommandeDeForet, { type: 'faire_une_offre' }>, contexte: ContexteDePas): EtatDesForets {
    const { jourDeJeu, graine } = contexte;
    const annonce = etat.annonces.find((a) => a.unite === unite)!;
    const derniere = etat.negociations.find((n) => n.unite === unite);
    const reponse: Reponse = tientSaContreProposition(offre, derniere, contexte.jourDeJeu, lireNombre(p, 'delai_relance_jours'))
      ? { action: 'accepte' }
      : repondre('vendeur', valeurs.position(annonce, jourDeJeu, caractere(annonce.vendeur, graine, p)), offre);
    const autres = etat.negociations.filter((n) => n.unite !== unite);
    if (reponse.action === 'accepte') {
      const suivant = { ...etat, negociations: autres, annonces: etat.annonces.filter((a) => a !== annonce), promesses: [...etat.promesses, promettre(annonce, monde().joueur, offre, pret, etat, contexte)] };
      return noter(suivant, { jour: jourDeJeu, unite, nom: 'offre_acceptee', montant: offre });
    }
    const echanges = (derniere?.echanges ?? 0) + 1;
    if (reponse.action === 'refuse' || echanges > lireNombre(p, 'echanges_max')) {
      const suivant = { ...etat, negociations: [...autres, { unite, jour: jourDeJeu, offre, echanges: null, contreProposition: null }] };
      return noter(suivant, { jour: jourDeJeu, unite, nom: 'offre_refusee', montant: offre });
    }
    const suivant = { ...etat, negociations: [...autres, { unite, jour: jourDeJeu, offre, echanges, contreProposition: reponse.prix }] };
    return noter(suivant, { jour: jourDeJeu, unite, nom: 'contre_proposition', montant: reponse.prix });
  }

  // Le vendeur touche le prix moins ses frais ; l'acheteur paie le prix et les siens (D-0224 V4).
  function regler(acheteur: string, { unite, vendeur, prix, frais }: Promesse, saisie: boolean, contexte: ContexteDePas): void {
    const estAuJoueur = vendeur === monde().joueur;
    const net = prix - valeurs.fraisDuVendeur(prix);
    payer(contexte, { de: acheteur, vers: vendeur, montant: prix, motif: { poste: estAuJoueur ? 'vente_de_foret' : 'achat_de_foret', unite } });
    if (acheteur !== EXTERIEUR) payer(contexte, { de: acheteur, vers: EXTERIEUR, montant: frais, motif: { poste: 'frais_d_achat', unite } });
    payer(contexte, { de: vendeur, vers: EXTERIEUR, montant: valeurs.fraisDuVendeur(prix), motif: { poste: 'frais_de_vente', unite } });
    // Saisie, sa vente paie toute la dette ; vendue par lui, seulement le prêt qui l'a payée (D-0331 P8).
    if (estAuJoueur) contexte.ordonner('emprunts', saisie ? { type: 'encaisser', montant: net } : { type: 'bien_vendu', gage: { bien: 'foret', numero: unite }, prix: net });
  }

  // Le premier du mois, les bots qui placent leur argent dans la forêt font leurs offres.
  function vendreAuxBots(etat: EtatDesForets, contexte: ContexteDePas): EtatDesForets {
    let suivant = etat;
    for (const { unite, acheteur, prix } of achatsDesBots.achatsDuMois(etat, contexte)) {
      const annonce = etat.annonces.find((a) => a.unite === unite)!;
      const promesse = promettre(annonce, acheteur, prix, null, suivant, contexte);
      suivant = fermerLAnnonce(suivant, unite, { jour: contexte.jourDeJeu, unite, nom: 'foret_vendue_a_un_autre' });
      suivant = { ...suivant, promesses: [...suivant.promesses, promesse] };
      if (annonce.prixMinimum !== undefined) suivant = noter(suivant, { jour: contexte.jourDeJeu, unite, nom: 'acheteur_de_foret_trouve', montant: prix });
    }
    return suivant;
  }

  function signer(etat: EtatDesForets, contexte: ContexteDePas): EtatDesForets {
    const { jourDeJeu: jour } = contexte;
    let suivant = etat;
    for (const promesse of etat.promesses) {
      const { unite, vendeur, acheteur, prix, frais, pret, priorite } = promesse;
      const saisie = suivant.saisies.includes(unite);
      // Le joueur ne reçoit que les nouvelles de ses propres achats.
      const dire = (nom: Nouvelle['nom'], montant?: Centimes) => {
        if (acheteur === monde().joueur) suivant = noter(suivant, { jour, unite, nom, ...(montant === undefined ? {} : { montant }) });
      };
      const transferer = (nouveau: string, payeur: string) => {
        regler(payeur, promesse, saisie, contexte);
        const vente = { jour, unite, vendeur, acheteur: nouveau, prix, surfaceM2: monde().unites[unite].surfaceM2, categorie: valeurs.categorie(contexte.lire<EtatDeLaForet>('croissance').unites[unite], unite) };
        const recentes = suivant.ventes.filter((v) => v.jour > jour - valeurs.dureeMoyenneJours);
        suivant = { ...suivant, acquises: { ...suivant.acquises, [unite]: nouveau }, ventes: [...recentes, vente] };
        // U-0020 : le suivant conduit la forêt à sa façon.
        if (vendeur === monde().joueur) contexte.ordonner('croissance', { type: 'regler_le_jardinage', unite, reglage: null });
        if (vendeur === monde().joueur) suivant = noter({ ...suivant, saisies: suivant.saisies.filter((u) => u !== unite), sansOffre: suivant.sansOffre.filter((u) => u !== unite) }, { jour, unite, nom: saisie ? 'foret_saisie_vendue' : 'foret_vendue', montant: prix });
      };
      const prise = priorite !== null && priorite.jour <= jour;
      if (!prise && promesse.signatureLe > jour) continue;
      suivant = { ...suivant, promesses: suivant.promesses.filter((v) => v !== promesse) };
      if (prise) {
        // L'argent de l'État et des communes ne vient pas du bassin.
        const estPublic = proprietesActuelles(monde(), suivant).proprietaires.find((pr) => pr.id === priorite.acheteur)!.archetype === 'publique';
        transferer(priorite.acheteur, estPublic ? EXTERIEUR : priorite.acheteur);
        dire('priorite_exercee');
      } else if (tresorerie(contexte, monde(), acheteur) + (pret?.montant ?? 0) < prix + frais) {
        dire('signature_impossible');
        if (vendeur === monde().joueur && !saisie) suivant = noter(suivant, { jour, unite, nom: 'vente_de_foret_annulee' });
      } else {
        if (pret !== null) contexte.ordonner('emprunts', { type: 'signer', pret, gage: { bien: 'foret', numero: unite } });
        transferer(acheteur, acheteur);
        if (acheteur === monde().joueur) suivant = { ...suivant, achetees: { ...suivant.achetees, [unite]: { jour, prix, erreur: erreurDEstimation(p, false, contexte) } } };
        dire('foret_achetee', prix);
      }
    }
    return suivant;
  }

  // ---------------------------------------------------------------- expertises

  function rendreLesExpertises(etat: EtatDesForets, contexte: ContexteDePas): EtatDesForets {
    let suivant = etat;
    for (const { unite, rendueLe } of etat.expertisesCommandees) {
      if (rendueLe > contexte.jourDeJeu) continue;
      suivant = {
        ...suivant,
        expertises: { ...suivant.expertises, [unite]: expertises.visiter(unite, contexte) },
        expertisesCommandees: suivant.expertisesCommandees.filter((e) => e.unite !== unite),
      };
      suivant = noter(suivant, { jour: contexte.jourDeJeu, unite, nom: 'expertise_rendue' });
    }
    return suivant;
  }

  // ---------------------------------------------------------------- plan de gestion (U-0128)

  function suivreLePlan(etat: EtatDesForets, contexte: ContexteDePas): EtatDesForets {
    const { jourDeJeu: jour } = contexte;
    const { etat: suivant, nouvelle, aRedessiner } = verification.plan.suivre(etat, jour);
    if (aRedessiner !== null) {
      const { unite } = aRedessiner;
      // Pendant l'examen, la forêt a pu être vendue, ou une coupe y commencer.
      return verification.refusDeRedessiner(aRedessiner, jour, contexte.lire) === null ? redessiner(suivant, aRedessiner, contexte) : noter(suivant, { jour, unite, nom: 'avenant_sans_effet' });
    }
    return nouvelle === null ? suivant : noter(suivant, { jour, unite: null, nom: nouvelle });
  }

  function redessiner(etat: EtatDesForets, commande: CommandeDeRedessin, contexte: ContexteDePas): EtatDesForets {
    const { jourDeJeu: jour } = contexte;
    const { unite } = commande;
    if (commande.type === 'reunir_des_forets') {
      const { etat: suivant, garde } = verification.redessin.reunir(etat, [unite, ...commande.avec], contexte);
      return noter(suivant, { jour, unite: garde, nom: 'forets_reunies' });
    }
    const { etat: suivant, nouvelle } = verification.redessin.decouper(etat, commande, contexte);
    return noter(noter(suivant, { jour, unite, nom: 'foret_decoupee' }), { jour, unite: nouvelle, nom: 'foret_detachee' });
  }

  // ---------------------------------------------------------------- calendrier de coupes (U-0150)

  // Une forêt qui n'est plus à lui, ni à gérer, quitte le calendrier sans bruit.
  function faireLesCoupesDuMois(etat: EtatDesForets, contexte: ContexteDePas): EtatDesForets {
    const { jourDeJeu: jour, lire } = contexte;
    return calendrierDuJoueur(etat).filter((c) => c.mois <= jour).reduce((suivant, { demande }) => {
      const { unite } = demande;
      const refus = verification.refus(demande, jour, lire);
      if (refus === null) return appliquer(suivant, demande, contexte);
      const sansElle = sansLaForet(suivant, unite);
      return refus === 'pas_a_vous' || refus === 'parcelle_inconnue' ? sansElle : noter(sansElle, { jour, unite, nom: 'coupe_du_calendrier_impossible' });
    }, etat);
  }

  // D-0397 : l'automatique inscrit les coupes du plan ; elles partent ensuite comme les autres.
  function inscrireLePlan(etat: EtatDesForets, contexte: ContexteDePas): EtatDesForets {
    const { etat: suivant, inscrites } = propositions.inscrireLePlan(etat, prevoirLesVentes, contexte);
    return inscrites.reduce((s, unite) => noter(s, { jour: contexte.jourDeJeu, unite, nom: 'coupe_au_calendrier' }), suivant);
  }

  // ---------------------------------------------------------------- commandes du joueur

  function appliquer(etat: EtatDesForets, commande: CommandeDeForet, contexte: ContexteDePas): EtatDesForets {
    const { jourDeJeu: jour } = contexte;
    const { unite } = commande;
    const { joueur } = monde();
    if (verification.refus(commande, jour, contexte.lire) !== null) return noter(etat, { jour, unite, nom: 'commande_sans_effet' });
    switch (commande.type) {
      case 'commander_une_expertise':
        payer(contexte, { de: joueur, vers: EXTERIEUR, montant: expertises.prix(monde().unites[unite], unite in etat.expertises), motif: { poste: 'expertise', unite } });
        return { ...etat, expertisesCommandees: [...etat.expertisesCommandees, { unite, rendueLe: expertises.jourDeRemiseDeLExpertise(jour) }] };
      case 'faire_une_offre':
        return negocier(etat, commande, contexte);
      case 'vendre_une_coupe': {
        const coupe = coupeDuJoueur(commande.coupe, contexte.lire<EtatDeLaForet>('croissance').unites[unite], monde(), p, commande.eclaircie)!;
        const { enSeance, prixMinimum, sansAutorisation } = commande;
        const nombreDeLots = mettreEnVente({ unite, vendeur: contratDeGestionSur(monde(), etat, unite)?.proprietaire ?? joueur, coupe, partRestante: 1, enSeance, prixMinimum, ...(sansAutorisation === undefined ? {} : { sansAutorisation }) }, contexte);
        return noter(sansLaForet(etat, unite), { jour, unite, nom: nombreDeLots === 0 ? 'commande_sans_effet' : 'coupe_mise_en_vente', montant: prixMinimum });
      }
      case 'livrer_une_coupe': {
        const coupe = coupeDuJoueur(commande.coupe, contexte.lire<EtatDeLaForet>('croissance').unites[unite], monde(), p, commande.eclaircie)!;
        const nombreDeLots = mettreEnVente({ unite, vendeur: joueur, coupe, partRestante: 1, enSeance: false, livreeA: commande.scierie }, contexte);
        return noter(sansLaForet(etat, unite), { jour, unite, nom: nombreDeLots === 0 ? 'commande_sans_effet' : 'livraison_demandee' });
      }
      case 'programmer_une_coupe':
        return noter(avecLaCoupe(etat, { mois: commande.mois, demande: commande.demande }), { jour, unite, nom: 'coupe_au_calendrier' });
      case 'deprogrammer_la_coupe':
        return retirerLaCoupe(etat, unite);
      case 'automatiser_les_coupes': {
        const { coupesAutomatiques: _, ...sans } = etat;
        return commande.active ? inscrireLePlan({ ...sans, coupesAutomatiques: { retirees: [] } }, contexte) : sans;
      }
      case 'rattacher_la_foret': {
        const { [unite]: _, ...autres } = etat.rattachements;
        return { ...etat, rattachements: commande.scierie === null ? autres : { ...autres, [unite]: commande.scierie } };
      }
      case 'vendre_la_foret': {
        const { prixMinimum } = commande;
        return noter({ ...etat, annonces: [...etat.annonces, { unite, vendeur: joueur, depuis: jour, estimation: prixMinimum, prixMinimum }] }, { jour, unite, nom: 'foret_mise_en_vente', montant: prixMinimum });
      }
      case 'garder_la_foret':
        return retirerLaSienne(etat, unite, jour);
      case 'changer_de_traitement':
        contexte.ordonner('croissance', { type: 'changer_de_traitement', unite });
        return noter(etat, { jour, unite, nom: commande.vers === 'irregulier' ? 'passage_en_irregulier' : 'passage_en_regulier' });
      case 'regler_le_jardinage':
        contexte.ordonner('croissance', { type: 'regler_le_jardinage', unite, reglage: commande.reglage });
        return etat;
      case 'decider_du_degagement': {
        const { cout, jusquAu } = etat.degagements.find((d) => d.unite === unite)!;
        const suivant = { ...etat, degagements: etat.degagements.filter((d) => d.unite !== unite) };
        if (!commande.accepte) return suivant;
        contexte.ordonner('croissance', { type: 'degager', unite, joursGagnes: lireNombre(p, 'retard_sans_degagement_ans') * JOURS_PAR_AN });
        payerPlusTard(contexte, jusquAu - jour, { de: joueur, vers: EXTERIEUR, montant: cout, motif: { poste: 'degagement', unite } });
        return noter(suivant, { jour, unite, nom: 'degagement_commande', montant: cout });
      }
      case 'demander_l_aide': {
        const { montant, travauxFinisLe } = etat.dossiersDAide.find((d) => d.unite === unite)!;
        payerPlusTard(contexte, Math.max(0, travauxFinisLe - jour), { de: EXTERIEUR, vers: joueur, montant, motif: { poste: 'aide_a_la_replantation', unite } });
        return noter({ ...etat, dossiersDAide: etat.dossiersDAide.filter((d) => d.unite !== unite) }, { jour, unite, nom: 'aide_accordee', montant });
      }
      case 'assurer_une_foret':
        return noter({ ...etat, assurances: [...etat.assurances, assurances.souscrire(unite, commande.garantie, contexte)] }, { jour, unite, nom: 'assurance_souscrite', montant: assurances.prime(unite, commande.garantie) });
      case 'resilier_une_assurance':
        return { ...etat, assurances: etat.assurances.map((a) => (a.unite === unite ? { ...a, resiliee: true } : a)) };
      case 'debroussailler_une_foret':
        return noter({ ...etat, debroussaillees: [...etat.debroussaillees, debroussaillement.commencer(unite, contexte)] }, { jour, unite, nom: 'debroussaillement_fait', montant: debroussaillement.coutDuPremierPassage(unite) });
      case 'arreter_le_debroussaillement':
        return { ...etat, debroussaillees: etat.debroussaillees.map((d) => (d.unite === unite ? { ...d, arretee: true } : d)) };
      case 'certifier_la_foret': {
        const { referentiel } = commande;
        return noter({ ...etat, certifications: [...etat.certifications, certifications.engager(unite, referentiel, contexte)] }, { jour, unite, nom: referentiel === 'pefc' ? 'foret_certifiee_pefc' : 'foret_certifiee_fsc', montant: certifications.coutParAn(unite) });
      }
      case 'arreter_la_certification':
        return { ...etat, certifications: etat.certifications.map((c) => (c.unite === unite ? { ...c, arretee: true } : c)) };
      case 'prendre_en_gestion':
        return noter(gestion.accepter(etat, offreDeGestionSur(monde(), etat, unite)!, jour), { jour, unite, nom: 'gestion_prise' });
      case 'rendre_la_gestion':
        return noter(gestion.donnerSonPreavis(etat, contratDeGestionSur(monde(), etat, unite)!, jour), { jour, unite, nom: 'gestion_preavis' });
      case 'confier_la_gestion':
        return noter(gestion.confier(etat, commande, jour), { jour, unite: null, nom: 'gestion_confiee' });
      case 'reprendre_la_gestion':
        return noter(gestion.reprendre(etat, jour), { jour, unite: null, nom: 'gestion_a_reprendre' });
      case 'former_une_serie':
        return { ...etat, series: [...etat.series, [unite, ...commande.avec]] };
      case 'defaire_la_serie':
        return { ...etat, series: etat.series.filter((s) => !s.includes(unite)) };
      case 'ordonner_a_la_serie':
        return verification.series.commandesDeLaSerie(serieDe(etat, unite)!, commande, jour, contexte.lire).reduce((suivant, { commande: sienne }) => appliquer(suivant, sienne, contexte), etat);
      case 'faire_un_plan':
        return noter(verification.plan.deposer(etat, { type: 'plan', coupes: commande.coupes }, contexte), { jour, unite: null, nom: 'plan_depose' });
      case 'modifier_le_plan':
        return noter(verification.plan.deposer(etat, { type: 'avenant', coupes: commande.coupes }, contexte), { jour, unite: null, nom: 'avenant_depose' });
      case 'reunir_des_forets':
      case 'decouper_la_foret':
        if (verification.plan.enVigueur(etat, jour) === null) return redessiner(etat, commande, contexte);
        return noter(verification.plan.deposer(etat, { type: 'redessin', commande }, contexte), { jour, unite, nom: 'avenant_depose' });
      case 'retirer_la_coupe':
        for (const lot of contexte.lire<EtatDuMarche>('marche').lots.filter((l) => l.unite === unite && l.revente === undefined)) contexte.ordonner('marche', { type: 'retirer', lot: lot.id });
        return etat;
    }
  }

  // La forêt reste au joueur jusqu'à sa vente, mais il n'y coupe plus. Une coupe déjà en vente
  // ou en chantier va à son terme ; la banque met la forêt aux enchères ensuite.
  function saisir(etat: EtatDesForets, unites: number[], { jourDeJeu: jour }: ContexteDePas): EtatDesForets {
    return unites.reduce((suivant, unite) => noter(suivant, { jour, unite, nom: 'foret_saisie' }), { ...etat, annonces: etat.annonces.filter((a) => !unites.includes(a.unite)), saisies: [...etat.saisies, ...unites] });
  }

  // La forêt a son type d'avant la coupe : replanter ne le change pas.
  function apresUneCoupeRase(etat: EtatDesForets, rang: number, { lire, jourDeJeu: jour }: ContexteDePas): EtatDesForets {
    const engagee = etat.certifications.find((c) => c.unite === rang);
    if (engagee === undefined || !certifications.depasseLaLimite(rang, lire<EtatDeLaForet>('croissance').unites[rang])) return etat;
    const suivantes = etat.certifications.map((c) => (c === engagee ? { ...c, enInfraction: true } : c));
    return noter({ ...etat, certifications: suivantes }, { jour, unite: rang, nom: 'coupe_hors_certification' });
  }

  // Un scénario donne ses forêts au joueur dès le premier jour (D-0214 K2). Il les connaît : aucune erreur d'estimation.
  function foretsDuDepart(jour: number): Pick<EtatDesForets, 'acquises' | 'achetees'> {
    const { scenario, joueur } = monde();
    const siennes = scenario?.foretsDuJoueur ?? [];
    return {
      acquises: Object.fromEntries(siennes.map(({ unite }) => [unite, joueur])),
      achetees: Object.fromEntries(siennes.map(({ unite, valeur }) => [unite, { jour, prix: valeur, erreur: 1 }])),
    };
  }

  return {
    nom: 'forets',
    rythme: 'jour',
    // Avant que les bots décident : une forêt mise en vente ce matin ne se coupe plus.
    etape: 'bots',
    etatInitial: (jourDeDepart): EtatDesForets => ({ ...foretsDuDepart(jourDeDepart), annonces: [], promesses: [], negociations: [], expertises: {}, expertisesCommandees: [], nouvelles: [], bilans: {}, saisies: [], encheres: [], sansOffre: [], reussites: [], degagements: [], dossiersDAide: [], assurances: [], debroussaillees: [], certifications: [], gestion: { offres: [], contrats: [], confiee: null }, rattachements: {}, series: [], ventes: [] }),
    agir(etat, contexte) {
      const { jourDeJeu } = contexte;
      const connu = { ...(etat as EtatDesForets), ...(estPremierJourDeLAnnee(jourDeJeu) ? resumerLesVieillesAnnees(etat as EtatDesForets, jourDeJeu, anneesDetaillees) : {}) };
      // Sans réponse le jour où la plantation se paie, ou après la vente de la forêt : personne ne dégage.
      const ouverts = connu.degagements.filter(({ jusquAu, unite }) => jusquAu > jourDeJeu && connu.acquises[unite] === monde().joueur);
      const dossiersDAide = connu.dossiersDAide.filter(({ jusquAu, unite }) => jusquAu > jourDeJeu && connu.acquises[unite] === monde().joueur);
      const signe = signer(cloreLesEncheres(ouvrirLesEncheres(rendreLesExpertises({ ...connu, degagements: ouverts, dossiersDAide, series: seriesEncoreAuJoueur(connu, monde().joueur) }, contexte), contexte), contexte), contexte);
      const renouvelees = assurances.renouveler(signe, contexte);
      const certifiees = certifications.renouveler(signe, contexte);
      const entretenues = debroussaillement.entretenir(signe, contexte);
      const gerees = gestion.renouveler(signe, contexte);
      const assure = [...renouvelees.nouvelles, ...certifiees.nouvelles, ...entretenues.nouvelles, ...gerees.nouvelles].reduce(noter, { ...gerees.etat, assurances: renouvelees.assurances, certifications: certifiees.certifications, debroussaillees: entretenues.debroussaillees });
      const planifie = suivreLePlan(assure, contexte);
      if (!estPremierJourDuMois(jourDeJeu)) return planifie;
      const suivant = vendreAuxBots(retirerLesAnciennes(inscrireLePlan(faireLesCoupesDuMois(planifie, contexte), contexte), jourDeJeu), contexte);
      return { ...suivant, annonces: [...suivant.annonces, ...nouvellesAnnonces(suivant, contexte)] };
    },
    // Le contenu a été lu à la réception (lireCommandeDeForet).
    appliquerCommande: (etat, commande: CommandeDatee, contexte) => appliquer(etat as EtatDesForets, commande as unknown as CommandeDeForet, contexte),
    executerOrdre(etat, ordre: Ordre, contexte) {
      if (ordre.type === 'coupe_rase_faite') return apresUneCoupeRase(etat as EtatDesForets, ordre.unite as number, contexte);
      if (ordre.type === 'coupe_du_joueur_faite') return verification.plan.noterLaCoupe(etat as EtatDesForets, ordre.unite as number, ordre.sorte as SorteDeCoupe, contexte.jourDeJeu);
      if (ordre.type === 'coupe_geree_vendue') {
        const { unite, volumeM3 } = ordre as unknown as { unite: number; volumeM3: number };
        const { etat: suivant, rompu } = gestion.compterLaVente(etat as EtatDesForets, unite, volumeM3);
        return rompu ? noter(suivant, { jour: contexte.jourDeJeu, unite, nom: 'gestion_rompue' }) : suivant;
      }
      if (ordre.type === 'coupe_du_gestionnaire_vendue') return gestion.compterLaVenteDuGestionnaire(etat as EtatDesForets, ordre.volumeM3 as number);
      if (ordre.type === 'saisir') return saisir(etat as EtatDesForets, ordre.unites as number[], contexte);
      if (ordre.type === 'demander_le_degagement') {
        const demande = ordre.degagement as DegagementADecider;
        const { degagements } = etat as EtatDesForets;
        return { ...(etat as EtatDesForets), degagements: [...degagements.filter((d) => d.unite !== demande.unite), demande] };
      }
      if (ordre.type === 'ouvrir_un_dossier_d_aide') {
        const dossier = ordre.dossier as DossierDAide;
        const { dossiersDAide } = etat as EtatDesForets;
        return { ...(etat as EtatDesForets), dossiersDAide: [...dossiersDAide.filter((d) => d.unite !== dossier.unite), dossier] };
      }
      return noter(etat as EtatDesForets, ordre.nouvelle as Nouvelle);
    },
  };
}
