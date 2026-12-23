// Module « forets » : qui possède quoi, les forêts à vendre, les achats du joueur et ses
// expertises.
//
// U-0036, D-0163 J1, D-0224, D-0273, D-0302. Pas encore construits, donc absents d'ici : les
// ventes d'A4 pour rendement insuffisant, les achats des bots (D-0225) et la revente (U-0045).

import type { Centimes } from '../argent/argent';
import { vendSurEvenementDeVie, type ArchetypeProprietaire } from '../bots/marche-des-forets';
import { caractereALaCreation, repondre } from '../bots/moule';
import type { EtatDeLaForet } from '../foret/module-croissance';
import { creerHasard, deriverGraine, tirerEntier } from '../hasard/hasard';
import { NOMBRE_DE_MOTS_32 } from '../hasard/mots32';
import { droitsDePriorite, type TitulaireDePriorite } from '../marche/forets';
import type { CommandeDatee, ContexteDePas, ModuleDuNoyau, Ordre } from '../ordonnanceur/ordonnanceur';
import { lireListe, lireNombre, lireTable, valeurDeLaTable, type Parametres } from '../parametres';
import { volumeAnnonce } from '../recolte/estimation';
import { estPremierJourDuMois } from '../temps/calendrier';
import { creerVerification, type CommandeDeForet } from './commandes-de-foret';
import { coupeDuJoueur } from './coupes-du-joueur';
import { creerExpertises } from './expertises';
import type { EtatDuMarche } from './marche-du-bois';
import { creerMiseEnVente } from './mise-en-vente';
import type { Monde } from './monde';
import { EXTERIEUR, payer, tirage, tresorerie, uniformePour } from './ordres';
import { proprietesActuelles, type Annonce, type EtatDesForets, type Nouvelle, type Promesse, type Proprietes } from './proprietes';
import type { EtatDeLExploitation } from './chantiers';
import { creerValeurDesForets } from './valeur-des-forets';

const MOIS_PAR_AN = 12; // constante : calendrier
const JOURS_PAR_AN = 365; // constante : année de jeu, D-0183
const M2_PAR_HA = 10_000; // constante : unité de surface
const NOUVELLES_GARDEES = 200; // constante : technique, taille de la sauvegarde

export function creerForets(monde: () => Monde, p: Parametres): ModuleDuNoyau {
  const valeurs = creerValeurDesForets(monde, p);
  const expertises = creerExpertises(p);
  const verification = creerVerification(monde, p, expertises, valeurs);
  const mettreEnVente = creerMiseEnVente(monde, p);
  const enJours = (mois: number) => Math.round((mois * JOURS_PAR_AN) / MOIS_PAR_AN);
  const surfaceHa = (unite: number) => monde().unites[unite].surfaceM2 / M2_PAR_HA;

  // Le même vendeur négocie toujours avec le même caractère (D-0208 N3).
  function caractere(acteur: string, graine: number): number {
    const mot = tirerEntier(creerHasard(deriverGraine(graine, `caractere:${acteur}`, 0)), 0, NOMBRE_DE_MOTS_32 - 1).valeur;
    return caractereALaCreation(lireNombre(p, 'caractere_min'), lireNombre(p, 'caractere_max'), { uniforme: () => mot / NOMBRE_DE_MOTS_32 });
  }

  function noter(etat: EtatDesForets, nouvelle: Nouvelle): EtatDesForets {
    const { nom } = nouvelle;
    const premiere = (nom === 'foret_achetee' || nom === 'coupe_vendue') && !etat.reussites.includes(nom);
    return {
      ...etat,
      nouvelles: [...etat.nouvelles, nouvelle].slice(-NOUVELLES_GARDEES),
      reussites: premiere ? [...etat.reussites, nom] : etat.reussites,
    };
  }

  // ---------------------------------------------------------------- mises en vente

  // I-0061 §10 : A1 et A2 vendent sur un événement de vie. Le taux est annuel ; il se tire
  // chaque mois pour que les annonces ne tombent pas toutes le 1er janvier.
  function nouvellesAnnonces(etat: EtatDesForets, contexte: ContexteDePas): Annonce[] {
    const { lots, retires, indices } = contexte.lire<EtatDuMarche>('marche');
    const { bois } = contexte.lire<EtatDeLExploitation>('exploitation');
    const { unites } = contexte.lire<EtatDeLaForet>('croissance');
    const occupees = new Set([...lots, ...retires, ...bois, ...etat.annonces, ...etat.promesses].map((x) => x.unite));
    const tauxDuMois = lireNombre(p, 'taux_mutation_annuel') / MOIS_PAR_AN;
    const erreur = valeurDeLaTable(lireTable(p, 'erreur_estimation'), 'defaut', 'erreur_estimation');
    const annonces: Annonce[] = [];
    for (const { id, archetype, unites: siennes } of proprietesActuelles(monde(), etat).proprietaires) {
      if (!vendSurEvenementDeVie(archetype as ArchetypeProprietaire, tauxDuMois, { uniforme: () => uniformePour(contexte, `mutation:${id}`) })) continue;
      // Une coupe en cours se finit avant que la forêt change de main.
      for (const unite of siennes.filter((u) => !occupees.has(u))) {
        const vrai = Math.max(1, valeurs.valeurDuBois(unites[unite], unite, indices));
        const estimation = valeurs.valeurDeLaForet(volumeAnnonce(vrai, erreur, tirage(contexte)), unites[unite].surfaceM2, etat.valeurMoyenneDuBoisHa);
        annonces.push({ unite, vendeur: id, depuis: contexte.jourDeJeu, estimation });
      }
    }
    return annonces;
  }

  // ---------------------------------------------------------------- achat par le joueur

  // Sous 4 ha, un voisin, la commune ou l'État peut prendre la vente (D-0163 J1, D-0292).
  function prioriteExercee(annonce: Annonce, prix: Centimes, proprietes: Proprietes, contexte: ContexteDePas): Promesse['priorite'] {
    const voisins = monde().unites[annonce.unite].voisines.map((u) => proprietes.de(u));
    const domaniale = voisins.find((pr) => pr.statut === 'domaniale');
    const candidat: Record<TitulaireDePriorite, string | undefined> = {
      etat: domaniale?.id,
      commune: (voisins.find((pr) => pr.statut === 'communale') ?? proprietes.proprietaires.find((pr) => pr.statut === 'communale'))?.id,
      voisins: voisins.find((pr) => pr.statut === undefined && pr.id !== annonce.vendeur && pr.id !== monde().joueur && tresorerie(contexte, monde(), pr.id) >= prix + valeurs.fraisDeLAcheteur(prix))?.id,
    };
    const droits = droitsDePriorite(surfaceHa(annonce.unite), domaniale !== undefined).filter((d) => candidat[d.titulaire] !== undefined);
    if (droits.length === 0 || uniformePour(contexte, `priorite:${annonce.unite}`) >= lireNombre(p, 'probabilite_priorite_petite_foret')) return null;
    // Le registre ne dit pas lequel des titulaires se manifeste : tirage à parts égales (R-31).
    const droit = droits[contexte.tirerEntierPourObjet(`titulaire:${annonce.unite}`, 0, droits.length - 1)];
    return { acheteur: candidat[droit.titulaire]!, jour: contexte.jourDeJeu + enJours(droit.delaiMois) };
  }

  function promettre(annonce: Annonce, prix: Centimes, etat: EtatDesForets, contexte: ContexteDePas): Promesse {
    const [min, max] = lireListe(p, 'delai_vente_foret_mois');
    const delaiDeVente = contexte.tirerEntierPourObjet(`signature:${annonce.unite}`, enJours(min), enJours(max));
    const jouxteLaDomaniale = monde().unites[annonce.unite].voisines.some((u) => proprietesActuelles(monde(), etat).de(u).statut === 'domaniale');
    // On ne signe pas avant que les titulaires d'un droit aient eu leur délai pour répondre.
    const delaiDesDroits = Math.max(0, ...droitsDePriorite(surfaceHa(annonce.unite), jouxteLaDomaniale).map((d) => enJours(d.delaiMois)));
    return {
      unite: annonce.unite,
      vendeur: annonce.vendeur,
      prix,
      frais: valeurs.fraisDeLAcheteur(prix),
      signatureLe: contexte.jourDeJeu + Math.max(delaiDeVente, delaiDesDroits),
      priorite: prioriteExercee(annonce, prix, proprietesActuelles(monde(), etat), contexte),
    };
  }

  // I-0061 §2 : le vendeur accepte, demande plus, ou refuse net ; après un refus ou trop
  // d'échanges, il faut attendre avant de le relancer.
  function negocier(etat: EtatDesForets, unite: number, offre: Centimes, contexte: ContexteDePas): EtatDesForets {
    const { jourDeJeu, graine } = contexte;
    const annonce = etat.annonces.find((a) => a.unite === unite)!;
    const reponse = repondre('vendeur', valeurs.position(annonce, jourDeJeu, caractere(annonce.vendeur, graine)), offre);
    const autres = etat.negociations.filter((n) => n.unite !== unite);
    if (reponse.action === 'accepte') {
      const suivant = { ...etat, negociations: autres, annonces: etat.annonces.filter((a) => a !== annonce), promesses: [...etat.promesses, promettre(annonce, offre, etat, contexte)] };
      return noter(suivant, { jour: jourDeJeu, unite, nom: 'offre_acceptee', montant: offre });
    }
    const echanges = (etat.negociations.find((n) => n.unite === unite)?.echanges ?? 0) + 1;
    if (reponse.action === 'refuse' || echanges > lireNombre(p, 'echanges_max')) {
      const suivant = { ...etat, negociations: [...autres, { unite, jour: jourDeJeu, offre, echanges: null, contreProposition: null }] };
      return noter(suivant, { jour: jourDeJeu, unite, nom: 'offre_refusee', montant: offre });
    }
    const suivant = { ...etat, negociations: [...autres, { unite, jour: jourDeJeu, offre, echanges, contreProposition: reponse.prix }] };
    return noter(suivant, { jour: jourDeJeu, unite, nom: 'contre_proposition', montant: reponse.prix });
  }

  // Le vendeur touche le prix moins ses frais ; l'acheteur paie le prix et les siens (D-0224 V4).
  function regler(acheteur: string, { vendeur, prix, frais }: Promesse, contexte: ContexteDePas): void {
    payer(contexte, { de: acheteur, vers: vendeur, montant: prix });
    if (acheteur !== EXTERIEUR) payer(contexte, { de: acheteur, vers: EXTERIEUR, montant: frais });
    payer(contexte, { de: vendeur, vers: EXTERIEUR, montant: valeurs.fraisDuVendeur(prix) });
  }

  function signer(etat: EtatDesForets, contexte: ContexteDePas): EtatDesForets {
    const { jourDeJeu: jour } = contexte;
    const { joueur } = monde();
    let suivant = etat;
    for (const promesse of etat.promesses) {
      const { unite, prix, frais, priorite } = promesse;
      const retirer = { promesses: suivant.promesses.filter((v) => v !== promesse) };
      if (priorite !== null && priorite.jour <= jour) {
        // L'argent de l'État et des communes ne vient pas du bassin.
        const estPublic = proprietesActuelles(monde(), suivant).proprietaires.find((pr) => pr.id === priorite.acheteur)!.archetype === 'publique';
        regler(estPublic ? EXTERIEUR : priorite.acheteur, promesse, contexte);
        suivant = noter({ ...suivant, ...retirer, acquises: { ...suivant.acquises, [unite]: priorite.acheteur } }, { jour, unite, nom: 'priorite_exercee' });
      } else if (promesse.signatureLe <= jour) {
        if (tresorerie(contexte, monde(), joueur) < prix + frais) {
          suivant = noter({ ...suivant, ...retirer }, { jour, unite, nom: 'signature_impossible' });
          continue;
        }
        regler(joueur, promesse, contexte);
        suivant = noter({ ...suivant, ...retirer, acquises: { ...suivant.acquises, [unite]: joueur } }, { jour, unite, nom: 'foret_achetee', montant: prix });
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

  // ---------------------------------------------------------------- commandes du joueur

  function appliquer(etat: EtatDesForets, commande: CommandeDeForet, contexte: ContexteDePas): EtatDesForets {
    const { jourDeJeu: jour } = contexte;
    const { unite } = commande;
    const { joueur } = monde();
    if (verification.refus(commande, jour, contexte.lire) !== null) return noter(etat, { jour, unite, nom: 'commande_sans_effet' });
    switch (commande.type) {
      case 'commander_une_expertise':
        payer(contexte, { de: joueur, vers: EXTERIEUR, montant: expertises.prix(monde().unites[unite], unite in etat.expertises) });
        return { ...etat, expertisesCommandees: [...etat.expertisesCommandees, { unite, rendueLe: expertises.jourDeRemiseDeLExpertise(jour) }] };
      case 'faire_une_offre':
        return negocier(etat, unite, commande.prix, contexte);
      case 'vendre_une_coupe': {
        const coupe = coupeDuJoueur(commande.coupe, contexte.lire<EtatDeLaForet>('croissance').unites[unite], monde(), p)!;
        const { enSeance, prixMinimum } = commande;
        const nombreDeLots = mettreEnVente({ unite, vendeur: joueur, coupe, partRestante: 1, enSeance, prixMinimum }, contexte);
        return noter(etat, { jour, unite, nom: nombreDeLots === 0 ? 'commande_sans_effet' : 'coupe_mise_en_vente', montant: prixMinimum });
      }
      case 'retirer_la_coupe':
        for (const lot of contexte.lire<EtatDuMarche>('marche').lots.filter((l) => l.unite === unite)) contexte.ordonner('marche', { type: 'retirer', lot: lot.id });
        return etat;
    }
  }

  return {
    nom: 'forets',
    rythme: 'jour',
    // Avant que les bots décident : une forêt mise en vente ce matin ne se coupe plus.
    etape: 'bots',
    etatInitial: (): EtatDesForets => ({ acquises: {}, annonces: [], promesses: [], negociations: [], expertises: {}, expertisesCommandees: [], nouvelles: [], reussites: [], valeurMoyenneDuBoisHa: 0 }),
    agir(etat, contexte) {
      let suivant = signer(rendreLesExpertises(etat as EtatDesForets, contexte), contexte);
      if (!estPremierJourDuMois(contexte.jourDeJeu)) return suivant;
      const { unites } = contexte.lire<EtatDeLaForet>('croissance');
      suivant = { ...suivant, valeurMoyenneDuBoisHa: valeurs.valeurMoyenneDuBoisHa(unites, contexte.lire<EtatDuMarche>('marche').indices) };
      return { ...suivant, annonces: [...suivant.annonces, ...nouvellesAnnonces(suivant, contexte)] };
    },
    // Le contenu a été lu à la réception (lireCommandeDeForet).
    appliquerCommande: (etat, commande: CommandeDatee, contexte) => appliquer(etat as EtatDesForets, commande as unknown as CommandeDeForet, contexte),
    executerOrdre: (etat, ordre: Ordre) => noter(etat as EtatDesForets, ordre.nouvelle as Nouvelle),
  };
}
