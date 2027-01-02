// Module « depot_du_joueur » : construire, agrandir et revendre un dépôt, payer sa garde, renforcer une
// desserte (D-0330, D-0332 point 2, D-0333 point 1). Les règles et les prix sont dans depot-du-joueur.ts.
//
// Une place en forêt suit sa parcelle : elle ne se vend pas sans elle.

import { creerAidesAuxChablis } from './aides-aux-chablis';
import { depuisEuros, type Centimes } from '../argent/argent';
import { agrandissementPossible, type TerrainDeDepot } from '../economie/depot';
import type { EtatDeLaForet } from '../foret/module-croissance';
import { versM3 } from '../foret/grandeurs';
import type { CommandeDatee, ContexteDePas, ModuleDuNoyau, Ordre } from '../ordonnanceur/ordonnanceur';
import type { Parametres } from '../parametres';
import { estPremierJourDuMois } from '../temps/calendrier';
import { enPeriodeHumide } from './arrets-de-chantier';
import type { LireModule } from './commandes-de-foret';
import { creerReglesDuDepot, depotsDuJoueur, MODULE_DU_DEPOT, parcelleDuDepot, renforcementsDuJoueur, surfaceAmenageeM2, volumeAuDepot,
  type Amenagement, type DepotDuJoueur, type EtatDesDepots, type LieuDuDepot, type SorteDeDepot,
} from './depot-du-joueur';
import { creerVerificationDesPrets, lirePretDemande, type RefusDePret } from './emprunts';
import type { Monde } from './monde';
import { annoncer, EXTERIEUR, payer } from './ordres';
import { metresARenforcer } from './places-de-depot';
import type { EtatDesForets, PretDemande } from './proprietes';
import type { EtatDesStocks } from './stocks-et-transport';

const MOIS_PAR_AN = 12; // constante : calendrier

interface Construction {
  type: 'construire_un_depot';
  sorte: SorteDeDepot;
  lieu: LieuDuDepot;
  // Surface à empierrer.
  surfaceM2: number;
  // Terrain à acheter ; ce qui dépasse la surface empierrée reste en réserve. Sans objet en forêt.
  terrainM2: number;
  // Gagé sur le dépôt (D-0333 P1).
  pret: PretDemande | null;
}
interface Agrandissement {
  type: 'agrandir_un_depot';
  depot: number;
  surfaceM2: number;
  pret: PretDemande | null;
}
export type CommandeDeDepot = Construction | Agrandissement | { type: 'revendre_un_depot'; depot: number } | { type: 'renforcer_la_desserte'; unite: number };

export type RefusDeDepot =
  | 'surface_hors_bornes' | 'emplacement_impossible' | 'tresorerie_insuffisante' | 'depot_inconnu' | 'pas_de_reserve'
  | 'depot_pas_vide' | 'depot_en_foret' | 'desserte_deja_bonne' | 'pas_a_vous' | RefusDePret;

const estUneSurface = (x: unknown): x is number => Number.isSafeInteger(x) && (x as number) > 0;
const estUnRang = (x: unknown): x is number => Number.isSafeInteger(x) && (x as number) >= 0;

function lireLieu(recu: unknown): LieuDuDepot | null {
  const { site, unite } = (recu ?? {}) as Record<string, unknown>;
  if (estUnRang(site) && unite === undefined) return { site };
  return estUnRang(unite) && site === undefined ? { unite } : null;
}

// Réduit la demande reçue à ce qui est attendu ; null si elle est illisible.
export function lireCommandeDeDepot(recu: unknown): CommandeDeDepot | null {
  const { type, sorte, lieu, surfaceM2, terrainM2, depot, unite, pret } = (recu ?? {}) as Record<string, unknown>;
  if (type === 'revendre_un_depot') return estUnRang(depot) ? { type, depot } : null;
  if (type === 'renforcer_la_desserte') return estUnRang(unite) ? { type, unite } : null;
  const demande = pret === undefined || pret === null ? null : lirePretDemande(pret);
  if ((demande === null && pret) || !estUneSurface(surfaceM2)) return null;
  if (type === 'agrandir_un_depot') return estUnRang(depot) ? { type, depot, surfaceM2, pret: demande } : null;
  const ou = lireLieu(lieu);
  if (type !== 'construire_un_depot' || (sorte !== 'sec' && sorte !== 'arrose') || ou === null || !estUneSurface(terrainM2)) return null;
  return { type, sorte, lieu: ou, surfaceM2, terrainM2, pret: demande };
}

export const terrainDuLieu = (lieu: LieuDuDepot, monde: Monde): TerrainDeDepot => ('unite' in lieu ? 'parcelle_du_joueur' : monde.sitesDeDepot[lieu.site].terrain);

// Une parcelle du joueur où il peut ouvrir une place : au bord d'une route empierrée.
export function parcellePossible(unite: number, monde: Monde, lire: LireModule): boolean {
  const { acquises, saisies } = lire<EtatDesForets>('forets');
  return acquises[unite] === monde.joueur && !saisies.includes(unite) && monde.unites[unite].bordeUneRoute;
}

export function creerVerificationDuDepot(monde: () => Monde, p: Parametres, disponible: (lire: LireModule) => Centimes) {
  const regles = creerReglesDuDepot(p);
  const prets = creerVerificationDesPrets(monde, p);
  const surfaceDeLaParcelle = (lire: LireModule, unite: number) => lire<EtatDeLaForet>('croissance').unites[unite].surfaceM2;

  function refusDePaiement(prix: Centimes, pret: PretDemande | null, jour: number, lire: LireModule): RefusDeDepot | null {
    const emprunte = pret?.montant ?? 0;
    if (emprunte > prix) return 'plafond_emprunt_depasse';
    if (prix > disponible(lire) + emprunte) return 'tresorerie_insuffisante';
    return pret === null ? null : prets.refusDuPret(pret, prix, jour, lire);
  }

  function refusDeConstruire({ sorte, lieu, surfaceM2, terrainM2, pret }: Construction, jour: number, lire: LireModule): RefusDeDepot | null {
    if (regles.capaciteM3(surfaceM2) > regles.capaciteMaxM3) return 'surface_hors_bornes';
    if ('unite' in lieu) {
      if (monde().unites[lieu.unite] === undefined || !parcellePossible(lieu.unite, monde(), lire)) return 'emplacement_impossible';
      // Une parcelle n'a qu'une place ; elle s'agrandit.
      if (depotsDuJoueur(lire).some((d) => parcelleDuDepot(d) === lieu.unite)) return 'emplacement_impossible';
      if (surfaceM2 >= surfaceDeLaParcelle(lire, lieu.unite)) return 'surface_hors_bornes';
      return refusDePaiement(regles.prixDeLAmenagement(sorte, surfaceM2), pret, jour, lire);
    }
    if (monde().sitesDeDepot[lieu.site] === undefined || depotsDuJoueur(lire).some((d) => 'site' in d.lieu && d.lieu.site === lieu.site)) return 'emplacement_impossible';
    if (terrainM2 < surfaceM2 || regles.capaciteM3(terrainM2) > regles.capaciteMaxM3) return 'surface_hors_bornes';
    return refusDePaiement(regles.prixDuTerrain(terrainM2, terrainDuLieu(lieu, monde())) + regles.prixDeLAmenagement(sorte, surfaceM2), pret, jour, lire);
  }

  function refusDAgrandir({ depot: id, surfaceM2, pret }: Agrandissement, jour: number, lire: LireModule): RefusDeDepot | null {
    const depot = depotsDuJoueur(lire).find((d) => d.id === id);
    if (depot === undefined) return 'depot_inconnu';
    if (regles.capaciteM3(surfaceAmenageeM2(depot) + surfaceM2) > regles.capaciteMaxM3) return 'surface_hors_bornes';
    const reserve = parcelleDuDepot(depot) === null ? 'reserve_achetee_au_depart' : 'propre_parcelle';
    if (!agrandissementPossible(surfaceM2 <= reserveM2(depot, lire) ? reserve : null)) return 'pas_de_reserve';
    return refusDePaiement(regles.prixDeLAmenagement(depot.sorte, surfaceM2), pret, jour, lire);
  }

  // D-0333 P1 : ce qui peut encore être empierré, sur le terrain acheté ou dans sa propre parcelle.
  function reserveM2(depot: DepotDuJoueur, lire: LireModule): number {
    const parcelle = parcelleDuDepot(depot);
    return parcelle === null ? depot.terrainM2 - surfaceAmenageeM2(depot) : Math.floor(surfaceDeLaParcelle(lire, parcelle)) - 1;
  }

  function refusDeRevendre(id: number, lire: LireModule): RefusDeDepot | null {
    const depot = depotsDuJoueur(lire).find((d) => d.id === id);
    if (depot === undefined) return 'depot_inconnu';
    if (parcelleDuDepot(depot) !== null) return 'depot_en_foret';
    return volumeAuDepot(lire<EtatDesStocks>('stocks').lots, id) > 0 ? 'depot_pas_vide' : null;
  }

  function refusDeRenforcer(unite: number, lire: LireModule): RefusDeDepot | null {
    const { acquises, saisies } = lire<EtatDesForets>('forets');
    if (acquises[unite] !== monde().joueur || saisies.includes(unite)) return 'pas_a_vous';
    const metres = metresARenforcer(unite, monde(), renforcementsDuJoueur(lire));
    if (metres === 0) return 'desserte_deja_bonne';
    return prixDuRenforcement(metres, monde()) > disponible(lire) ? 'tresorerie_insuffisante' : null;
  }

  function refus(commande: CommandeDeDepot, jour: number, lire: LireModule): RefusDeDepot | null {
    switch (commande.type) {
      case 'construire_un_depot': return refusDeConstruire(commande, jour, lire);
      case 'agrandir_un_depot': return refusDAgrandir(commande, jour, lire);
      case 'revendre_un_depot': return refusDeRevendre(commande.depot, lire);
      case 'renforcer_la_desserte': return refusDeRenforcer(commande.unite, lire);
    }
  }

  return { refus, reserveM2, refusDeRevendre };
}

export const prixDuRenforcement = (metres: number, monde: Monde): Centimes => depuisEuros(metres * monde.recolte.coutDeCreationParM('route_empierree'));

export function creerDepotsDuJoueur(monde: () => Monde, p: Parametres, refus: ReturnType<typeof creerVerificationDuDepot>['refus']): ModuleDuNoyau {
  const regles = creerReglesDuDepot(p);
  const aides = creerAidesAuxChablis(monde, p);
  const depenser = (contexte: ContexteDePas, montant: Centimes, poste: 'achat_de_terrain' | 'achat_de_depot' | 'depot' | 'renforcement_de_desserte' | 'entretien_de_la_desserte', unite: number | null = null) => {
    if (montant > 0) payer(contexte, { de: monde().joueur, vers: EXTERIEUR, montant, motif: { poste, ...(unite === null ? {} : { unite }) } });
  };

  // Empierre une surface de plus. En forêt, elle sort de la production. L'aide de l'État
  // ne change pas la valeur du dépôt (D-0376) ; elle est notée pour l'impôt.
  function amenager(depot: DepotDuJoueur, surfaceM2: number, contexte: ContexteDePas): DepotDuJoueur {
    const { jourDeJeu } = contexte;
    const prix = regles.prixDeLAmenagement(depot.sorte, surfaceM2);
    const parcelle = parcelleDuDepot(depot);
    const aide = aides.auStockage(depot.sorte === 'arrose', prix, regles.capaciteM3(surfaceM2), jourDeJeu);
    depenser(contexte, prix, 'achat_de_depot');
    if (aide > 0) payer(contexte, { de: EXTERIEUR, vers: monde().joueur, montant: aide, motif: { poste: 'aide_au_stockage' } });
    if (parcelle !== null) contexte.ordonner('croissance', { type: 'sortir_de_la_production', unite: parcelle, surfaceM2 });
    const amenagement: Amenagement = { surfaceM2, achete: { jour: jourDeJeu, prix }, ...(aide > 0 ? { aide } : {}), ouvreLe: jourDeJeu + regles.delaiJours(surfaceAmenageeM2(depot) + surfaceM2) };
    annoncer(contexte, { unite: parcelle, nom: amenagement.ouvreLe === jourDeJeu ? 'depot_ouvert' : 'depot_a_autoriser', montant: prix + (depot.amenagements.length === 0 ? depot.foncier : 0) });
    return { ...depot, amenagements: [...depot.amenagements, amenagement], ...(parcelle === null ? {} : { terrainM2: surfaceAmenageeM2(depot) + surfaceM2 }) };
  }

  const emprunter = (pret: PretDemande | null, depot: number, contexte: ContexteDePas) => {
    if (pret !== null) contexte.ordonner('emprunts', { type: 'signer', pret, gage: { bien: 'depot', numero: depot } });
  };

  function construire(etat: EtatDesDepots, { sorte, lieu, surfaceM2, terrainM2, pret }: Construction, contexte: ContexteDePas): EtatDesDepots {
    const id = etat.dernierDepot + 1;
    emprunter(pret, id, contexte);
    const foncier = regles.prixDuTerrain(terrainM2, terrainDuLieu(lieu, monde()));
    depenser(contexte, foncier, 'achat_de_terrain');
    const depot = amenager({ id, sorte, lieu, terrainM2, foncier, amenagements: [] }, surfaceM2, contexte);
    return { ...etat, dernierDepot: id, depots: [...etat.depots, depot] };
  }

  function agrandir(etat: EtatDesDepots, { depot: id, surfaceM2, pret }: Agrandissement, contexte: ContexteDePas): EtatDesDepots {
    emprunter(pret, id, contexte);
    return { ...etat, depots: etat.depots.map((d) => (d.id === id ? amenager(d, surfaceM2, contexte) : d)) };
  }

  // D-0333 P1 : le terrain part à son prix, l'équipement au prix de l'occasion.
  function ceder(etat: EtatDesDepots, ids: number[], nom: 'depot_revendu' | 'depot_saisi', contexte: ContexteDePas): EtatDesDepots {
    for (const depot of etat.depots.filter((d) => ids.includes(d.id))) {
      const equipement = regles.reventeDeLEquipement(depot, contexte.jourDeJeu);
      for (const [montant, poste] of [[depot.foncier, 'vente_de_terrain'], [equipement, 'vente_de_depot']] as const) if (montant > 0) payer(contexte, { de: EXTERIEUR, vers: monde().joueur, montant, motif: { poste } });
      annoncer(contexte, { unite: null, nom, montant: depot.foncier + equipement });
    }
    return { ...etat, depots: etat.depots.filter((d) => !ids.includes(d.id)) };
  }

  function revendre(etat: EtatDesDepots, id: number, contexte: ContexteDePas): EtatDesDepots {
    const depot = etat.depots.find((d) => d.id === id)!;
    const prix = depot.foncier + regles.reventeDeLEquipement(depot, contexte.jourDeJeu);
    const suivant = ceder(etat, [id], 'depot_revendu', contexte);
    contexte.ordonner('emprunts', { type: 'bien_vendu', gage: { bien: 'depot', numero: id }, prix });
    return suivant;
  }

  function renforcer(etat: EtatDesDepots, unite: number, contexte: ContexteDePas): EtatDesDepots {
    const metres = metresARenforcer(unite, monde(), etat.renforcements);
    const prix = prixDuRenforcement(metres, monde());
    depenser(contexte, prix, 'renforcement_de_desserte', unite);
    annoncer(contexte, { unite, nom: 'desserte_renforcee', montant: prix });
    return { ...etat, renforcements: [...etat.renforcements, { unite, metres, achete: { jour: contexte.jourDeJeu, prix } }] };
  }

  // Une parcelle partie emporte sa place de dépôt : le bois du joueur retourne au bord des routes.
  function laisserAvecLaParcelle(etat: EtatDesDepots, contexte: ContexteDePas): EtatDesDepots {
    const { acquises } = contexte.lire<EtatDesForets>('forets');
    const partie = (unite: number | null) => unite !== null && acquises[unite] !== monde().joueur;
    const perdus = etat.depots.filter((d) => partie(parcelleDuDepot(d))).map((d) => d.id);
    if (perdus.length > 0) contexte.ordonner('stocks', { type: 'vider_les_depots', depots: perdus, saisis: false });
    const renforcements = etat.renforcements.filter((r) => !partie(r.unite));
    return perdus.length === 0 && renforcements.length === etat.renforcements.length ? etat : { ...etat, depots: etat.depots.filter((d) => !perdus.includes(d.id)), renforcements };
  }

  // Le premier du mois, ce que coûte le bois gardé.
  function payerLaGarde(depots: DepotDuJoueur[], contexte: ContexteDePas): void {
    const { lots } = contexte.lire<EtatDesStocks>('stocks');
    const parAn = depots.reduce((s, d) => s + versM3(volumeAuDepot(lots, d.id)) * regles.parM3(d.sorte, parcelleDuDepot(d) !== null).garde, 0);
    depenser(contexte, Math.round(parAn / MOIS_PAR_AN), 'depot');
  }

  function entretenirLesDessertes({ renforcements }: EtatDesDepots, contexte: ContexteDePas): void {
    for (const { unite, achete } of renforcements) depenser(contexte, Math.round(regles.entretienDeLaDesserteParAn(achete.prix) / MOIS_PAR_AN), 'entretien_de_la_desserte', unite);
  }

  // D-0332 P2 : le joueur sait que du bois à lui est bloqué, dès que les pistes se ferment.
  function direCeQuiEstBloque(contexte: ContexteDePas): void {
    const { lire, jourDeJeu } = contexte;
    if (!enPeriodeHumide(lire, monde(), jourDeJeu) || enPeriodeHumide(lire, monde(), jourDeJeu - 1)) return;
    const bloque = lire<EtatDesStocks>('stocks').lots.find((l) => l.proprietaire === monde().joueur && l.surPiste === true);
    if (bloque !== undefined) annoncer(contexte, { unite: bloque.unite, nom: 'bois_bloque_sur_piste' });
  }

  return {
    nom: MODULE_DU_DEPOT,
    rythme: 'jour',
    etape: 'reglementation',
    etatInitial: (): EtatDesDepots => ({ dernierDepot: 0, depots: [], renforcements: [] }),
    agir(recu, contexte) {
      const etat = laisserAvecLaParcelle(recu as EtatDesDepots, contexte);
      direCeQuiEstBloque(contexte);
      for (const { amenagements } of etat.depots) {
        // Un aménagement sans autorisation à attendre a déjà été annoncé.
        if (amenagements.some((a) => a.ouvreLe === contexte.jourDeJeu && a.ouvreLe > a.achete.jour)) annoncer(contexte, { unite: null, nom: 'depot_ouvert' });
      }
      if (estPremierJourDuMois(contexte.jourDeJeu)) {
        payerLaGarde(etat.depots, contexte);
        entretenirLesDessertes(etat, contexte);
      }
      return etat;
    },
    // Le contenu a été lu à la réception (lireCommandeDeDepot).
    appliquerCommande(recu, commande: CommandeDatee, contexte) {
      const etat = recu as EtatDesDepots;
      const demande = commande as unknown as CommandeDeDepot;
      if (refus(demande, contexte.jourDeJeu, contexte.lire) !== null) {
        annoncer(contexte, { unite: null, nom: 'commande_sans_effet' });
        return etat;
      }
      switch (demande.type) {
        case 'construire_un_depot': return construire(etat, demande, contexte);
        case 'agrandir_un_depot': return agrandir(etat, demande, contexte);
        case 'revendre_un_depot': return revendre(etat, demande.depot, contexte);
        case 'renforcer_la_desserte': return renforcer(etat, demande.unite, contexte);
      }
    },
    // Reçu de la banque.
    executerOrdre: (etat, ordre: Ordre, contexte) => ceder(etat as EtatDesDepots, ordre.depots as number[], 'depot_saisi', contexte),
  };
}
