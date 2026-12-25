// Module « bots » : ce que les propriétaires et les acheteurs décident chaque jour.
//
// D-0184 (I-0061) : §8 le propriétaire décide de couper ; §5 l'acheteur offre sous pli ;
// §6 un acheteur pressé va voir les vendeurs, et le prix se négocie en peu d'échanges.

import type { Centimes } from '../argent/argent';
import { a1AccepteLaSollicitation } from '../bots/coupes';
import { disponible, peutAcheter } from '../bots/comptes';
import { destinataires, offreDeLaScierie, peutRelancer, prendLInitiative } from '../bots/gre-a-gre';
import { coutArretEvite, limiteProprietaire, limiteScierie, urgenceStock, urgenceTresorerie } from '../bots/limites';
import { reactionAuStock } from '../bots/vie-des-scieries';
import { espoir, prixDuMoment, repondre, type Position } from '../bots/moule';
import { choisirLots, offreSousPli } from '../bots/seance';
import { depuisM3, versM3, type Volume } from '../foret/grandeurs';
import type { ContexteDePas, ModuleDuNoyau } from '../ordonnanceur/ordonnanceur';
import { lireNombre, lireTable, valeurDeLaTable, type Parametres } from '../parametres';
import { estPremierJourDeLAnnee, estPremierJourDuMois, premierJourDuMois } from '../temps/calendrier';
import { estimer, volumeTotal, type Composant } from './coupes';
import { creerCoupesDesProprietaires } from './coupes-des-proprietaires';
import { acheteurs, estJourDeSeance, lotsDeLaSeance, prixDemande, type EtatDuMarche, type LotSurPied } from './marche-du-bois';
import { lignesDAchat, limiteDeLaConsigneM3 } from './achats-du-scieur';
import { prochaineEcheance, type EtatDesEmprunts } from './emprunts';
import { promisParLeJoueur } from './commandes-de-foret';
import { estSaisie, exploitantDe, scieriesOuvertes } from './exploitants';
import { coutDuTrajet, type Monde, type Scierie } from './monde';
import { caractere, EXTERIEUR, payerPlusTard, tresorerie, tresorerieLibre } from './ordres';
import type { EtatDeLExploitation } from './chantiers';
import { creerMarcheDesSciages } from './marche-des-sciages';
import { creerExterieurDuBassin } from './exterieur-du-bassin';
import type { EtatDesScieries } from './sciage';
import { lotsDuParc, type EtatDesStocks } from './stocks-et-transport';
import type { QualiteSciable } from './valeurs';
import { creerValeurDesScieries } from './valeur-des-scieries';

export interface EtatDesBots {
  // Jour du dernier échec, par « acheteur:lot » : on ne relance pas tout de suite.
  echecs: Record<string, number>;
  // Multiplicateur des chances de coupe de l'année en cours ; null avant le premier calcul.
  rythmeDesCoupes: number | null;
  // Bois au câble mis en vente depuis le début de l'année (D-0300 P3).
  vendueAuCable: Volume;
  // Bois rond acheté hors du bassin depuis le 1er janvier, par scierie, en m³ (D-0321 P2).
  acheteDehorsM3: Record<string, number>;
}

const JOURS_PAR_AN = 365; // constante : année de jeu, D-0183
const MOIS_PAR_AN = 12; // constante : calendrier
const JOURS_PAR_MEMOIRE = 7; // constante : jours d'une semaine

export function creerBots(monde: () => Monde, p: Parametres): ModuleDuNoyau {
  const nombre = (nom: string) => lireNombre(p, nom);

  const proprietaires = creerCoupesDesProprietaires(monde, p);
  const valeurs = creerValeurDesScieries(p);
  const marcheDesSciages = creerMarcheDesSciages(monde, p);
  const exterieur = creerExterieurDuBassin(monde, p);

  // Une scierie saisie finit de scier son bois, sans en racheter.
  const quiAchetent = ({ lire }: ContexteDePas) => scieriesOuvertes(lire, monde()).filter((s) => !estSaisie(lire, s.id));

  // Ce que rapporte un m³ de bois rond arrivé à la scierie, sciage payé.
  function valeurAuParcM3(essence: string, qualite: QualiteSciable, scierie: Scierie, { lire }: ContexteDePas): number {
    const scie = monde().essences[essence].scie!;
    const { prixM3 } = marcheDesSciages.debouche(scie, qualite, lire<EtatDesScieries>('scierie').sciages);
    return scie.partSciee * prixM3 - scie.partTransformee * scierie.coutTransformationM3 + scie.connexesM3;
  }

  // Valeur d'un m³ du lot une fois scié ou vendu à l'industrie, frais déduits.
  function valeurDuLotM3(lot: LotSurPied, scierie: Scierie | null, contexte: ContexteDePas): number {
    const trajet = scierie === null ? 0 : coutDuTrajet(monde(), scierie.distancesM[lot.unite]);
    const valeur = lot.composants.reduce((total, c) => {
      const essence = monde().essences[c.essence];
      if (scierie === null || c.usage === 'industrie' || essence.scie === undefined) return total + versM3(c.volume) * essence.prixIndustrieM3;
      const { qualites, chargeCamionM3 } = essence;
      const netM3 = (q: QualiteSciable) => valeurAuParcM3(c.essence, q, scierie, contexte) - trajet / chargeCamionM3;
      // Le rebut ne se scie pas : il se revend au bord de la route.
      const moyenM3 = qualites.Q1 * netM3('Q1') + qualites.Q2 * netM3('Q2') + qualites.Q3 * netM3('Q3') + qualites.rebut * essence.prixIndustrieM3;
      return total + versM3(c.volume) * moyenM3;
    }, 0);
    return Math.round(valeur / versM3(volumeTotal(lot.composants))) - lot.exploitationM3;
  }

  const exploitant = (scierie: Scierie, contexte: ContexteDePas) => exploitantDe(contexte.lire, monde(), scierie);

  // La consigne C2 du joueur, si c'est sa scierie et qu'il l'a réglée.
  const consigneDe = (scierie: Scierie, contexte: ContexteDePas) => (exploitant(scierie, contexte) === monde().joueur ? lignesDAchat(contexte.lire, monde().joueur, p) : null);

  // D-0243 P1 : la grande ligne ne scie que des résineux.
  function interesse(lot: LotSurPied, scierie: Scierie, contexte: ContexteDePas): boolean {
    // Le joueur ne s'achète pas ses propres coupes.
    if (lot.vendeur === exploitant(scierie, contexte)) return false;
    const aScier = lot.composants.filter((c) => c.usage === 'sciage');
    if (aScier.length === 0) return false;
    return scierie.ligne !== 'grande_canter' || aScier.every((c) => monde().essences[c.essence].groupe === 'resineux');
  }

  const sansSciage = (lot: LotSurPied) => lot.composants.every((c) => c.usage === 'industrie');

  function couverture(scierie: Scierie, contexte: ContexteDePas) {
    const { lots } = contexte.lire<EtatDesStocks>('stocks');
    const { bois } = contexte.lire<EtatDeLExploitation>('exploitation');
    const acheteur = exploitant(scierie, contexte);
    const stock = lots.reduce((s, l) => (l.proprietaire === acheteur ? s + l.volume : s), 0);
    const attendu = bois.filter((b) => b.acheteur === acheteur).reduce((s, b) => s + volumeTotal(b.composants.filter((c) => c.usage === 'sciage')), 0);
    return {
      stockM3: versM3(stock),
      achetesNonLivresM3: versM3(attendu),
      contratsAttendusM3: 0,
      consommationJourM3: versM3(valeurs.consommationJour(scierie, contexte.jourDeJeu, contexte.lire)),
    };
  }

  const joursDeStockCible = valeurDeLaTable(lireTable(p, 'jours_stock_cible'), 'scierie', 'jours_stock_cible');
  const urgenceDeLaScierie = (scierie: Scierie, contexte: ContexteDePas): number => urgenceStock(joursDeStockCible, couverture(scierie, contexte));

  // D-0317 P4 [CONTRAT PROPOSÉ] : ce que voit la scierie, c'est le bois coupé, au bord de la route et à
  // son parc. Au-dessus de sa cible, elle ne rachète ce mois-ci qu'une part de ce qu'elle scie, et
  // revend les coupes intactes qui dépassent sa prévision, les dernières achetées d'abord.
  function reaction(scierie: Scierie, contexte: ContexteDePas) {
    const { lire, jourDeJeu } = contexte;
    const acheteur = exploitant(scierie, contexte);
    const parJour = versM3(valeurs.consommationJour(scierie, jourDeJeu, lire));
    const parAn = parJour * JOURS_PAR_AN;
    const stock = versM3(lire<EtatDesStocks>('stocks').lots.reduce((s, l) => (l.proprietaire === acheteur ? s + l.volume : s), 0));
    const cible = parJour * joursDeStockCible;
    const { bois, chantiers } = lire<EtatDeLExploitation>('exploitation');
    const enCours = new Set(chantiers.chantiers.filter((c) => c.equipe !== undefined).map((c) => c.id));
    const enForet = bois.filter((b) => b.acheteur === acheteur && !b.enVente);
    const intactes = enForet.filter((b) => !b.entame && !enCours.has(b.id));
    const r = reactionAuStock(stock, cible, parAn / MOIS_PAR_AN, parAn, intactes.map((b) => ({ id: String(b.id), ou: 'coupe_en_foret' })));
    return { plafondDuMoisM3: stock > cible ? r.achatsMensuelsM3 : Infinity, previsionA12MoisM3: r.previsionA12MoisM3, enForet, revendables: new Set(r.lotsRevendables) };
  }

  const aScierM3 = (composants: Composant[]) => versM3(volumeTotal(composants.filter((c) => c.usage === 'sciage')));

  function revendreDesCoupes(scierie: Scierie, contexte: ContexteDePas): void {
    // Le joueur décide lui-même de son bois.
    if (exploitant(scierie, contexte) === monde().joueur) return;
    const { previsionA12MoisM3, enForet, revendables } = reaction(scierie, contexte);
    let enTropM3 = enForet.reduce((s, b) => s + aScierM3(b.composants), 0) - previsionA12MoisM3;
    for (const bois of [...enForet].sort((a, b) => b.id - a.id)) {
      const m3 = aScierM3(bois.composants);
      if (m3 === 0 || m3 > enTropM3 || !revendables.has(String(bois.id))) continue;
      enTropM3 -= m3;
      contexte.ordonner('exploitation', { type: 'remettre_en_vente', id: bois.id });
      contexte.ordonner('marche', { type: 'remettre_en_vente', bois });
    }
  }

  function coutDUnArretM3(scierie: Scierie, { jourDeJeu, lire }: ContexteDePas): Centimes {
    const chargesFixesDuJour = (valeurs.chargesFixesDuMois(scierie, jourDeJeu, lire) * MOIS_PAR_AN) / JOURS_PAR_AN;
    return coutArretEvite(chargesFixesDuJour, versM3(valeurs.consommationJour(scierie, jourDeJeu, lire)));
  }

  function limiteM3(lot: LotSurPied, scierie: Scierie, urgence: number, contexte: ContexteDePas): number {
    const lignes = consigneDe(scierie, contexte);
    if (lignes !== null) return limiteDeLaConsigneM3(lot, lignes, monde(), contexte.lire);
    const valeur = valeurDuLotM3(lot, scierie, contexte);
    const arret = coutDUnArretM3(scierie, contexte);
    // Seul le bois qu'elle sciera évite un arrêt : le bois d'industrie du lot n'y change rien.
    const partSciable = volumeTotal(lot.composants.filter((c) => c.usage === 'sciage')) / volumeTotal(lot.composants);
    return limiteScierie(valeur, Math.max(0, valeur) * nombre('marge_cible'), arret * partSciable, urgence);
  }

  // Un bot garde quelques mois de charges d'avance. Le joueur part avec bien moins : sa scierie
  // garde de quoi payer tout ce qui est déjà engagé, et rien de plus (R-37).
  function plancherDeTresorerie(scierie: Scierie, contexte: ContexteDePas): Centimes {
    const { lire } = contexte;
    if (exploitant(scierie, contexte) !== monde().joueur) return Math.round((monde().tresoreriesDeDepart[scierie.id] * nombre('plancher_tresorerie_bot_mois')) / nombre('tresorerie_depart_bot_mois'));
    const chaqueMois = lire<EtatDesEmprunts>('emprunts').prets.reduce((s, pret) => s + prochaineEcheance(pret), valeurs.chargesFixesDuMois(scierie, contexte.jourDeJeu, lire));
    const enForet = lire<EtatDeLExploitation>('exploitation').bois.filter((b) => b.acheteur === monde().joueur).reduce((s, b) => s + depensesDApres(b.composants, b.coutM3, b.unite, scierie), 0);
    const recu = lire<EtatDesStocks>('stocks').lots.filter((l) => l.proprietaire === monde().joueur).reduce((s, l) => s + versM3(l.volume) * coutDeSciageM3(l.essence, scierie), 0);
    return Math.round(promisParLeJoueur(lire, monde()) + chaqueMois * nombre('horizon_engagements_mois') + enForet + recu);
  }

  const coutDeSciageM3 = (essence: string, scierie: Scierie) => (monde().essences[essence].scie?.partTransformee ?? 0) * scierie.coutVariableM3;

  // Ce qu'une coupe achetée coûte encore avant la première vente de sciages : travaux,
  // transport et sciage. Le bois d'industrie se vend au bord de la route.
  function depensesDApres(composants: Composant[], travauxM3: Centimes, unite: number, scierie: Scierie): Centimes {
    const trajet = coutDuTrajet(monde(), scierie.distancesM[unite]);
    return composants.reduce((s, c) => {
      const m3 = c.usage === 'sciage' ? travauxM3 + trajet / monde().essences[c.essence].chargeCamionM3 + coutDeSciageM3(c.essence, scierie) : Math.max(0, travauxM3 - monde().essences[c.essence].prixIndustrieM3);
      return s + versM3(c.volume) * m3;
    }, 0);
  }

  // Le joueur réserve tout le bois qu'il doit, même à une échéance lointaine.
  const horizonDesEngagements = (acheteur: string) => (acheteur === monde().joueur ? Infinity : nombre('horizon_engagements_mois'));

  // Un bot a son plancher pour ces dépenses.
  const suitesDeLAchat = (lot: LotSurPied, scierie: Scierie, contexte: ContexteDePas): Centimes =>
    (exploitant(scierie, contexte) === monde().joueur ? Math.round(depensesDApres(lot.composants, lot.exploitationM3, lot.unite, scierie)) : 0);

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

    for (const scierie of quiAchetent(contexte)) {
      const urgence = urgenceDeLaScierie(scierie, contexte);
      const acheteur = exploitant(scierie, contexte);
      const solde = tresorerie(contexte, monde(), acheteur);
      const plancher = plancherDeTresorerie(scierie, contexte);
      if (!peutAcheter(solde, plancher, urgence)) continue;
      const montants = new Map<number, Centimes>();
      const candidats = catalogue.filter((lot) => interesse(lot, scierie, contexte)).flatMap((lot) => {
        const limite = limiteM3(lot, scierie, urgence, contexte);
        const offre = offreSousPli(limite, plancherObserveM3(lot, marche, contexte.jourDeJeu), nombre('concurrents_depart'));
        if (offre === null || offre <= 0) return [];
        montants.set(lot.id, auLot(offre, lot));
        const suites = suitesDeLAchat(lot, scierie, contexte);
        return [{ lot: lot.id, limite: auLot(limite, lot) + suites, offre: auLot(offre, lot) + suites }];
      });
      const budget = disponible(tresorerieLibre(contexte, monde(), acheteur, horizonDesEngagements(acheteur)), plancher, 0);
      const deCeMois = marche.ventes.filter((v) => v.acheteur === acheteur && v.jour >= premierJourDuMois(contexte.jourDeJeu)).reduce((s, v) => s + v.aScierM3, 0);
      // Une consigne dit déjà combien acheter.
      let resteM3 = consigneDe(scierie, contexte) === null ? reaction(scierie, contexte).plafondDuMoisM3 - deCeMois : Infinity;
      for (const id of choisirLots(candidats, budget)) {
        const m3 = aScierM3(catalogue.find((lot) => lot.id === id)!.composants);
        if (m3 > resteM3) continue;
        resteM3 -= m3;
        offrir(acheteur, id, montants.get(id)!);
      }
    }
    // D-0288 P7 : l'industrie prend tout ce qui n'est pas sciable, à son prix.
    for (const lot of catalogue.filter(sansSciage)) {
      const montant = auLot(valeurDuLotM3(lot, null, contexte), lot);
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
    return seuil > 0 ? urgenceTresorerie(tresorerie(contexte, monde(), lot.vendeur), seuil) : 0;
  }

  // Le joueur a fixé son prix d'avance : il n'en bouge pas.
  function positionDuJoueur(lot: LotSurPied): Position {
    const prixM3 = Math.ceil(lot.prixMinimum! / versM3(lot.volumeAnnonce)) + 1;
    return { espoir: prixM3, limite: prixM3, urgence: 0, caractere: 1 };
  }

  // null : pas d'accord. Le nombre de contre-propositions est borné (D-0142).
  function negocier(lot: LotSurPied, acheteur: Position, vendeur: Position): number | null {
    let offre = prixDuMoment('acheteur', acheteur);
    if (offre <= 0) return null;
    if (lot.prixMinimum === undefined && lot.revente === undefined && monde().unites[lot.unite].proprietaire.archetype === 'A1') {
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
    // Une consigne réglée se tient toute seule ; sinon, seule une scierie qui va manquer de bois sollicite.
    const surConsigne = consigneDe(scierie, contexte) !== null;
    if (!surConsigne && !prendLInitiative(urgence, nombre('seuil_initiative'), { archetype: 'scierie', boisDeChauffage: false })) return;
    const acheteur = exploitant(scierie, contexte);
    const solde = tresorerie(contexte, monde(), acheteur);
    const plancher = plancherDeTresorerie(scierie, contexte);
    if (!peutAcheter(solde, plancher, urgence)) return;

    let budget = disponible(tresorerieLibre(contexte, monde(), acheteur, horizonDesEngagements(acheteur)), plancher, 0);
    const { lots, indices } = contexte.lire<EtatDuMarche>('marche');
    const positionDAchat = (limite: number, estimation: number): Position => ({
      espoir: Math.min(limite, espoir('acheteur', estimation, estimation, nombre('ecart_espoir'))),
      limite,
      urgence,
      caractere: caractere(scierie.id, contexte.graine, p),
    });
    const cle = (lot: LotSurPied) => `${scierie.id}:${lot.id}`;
    const payable = (lot: LotSurPied, limite: number) => Math.floor(offreDeLaScierie(limite, Math.max(0, budget - suitesDeLAchat(lot, scierie, contexte)) / versM3(lot.volumeAnnonce)));
    const candidats = lots
      .filter((lot) => lot.enGreAGre && lot.enVenteDepuis !== null && interesse(lot, scierie, contexte))
      .filter((lot) => echecs[cle(lot)] === undefined || peutRelancer(echecs[cle(lot)], contexte.jourDeJeu, nombre('delai_relance_jours')))
      .map((lot) => ({ lot, limite: payable(lot, limiteM3(lot, scierie, urgence, contexte)), estimation: Math.round(estimationM3(lot, indices)) }))
      .filter((c) => c.limite > 0)
      .sort((a, b) => b.limite - b.estimation - (a.limite - a.estimation) || a.lot.id - b.lot.id);

    for (const { lot, limite, estimation } of destinataires(candidats, nombre('propositions_max_par_tour'))) {
      const presse = urgenceDuVendeur(lot, contexte);
      const demande = prixDemande(estimation, lot.seancesPassees, p);
      const vendeur = lot.prixMinimum !== undefined ? positionDuJoueur(lot) : {
        espoir: espoir('vendeur', demande, demande, nombre('ecart_espoir')),
        limite: Math.min(demande, limiteProprietaire(estimation, nombre('remise_max_proprietaire'), presse)),
        urgence: presse,
        caractere: caractere(lot.vendeur, contexte.graine, p),
      };
      // L'argent promis aux lots précédents n'est plus disponible.
      const prixM3 = negocier(lot, positionDAchat(payable(lot, limite), estimation), vendeur);
      const prix = prixM3 === null ? 0 : auLot(prixM3, lot);
      const suites = suitesDeLAchat(lot, scierie, contexte);
      if (prix <= 0 || prix + suites > budget || prix < (lot.prixMinimum ?? 0)) {
        echecs[cle(lot)] = contexte.jourDeJeu;
        continue;
      }
      budget -= prix + suites;
      contexte.ordonner('marche', { type: 'conclure', lot: lot.id, acheteur, prix });
    }
  }

  // D-0321 P2 : une scierie qui va manquer de bois, et que le bassin n'a pas servie, en fait venir de
  // l'extérieur. Rend ce qu'elle a acheté, en m³. Une consigne du joueur ne porte que sur les coupes du bassin.
  function acheterDehors(scierie: Scierie, dejaAcheteM3: number, contexte: ContexteDePas): number {
    const { lire } = contexte;
    const besoins = couverture(scierie, contexte);
    const urgence = urgenceStock(joursDeStockCible, besoins);
    if (consigneDe(scierie, contexte) !== null || !prendLInitiative(urgence, nombre('seuil_initiative'), { archetype: 'scierie', boisDeChauffage: false })) return 0;
    const acheteur = exploitant(scierie, contexte);
    const plancher = plancherDeTresorerie(scierie, contexte);
    if (!peutAcheter(tresorerie(contexte, monde(), acheteur), plancher, urgence)) return 0;

    const manqueM3 = besoins.consommationJourM3 * joursDeStockCible - besoins.stockM3 - besoins.achetesNonLivresM3;
    const placeM3 = versM3(scierie.capaciteParc - lotsDuParc(lire<EtatDesStocks>('stocks'), acheteur).reduce((s, l) => s + l.volume, 0));
    const volumeM3 = Math.min(manqueM3, placeM3, exterieur.resteAchetableM3(besoins.consommationJourM3, dejaAcheteM3));
    const arret = coutDUnArretM3(scierie, contexte);
    const achat = exterieur.lotDuDehors(scierie, volumeM3, (essence, qualite) => {
      const valeur = Math.round(valeurAuParcM3(essence, qualite, scierie, contexte));
      return limiteScierie(valeur, Math.max(0, valeur) * nombre('marge_cible'), arret, urgence);
    });
    if (achat === null) return 0;
    const { montant, bois } = achat;
    const sciage = acheteur === monde().joueur ? bois.reduce((s, b) => s + b.volumeM3 * coutDeSciageM3(b.essence, scierie), 0) : 0;
    if (montant + sciage > disponible(tresorerieLibre(contexte, monde(), acheteur, horizonDesEngagements(acheteur)), plancher, 0)) return 0;
    contexte.ordonner('stocks', { type: 'livrer_de_l_exterieur', scierie: scierie.rang, arrivages: bois.map(({ essence, qualite, volumeM3: m3, prixM3 }) => ({ proprietaire: acheteur, essence, qualite, volume: depuisM3(m3), coutM3: prixM3 })) });
    payerPlusTard(contexte, valeurDeLaTable(lireTable(p, 'delai_paiement_jours'), 'bois_rond', 'delai_paiement_jours'), { de: acheteur, vers: EXTERIEUR, montant, motif: { poste: 'achat_de_bois' } });
    return achat.volumeM3;
  }

  function vendreALIndustrie(contexte: ContexteDePas): void {
    const lots = contexte.lire<EtatDuMarche>('marche').lots.filter((l) => l.enGreAGre && l.enVenteDepuis !== null && sansSciage(l));
    for (const lot of lots) {
      const prix = auLot(valeurDuLotM3(lot, null, contexte), lot);
      if (prix > 0 && prix >= (lot.prixMinimum ?? 0)) contexte.ordonner('marche', { type: 'conclure', lot: lot.id, acheteur: industrielDuLot(lot), prix });
    }
  }

  return {
    nom: 'bots',
    rythme: 'jour',
    etape: 'bots',
    etatInitial: (): EtatDesBots => ({ echecs: {}, rythmeDesCoupes: null, vendueAuCable: 0, acheteDehorsM3: {} }),
    agir(etat, contexte) {
      const { jourDeJeu } = contexte;
      const delai = nombre('delai_relance_jours');
      // Un échec plus vieux que le délai de relance ne sert plus à rien.
      const echecs = Object.fromEntries(Object.entries((etat as EtatDesBots).echecs).filter(([, jour]) => !peutRelancer(jour, jourDeJeu, delai)));
      let { rythmeDesCoupes, vendueAuCable } = etat as EtatDesBots;
      if (rythmeDesCoupes === null || estPremierJourDeLAnnee(jourDeJeu)) rythmeDesCoupes = proprietaires.rythmeDeLAnnee(contexte);
      if (estPremierJourDeLAnnee(jourDeJeu)) vendueAuCable = 0;
      const acheteDehorsM3 = estPremierJourDeLAnnee(jourDeJeu) ? {} : { ...(etat as EtatDesBots).acheteDehorsM3 };
      if (estPremierJourDuMois(jourDeJeu)) {
        vendueAuCable = proprietaires.deciderLesCoupes(rythmeDesCoupes, vendueAuCable, contexte);
        for (const scierie of quiAchetent(contexte)) revendreDesCoupes(scierie, contexte);
      }
      if (estJourDeSeance(jourDeJeu, monde(), p)) offrirEnSeance(contexte);
      for (const scierie of quiAchetent(contexte)) {
        prospecter(scierie, echecs, contexte);
        const dejaM3 = acheteDehorsM3[scierie.id] ?? 0;
        const achetesM3 = acheterDehors(scierie, dejaM3, contexte);
        if (achetesM3 > 0) acheteDehorsM3[scierie.id] = dejaM3 + achetesM3;
      }
      vendreALIndustrie(contexte);
      return { echecs, rythmeDesCoupes, vendueAuCable, acheteDehorsM3 };
    },
  };
}
