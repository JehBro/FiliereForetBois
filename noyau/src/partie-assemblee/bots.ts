// Module « bots » : ce que les propriétaires et les acheteurs décident chaque jour.
//
// D-0184 (I-0061) : §8 le propriétaire décide de couper ; §5 l'acheteur offre sous pli ;
// §6 un acheteur pressé va voir les vendeurs, et le prix se négocie en peu d'échanges.

import type { Centimes } from '../argent/argent';
import { a1AccepteLaSollicitation, probabiliteMensuelleDeBase } from '../bots/coupes';
import { disponible, peutAcheter } from '../bots/comptes';
import { destinataires, peutRelancer, prendLInitiative } from '../bots/gre-a-gre';
import { coutArretEvite, limiteProprietaire, limiteScierie, urgenceStock, urgenceTresorerie } from '../bots/limites';
import { caractereALaCreation, espoir, prixDuMoment, repondre, type Position } from '../bots/moule';
import { choisirLots, offreSousPli } from '../bots/seance';
import { versM3 } from '../foret/grandeurs';
import type { EtatDeLaForet } from '../foret/module-croissance';
import { creerHasard, deriverGraine, tirerEntier } from '../hasard/hasard';
import { NOMBRE_DE_MOTS_32 } from '../hasard/mots32';
import type { ContexteDePas, ModuleDuNoyau } from '../ordonnanceur/ordonnanceur';
import { lireNombre, lireTable, valeurDeLaTable, type Parametres } from '../parametres';
import { volumeAnnonce } from '../recolte/estimation';
import { estPremierJourDuMois } from '../temps/calendrier';
import { composer, coupePossible, estimer, volumeTotal } from './coupes';
import { acheteurs, estJourDeSeance, lotsDeLaSeance, type EtatDuMarche, type LotSurPied } from './marche-du-bois';
import { coutDuTrajet, type Monde, type Proprietaire, type Scierie } from './monde';
import { engagements, tirage, tresorerie, uniformePour } from './ordres';
import type { EtatDeLExploitation } from './chantiers';
import type { EtatDesStocks } from './stocks-et-transport';

export interface EtatDesBots {
  // Jour du dernier échec, par « acheteur:lot » : on ne relance pas tout de suite.
  echecs: Record<string, number>;
}

const JOURS_PAR_MEMOIRE = 7; // constante : jours d'une semaine

export function creerBots(monde: () => Monde, p: Parametres): ModuleDuNoyau {
  const nombre = (nom: string) => lireNombre(p, nom);

  // ---------------------------------------------------------------- propriétaires

  // A1 et A2 : le propriétaire décide, puis l'unité est tirée au sort (D-0241 : lois
  // uniformes). A3, A4 et forêts publiques suivent un plan : chaque unité a son rythme.
  function unitesACouper(proprietaire: Proprietaire, contexte: ContexteDePas): number[] {
    const { archetype, unites, id } = proprietaire;
    if (unites.length === 0) return [];
    if (archetype === 'A1' || archetype === 'A2') {
      const taux = valeurDeLaTable(lireTable(p, 'taux_5_ans'), archetype, 'taux_5_ans');
      if (uniformePour(contexte, `coupe:${id}`) >= probabiliteMensuelleDeBase(taux)) return [];
      return [unites[contexte.tirerEntierPourObjet(`unite:${id}`, 0, unites.length - 1)]];
    }
    const chance = probabiliteMensuelleDeBase(valeurDeLaTable(monde().valeurs.rythmeCoupeUnites, archetype, 'rythme_coupe_unites_5_ans'));
    return unites.filter((u) => uniformePour(contexte, `coupe:${id}:${u}`) < chance);
  }

  function mettreEnVente(rang: number, contexte: ContexteDePas): void {
    const unite = contexte.lire<EtatDeLaForet>('croissance').unites[rang];
    const { proprietaire, terrain } = monde().unites[rang];
    const coupe = coupePossible(unite, monde(), p);
    if (coupe === null) return;
    const composants = composer(coupe.prelevement, unite, monde());
    if (composants.length === 0) return;
    const erreur = valeurDeLaTable(lireTable(p, 'erreur_estimation'), 'defaut', 'erreur_estimation');
    const annonce = Math.max(1, volumeAnnonce(volumeTotal(composants), erreur, tirage(contexte)));
    const coutM3 = monde().recolte.coutAbattageDebardageM3(terrain, uniformePour(contexte, `chantier:${rang}`));
    const enSeance = uniformePour(contexte, `canal:${rang}`) < monde().ventes.partVendueEnSeance(proprietaire.archetype);
    const lot: Omit<LotSurPied, 'id' | 'enVenteDepuis'> = {
      unite: rang,
      vendeur: proprietaire.id,
      ...coupe,
      composants,
      volumeAnnonce: annonce,
      exploitationM3: Math.round(coutM3 * 100), // constante : centimes dans un euro
      enSeance,
      enGreAGre: !enSeance,
    };
    contexte.ordonner('marche', { type: 'creer_lot', lot });
  }

  function deciderLesCoupes(contexte: ContexteDePas): void {
    const dejaEnVente = new Set(contexte.lire<EtatDuMarche>('marche').lots.map((l) => l.unite));
    for (const proprietaire of monde().proprietaires) {
      for (const rang of unitesACouper(proprietaire, contexte)) if (!dejaEnVente.has(rang)) mettreEnVente(rang, contexte);
    }
  }

  // ---------------------------------------------------------------- acheteurs

  // Valeur d'un m³ du lot une fois scié ou vendu à l'industrie, frais déduits.
  function valeurDuLotM3(lot: LotSurPied, scierie: Scierie | null): number {
    const trajet = scierie === null ? 0 : coutDuTrajet(monde(), scierie.distancesM[lot.unite]);
    const valeur = lot.composants.reduce((total, c) => {
      const essence = monde().essences[c.essence];
      if (scierie === null || c.usage === 'industrie' || essence.scie === undefined) return total + versM3(c.volume) * essence.prixIndustrieM3;
      const { scie, qualites, chargeCamionM3 } = essence;
      const sciables = qualites.Q1 + qualites.Q2 + qualites.Q3;
      const prixMoyen = (qualites.Q1 * scie.prixSciagesM3.Q1 + qualites.Q2 * scie.prixSciagesM3.Q2 + qualites.Q3 * scie.prixSciagesM3.Q3) / sciables;
      const net = scie.partSciee * prixMoyen + scie.connexesM3 - scie.partTransformee * scierie.coutTransformationM3 - trajet / chargeCamionM3;
      return total + versM3(c.volume) * net;
    }, 0);
    return Math.round(valeur / versM3(volumeTotal(lot.composants))) - lot.exploitationM3;
  }

  // D-0243 P1 : la grande ligne ne scie que des résineux.
  function interesse(lot: LotSurPied, scierie: Scierie): boolean {
    const aScier = lot.composants.filter((c) => c.usage === 'sciage');
    if (aScier.length === 0) return false;
    return scierie.ligne !== 'grande_canter' || aScier.every((c) => monde().essences[c.essence].groupe === 'resineux');
  }

  const sansSciage = (lot: LotSurPied) => lot.composants.every((c) => c.usage === 'industrie');

  function urgenceDeLaScierie(scierie: Scierie, contexte: ContexteDePas): number {
    const { lots } = contexte.lire<EtatDesStocks>('stocks');
    const { bois } = contexte.lire<EtatDeLExploitation>('exploitation');
    const stock = lots.reduce((s, l) => (l.proprietaire === scierie.id ? s + l.volume : s), 0);
    const attendu = bois.filter((b) => b.acheteur === scierie.id).reduce((s, b) => s + volumeTotal(b.composants.filter((c) => c.usage === 'sciage')), 0);
    return urgenceStock(valeurDeLaTable(lireTable(p, 'jours_stock_cible'), 'scierie', 'jours_stock_cible'), {
      stockM3: versM3(stock),
      achetesNonLivresM3: versM3(attendu),
      contratsAttendusM3: 0,
      consommationJourM3: versM3(scierie.consommationJour),
    });
  }

  function limiteM3(lot: LotSurPied, scierie: Scierie, urgence: number): number {
    const valeur = valeurDuLotM3(lot, scierie);
    const chargesFixesDuJour = (scierie.entretienMensuel * 12) / 365; // constante : mois et jours d'une année
    const arret = coutArretEvite(chargesFixesDuJour, versM3(scierie.consommationJour));
    // Seul le bois qu'elle sciera évite un arrêt : le bois d'industrie du lot n'y change rien.
    const partSciable = volumeTotal(lot.composants.filter((c) => c.usage === 'sciage')) / volumeTotal(lot.composants);
    return limiteScierie(valeur, Math.max(0, valeur) * nombre('marge_cible'), arret * partSciable, urgence);
  }

  function plancherDeTresorerie(scierie: Scierie): Centimes {
    return Math.round((monde().tresoreriesDeDepart[scierie.id] * nombre('plancher_tresorerie_bot_mois')) / nombre('tresorerie_depart_bot_mois'));
  }

  function caractere(acteur: string, contexte: ContexteDePas): number {
    const mot = tirerEntier(creerHasard(deriverGraine(contexte.graine, `caractere:${acteur}`, 0)), 0, NOMBRE_DE_MOTS_32 - 1).valeur;
    return caractereALaCreation(nombre('caractere_min'), nombre('caractere_max'), { uniforme: () => mot / NOMBRE_DE_MOTS_32 });
  }

  const auLot = (prixM3: number, lot: LotSurPied): Centimes => Math.round(prixM3 * versM3(lot.volumeAnnonce));
  const estimationM3 = (lot: LotSurPied, indices: Record<string, Centimes>) => estimer(lot, indices, monde()) / versM3(volumeTotal(lot.composants));

  // Prix gagnant le plus bas observé récemment sur des bois semblables ; sans vente
  // récente, l'estimation du bois.
  function plancherObserveM3(lot: LotSurPied, marche: EtatDuMarche, jour: number): number {
    const debut = jour - nombre('memoire_offres_semaines') * JOURS_PAR_MEMOIRE;
    const produits = new Set(lot.composants.flatMap((c) => (c.usage === 'sciage' ? [monde().essences[c.essence].correspondance.prix_sur_pied] : [])));
    const rapports = marche.cotations
      .filter((c) => c.jour >= debut && produits.has(c.produit))
      .map((c) => c.prixUnitaireCentimes / marche.indices[c.produit]);
    return Math.round(estimationM3(lot, marche.indices) * Math.min(1, ...rapports));
  }

  function offrirEnSeance(contexte: ContexteDePas): void {
    const marche = contexte.lire<EtatDuMarche>('marche');
    const catalogue = lotsDeLaSeance(marche, contexte.jourDeJeu, monde());
    const offrir = (acheteur: string, lot: number, montantCentimes: Centimes) =>
      contexte.ordonner('marche', { type: 'offrir', offre: { acheteur: acheteurs(monde()).indexOf(acheteur), lot, montantCentimes } });

    for (const scierie of monde().scieries) {
      const urgence = urgenceDeLaScierie(scierie, contexte);
      const solde = tresorerie(contexte, scierie.id);
      const plancher = plancherDeTresorerie(scierie);
      if (!peutAcheter(solde, plancher, urgence)) continue;
      const montants = new Map<number, Centimes>();
      const candidats = catalogue.filter((lot) => interesse(lot, scierie)).flatMap((lot) => {
        const limite = limiteM3(lot, scierie, urgence);
        const offre = offreSousPli(limite, plancherObserveM3(lot, marche, contexte.jourDeJeu), nombre('concurrents_depart'));
        if (offre === null || offre <= 0) return [];
        montants.set(lot.id, auLot(offre, lot));
        return [{ lot: lot.id, limite: auLot(limite, lot), offre: auLot(offre, lot) }];
      });
      const budget = disponible(solde, plancher, engagements(contexte, scierie.id));
      for (const id of choisirLots(candidats, budget)) offrir(scierie.id, id, montants.get(id)!);
    }
    // D-0288 P7 : l'industrie prend tout ce qui n'est pas sciable, à son prix.
    for (const lot of catalogue.filter(sansSciage)) {
      const montant = auLot(valeurDuLotM3(lot, null), lot);
      if (montant > 0) offrir(industrielDuLot(lot), lot.id, montant);
    }
  }

  const industrielDuLot = (lot: LotSurPied) => monde().industriels[lot.id % monde().industriels.length];

  // ---------------------------------------------------------------- gré à gré

  // D-0184 (B15) : un propriétaire dont la trésorerie passe sous le seuil d'alerte est
  // pressé de vendre. Rien d'autre ne le presse encore : aucun aléa personnel n'est chiffré
  // (k_besoin vaut 0, D-0285) et le bois sur pied ne se dégrade pas.
  function urgenceDuVendeur(lot: LotSurPied, contexte: ContexteDePas): number {
    const seuil = monde().chargesMensuelles[lot.vendeur] * nombre('plancher_tresorerie_bot_mois');
    return seuil > 0 ? urgenceTresorerie(tresorerie(contexte, lot.vendeur), seuil) : 0;
  }

  // null : pas d'accord. Le nombre de contre-propositions est borné (D-0142).
  function negocier(lot: LotSurPied, acheteur: Position, vendeur: Position): number | null {
    let offre = prixDuMoment('acheteur', acheteur);
    if (offre <= 0) return null;
    if (monde().unites[lot.unite].proprietaire.archetype === 'A1') {
      return a1AccepteLaSollicitation(offre, vendeur.limite, nombre('prime_sollicitation_A1')) ? offre : null;
    }
    for (let echange = 0; echange <= nombre('echanges_max'); echange++) {
      const [cote, position] = echange % 2 === 0 ? (['vendeur', vendeur] as const) : (['acheteur', acheteur] as const); // constante : chacun son tour
      const reponse = repondre(cote, position, offre);
      if (reponse.action === 'refuse') return null;
      if (reponse.action === 'accepte') return offre;
      offre = reponse.prix;
    }
    return null;
  }

  function prospecter(scierie: Scierie, echecs: Record<string, number>, contexte: ContexteDePas): void {
    const urgence = urgenceDeLaScierie(scierie, contexte);
    if (!prendLInitiative(urgence, nombre('seuil_initiative'), { archetype: 'scierie', boisDeChauffage: false })) return;
    const solde = tresorerie(contexte, scierie.id);
    const plancher = plancherDeTresorerie(scierie);
    if (!peutAcheter(solde, plancher, urgence)) return;

    let budget = disponible(solde, plancher, engagements(contexte, scierie.id));
    const { lots, indices } = contexte.lire<EtatDuMarche>('marche');
    const positionDAchat = (limite: number, estimation: number): Position => ({
      espoir: Math.min(limite, espoir('acheteur', estimation, estimation, nombre('ecart_espoir'))),
      limite,
      urgence,
      caractere: caractere(scierie.id, contexte),
    });
    const cle = (lot: LotSurPied) => `${scierie.id}:${lot.id}`;
    const candidats = lots
      .filter((lot) => lot.enGreAGre && lot.enVenteDepuis !== null && interesse(lot, scierie))
      .filter((lot) => echecs[cle(lot)] === undefined || peutRelancer(echecs[cle(lot)], contexte.jourDeJeu, nombre('delai_relance_jours')))
      .map((lot) => ({ lot, limite: limiteM3(lot, scierie, urgence), estimation: Math.round(estimationM3(lot, indices)) }))
      .filter((c) => c.limite > 0)
      .map((c) => ({ ...c, acheteur: positionDAchat(c.limite, c.estimation) }))
      // I-0061 §2 : elle ne propose jamais plus que sa trésorerie disponible.
      .filter(({ lot, acheteur }) => auLot(prixDuMoment('acheteur', acheteur), lot) <= budget)
      .sort((a, b) => b.limite - b.estimation - (a.limite - a.estimation) || a.lot.id - b.lot.id);

    for (const { lot, acheteur, estimation } of destinataires(candidats, nombre('propositions_max_par_tour'))) {
      const presse = urgenceDuVendeur(lot, contexte);
      const vendeur = {
        espoir: espoir('vendeur', estimation, estimation, nombre('ecart_espoir')),
        limite: limiteProprietaire(estimation, nombre('remise_max_proprietaire'), presse),
        urgence: presse,
        caractere: caractere(lot.vendeur, contexte),
      };
      const prixM3 = negocier(lot, acheteur, vendeur);
      const prix = prixM3 === null ? 0 : auLot(prixM3, lot);
      if (prix <= 0 || prix > budget) {
        echecs[cle(lot)] = contexte.jourDeJeu;
        continue;
      }
      budget -= prix;
      contexte.ordonner('marche', { type: 'conclure', lot: lot.id, acheteur: scierie.id, prix });
    }
  }

  function vendreALIndustrie(contexte: ContexteDePas): void {
    const lots = contexte.lire<EtatDuMarche>('marche').lots.filter((l) => l.enGreAGre && l.enVenteDepuis !== null && sansSciage(l));
    for (const lot of lots) {
      const prix = auLot(valeurDuLotM3(lot, null), lot);
      if (prix > 0) contexte.ordonner('marche', { type: 'conclure', lot: lot.id, acheteur: industrielDuLot(lot), prix });
    }
  }

  return {
    nom: 'bots',
    rythme: 'jour',
    etape: 'bots',
    etatInitial: (): EtatDesBots => ({ echecs: {} }),
    agir(etat, contexte) {
      const { jourDeJeu } = contexte;
      const delai = nombre('delai_relance_jours');
      // Un échec plus vieux que le délai de relance ne sert plus à rien.
      const echecs = Object.fromEntries(Object.entries((etat as EtatDesBots).echecs).filter(([, jour]) => !peutRelancer(jour, jourDeJeu, delai)));
      if (estPremierJourDuMois(jourDeJeu)) deciderLesCoupes(contexte);
      if (estJourDeSeance(jourDeJeu, monde(), p)) offrirEnSeance(contexte);
      for (const scierie of monde().scieries) prospecter(scierie, echecs, contexte);
      vendreALIndustrie(contexte);
      return { echecs };
    },
  };
}
