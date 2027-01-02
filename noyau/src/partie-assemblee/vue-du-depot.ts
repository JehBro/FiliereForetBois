// Ce que le joueur voit de ses dépôts, et de quoi en construire un (V5, D-0330, D-0332, D-0333).

import type { Centimes } from '../argent/argent';
import type { TerrainDeDepot } from '../economie/depot';
import { laBanque } from '../economie/preteurs';
import { versM3 } from '../foret/grandeurs';
import type { EtatPartie } from '../ordonnanceur/ordonnanceur';
import { lireNombre, type Parametres } from '../parametres';
import { creerAidesAuxChablis } from './aides-aux-chablis';
import { enPeriodeHumide } from './arrets-de-chantier';
import { disponibleDuJoueur, type LireModule } from './commandes-de-foret';
import { consignesDuJoueur, type EtatDesConsignes } from './consignes-du-joueur';
import { capaciteOuverteM3, creerReglesDuDepot, depotsDuJoueur, distanceVersLaScierieM, enlevementsDeLaConsigne, parcelleDuDepot, renforcementsDuJoueur, surfaceAmenageeM2, volumeAuDepot,
  type DepotDuJoueur, type Enlevements, type SorteDeDepot,
} from './depot-du-joueur';
import { creerVerificationDuDepot, parcellePossible, prixDuRenforcement, terrainDuLieu, type RefusDeDepot } from './depots-de-la-partie';
import { scieriesDuJoueur } from './exploitants';
import { enKm, type Monde } from './monde';
import { creerPatrimoineDuJoueur } from './patrimoine-du-joueur';
import { metresARenforcer } from './places-de-depot';
import type { EtatDesForets } from './proprietes';
import type { EtatDesStocks } from './stocks-et-transport';
import { creerVentesAuBordDeLaRoute, type BoisAuBordDeLaRoute } from './ventes-au-bord-de-la-route';
import { creerReglesDeVoyage, MODULE_DES_VOYAGES, voyagesDuLot, type EtatDesVoyages, type VoyagePlanifie } from './voyages-reserves';
import { AUTOMATIQUE, JOURS_PAR_SEMAINE, lignesDeLaSemaine, lundisAPlanifier, type NiveauDuPlan, type SemaineAFixer } from './programme';
import { creerPropositionsDeCamions } from './propositions-de-camions';
import type { EtatDesPlans } from './sciage';

const M2_PAR_HA = 10_000; // constante : unité de surface

type Lieu = { x: number; y: number };

export interface DepotVu<Date = number> {
  id: number;
  sorte: SorteDeDepot;
  terrain: TerrainDeDepot;
  // La parcelle qui porte une place en forêt.
  unite: number | null;
  lieu: Lieu;
  capaciteM3: number;
  volumeM3: number;
  // Ce qui attend son autorisation.
  aOuvrir: { capaciteM3: number; le: Date }[];
  valeurCentimes: Centimes;
  // Ce qu'en donnerait un acheteur ; null quand il ne se vend pas seul.
  reventeCentimes: Centimes | null;
  refusDeRevente: RefusDeDepot | null;
  // Surface qui peut encore être empierrée.
  reserveM2: number;
  kmDeMaScierie: number | null;
}

export interface TarifsDuDepot {
  arrosageCentimesM2: Centimes;
  // Par m³ de bois : posé, gardé un an, repris.
  horsForet: { entree: Centimes; garde: Centimes; sortie: Centimes };
  enForet: { entree: Centimes; garde: Centimes; sortie: Centimes };
}

export interface VueDuDepot<Date = number> {
  depots: DepotVu<Date>[];
  // Le bois de tous ses dépôts, par essence et qualité (D-0326 P4).
  bois: BoisAuBordDeLaRoute[];
  // Où acheter un terrain ; son rang est celui du bassin.
  terrains: (Lieu & { site: number; terrain: TerrainDeDepot })[];
  // Ses parcelles au bord d'une route empierrée, sans place de dépôt encore.
  parcelles: (Lieu & { unite: number })[];
  prix: { terrainM2: Record<TerrainDeDepot, Centimes>; empierrementCentimesM2: Centimes; m3ParM2: number } & Record<SorteDeDepot, TarifsDuDepot>;
  // Ce que l'État paie par m² de dépôt arrosé, après une tempête de scénario ; 0 le reste du temps.
  aideCentimesM2: Centimes;
  surfaceMaxM2: number;
  autorisation: { auDelaDeM3: number; mois: number };
  conservationArroseAns: number;
  porteeDuDebardeurM: number;
  disponibleCentimes: Centimes;
  // Ce que la banque prêterait déjà sans le dépôt, qui sert lui-même de garantie.
  empruntableCentimes: Centimes;
  dureeDuPretAnnees: [min: number, max: number];
  // D-0332 P2 : son bois coupé qui attend sur une piste, et si les camions y passent aujourd'hui.
  surPiste: { volumeM3: number; unites: number[]; pistesFermees: boolean };
  // Ses parcelles trop loin d'une route empierrée.
  dessertes: { unite: number; metres: number; prixCentimes: Centimes; entretienParAnCentimes: Centimes }[];
  // Ce que dit la consigne C4.
  enlevements: Enlevements;
  aUneScierie: boolean;
  voyages: VueDesVoyages<Date>;
}

// D-0326 P6 : les camions du transporteur, réservés d'avance.
export interface VueDesVoyages<Date = number> {
  // Son bois coupé qui attend, parcelle par parcelle ; prix null si les camions n'ont nulle part où le porter.
  parcelles: { unite: number; volumeM3: number; voyages: number; tarifCentimes: Centimes | null; surPiste: boolean }[];
  // Les jours où le transporteur a encore des camions à réserver ; `numero` est le jour de jeu.
  jours: { numero: number; jour: Date; places: number }[];
  reservations: { id: number; unite: number; jour: Date; voyages: number; coutCentimes: Centimes; annulable: boolean }[];
  annulations: number;
  memoireSemaines: number;
  // U-0147. Seules les semaines que l'on peut réserver en entier.
  plan: { niveau: NiveauDuPlan; semaines: SemaineDeCamions<Date>[] };
}

export interface SemaineDeCamions<Date = number> extends SemaineAFixer<VoyagePlanifie, Date> {
  // Les camions à réserver chaque jour, ceux que le joueur y a déjà compris.
  jours: { numero: number; jour: Date; places: number }[];
}

export function creerVueDuDepot(monde: () => Monde, p: Parametres) {
  const regles = creerReglesDuDepot(p);
  const ventes = creerVentesAuBordDeLaRoute(monde, p);
  const aides = creerAidesAuxChablis(monde, p);
  const patrimoine = creerPatrimoineDuJoueur(monde, p);
  const verification = creerVerificationDuDepot(monde, p, (lire) => disponibleDuJoueur(lire, monde()));
  const tarifs = (sorte: SorteDeDepot): TarifsDuDepot => ({
    arrosageCentimesM2: regles.prixDeLAmenagement(sorte, 1) - regles.prixDeLAmenagement('sec', 1),
    horsForet: regles.parM3(sorte, false),
    enForet: regles.parM3(sorte, true),
  });

  function vu(depot: DepotDuJoueur, jour: number, lire: LireModule): DepotVu {
    const distances = scieriesDuJoueur(lire, monde()).map((s) => enKm(distanceVersLaScierieM(depot, s.rang, monde())));
    const unite = parcelleDuDepot(depot);
    return {
      id: depot.id,
      sorte: depot.sorte,
      terrain: terrainDuLieu(depot.lieu, monde()),
      unite,
      lieu: 'site' in depot.lieu ? { x: monde().sitesDeDepot[depot.lieu.site].x, y: monde().sitesDeDepot[depot.lieu.site].y } : monde().unites[depot.lieu.unite].centre,
      capaciteM3: capaciteOuverteM3(depot, jour, monde().stockParM2DeDepot),
      volumeM3: versM3(volumeAuDepot(lire<EtatDesStocks>('stocks').lots, depot.id)),
      aOuvrir: depot.amenagements.filter((a) => a.ouvreLe > jour).map((a) => ({ capaciteM3: regles.capaciteM3(a.surfaceM2), le: a.ouvreLe })),
      valeurCentimes: depot.foncier + regles.equipementComptable(depot, jour),
      reventeCentimes: unite === null ? depot.foncier + regles.reventeDeLEquipement(depot, jour) : null,
      refusDeRevente: verification.refusDeRevendre(depot.id, lire),
      reserveM2: Math.max(0, Math.min(verification.reserveM2(depot, lire), Math.floor(regles.capaciteMaxM3 / regles.capaciteM3(1)) - surfaceAmenageeM2(depot))),
      kmDeMaScierie: distances.length === 0 ? null : Math.min(...distances),
    };
  }

  const voyages = creerReglesDeVoyage(monde, p);
  const proposerDesCamions = creerPropositionsDeCamions(monde, p);

  function vueDesVoyages(jour: number, lire: LireModule): VueDesVoyages {
    const attend = voyages.boisCoupe(lire);
    const parcelles = [...new Set(attend.map((l) => l.unite))].map((unite) => {
      const lots = attend.filter((l) => l.unite === unite);
      return {
        unite, volumeM3: versM3(lots.reduce((s, l) => s + l.volume, 0)), voyages: lots.reduce((s, l) => s + voyagesDuLot(l, monde()), 0),
        tarifCentimes: voyages.tarifDepuis(unite, lire), surPiste: lots.some((l) => l.surPiste === true),
      };
    });
    return {
      parcelles,
      jours: voyages.joursPossibles(jour).map((j) => ({ numero: j, jour: j, places: voyages.placesLe(j, jour, lire) })).filter((j) => j.places > 0),
      reservations: lire<EtatDesVoyages>(MODULE_DES_VOYAGES).reservations.map(({ tarif, ...r }) => ({ ...r, coutCentimes: r.voyages * tarif, annulable: r.jour > jour })),
      annulations: voyages.annulationsRetenues(lire, jour),
      memoireSemaines: voyages.memoireSemaines,
      plan: planDeCamions(jour, lire),
    };
  }

  function planDeCamions(jour: number, lire: LireModule): VueDesVoyages['plan'] {
    const programme = lire<EtatDesPlans>('plans').camions;
    const semaines = lundisAPlanifier('camions', jour, p).map((lundi) => ({ lundi, fixee: lignesDeLaSemaine(programme, lundi) !== null }));
    const propositions = proposerDesCamions(semaines.filter((s) => !s.fixee).map((s) => s.lundi), jour, lire);
    const { reservations } = lire<EtatDesVoyages>(MODULE_DES_VOYAGES);
    return {
      niveau: (programme ?? AUTOMATIQUE).niveau,
      semaines: semaines.map(({ lundi, fixee }) => {
        const reserves = reservations.filter((r) => r.jour > jour && r.jour >= lundi && r.jour < lundi + JOURS_PAR_SEMAINE).map(({ unite, jour: le, voyages: nombre }) => ({ unite, jour: le, voyages: nombre }));
        const jours = voyages.joursPossibles(jour).filter((j) => j >= lundi && j < lundi + JOURS_PAR_SEMAINE)
          .map((j) => ({ numero: j, jour: j, places: voyages.placesLe(j, jour, lire) + reserves.filter((r) => r.jour === j).reduce((somme, r) => somme + r.voyages, 0) })).filter((j) => j.places > 0);
        return { du: lundi, lundi, jours, lignes: fixee ? reserves : null, proposition: [...reserves, ...(propositions.get(lundi) ?? [])] };
      }),
    };
  }

  return function vueDuDepot(etat: EtatPartie): VueDuDepot {
    const lire: LireModule = <T>(module: string) => etat.modules[module] as T;
    const jour = etat.jourCourant;
    const depots = depotsDuJoueur(lire);
    const siennes = patrimoine.foretsDuJoueur(lire<EtatDesForets>('forets'));
    const sitesPris = new Set(depots.map((d) => ('site' in d.lieu ? d.lieu.site : -1)));
    const parcellesPrises = new Set(depots.map(parcelleDuDepot));
    const surPiste = lire<EtatDesStocks>('stocks').lots.filter((l) => l.proprietaire === monde().joueur && l.surPiste === true);
    return {
      depots: depots.map((d) => vu(d, jour, lire)),
      bois: ventes.aVendre('depot', jour, lire),
      terrains: monde().sitesDeDepot.map((lieu, site) => ({ ...lieu, site })).filter(({ site }) => !sitesPris.has(site)),
      parcelles: siennes.filter((unite) => parcellePossible(unite, monde(), lire) && !parcellesPrises.has(unite)).map((unite) => ({ ...monde().unites[unite].centre, unite })),
      prix: {
        // Au m², un prix agricole n'est pas un nombre entier de centimes : le client l'arrondit après coup.
        terrainM2: { parcelle_du_joueur: 0, agricole: regles.prixDuTerrain(M2_PAR_HA, 'agricole') / M2_PAR_HA, zone_activite: regles.prixDuTerrain(1, 'zone_activite') },
        empierrementCentimesM2: regles.prixDeLAmenagement('sec', 1),
        m3ParM2: regles.capaciteM3(1),
        sec: tarifs('sec'),
        arrose: tarifs('arrose'),
      },
      aideCentimesM2: aides.auStockage(true, regles.prixDeLAmenagement('arrose', 1), regles.capaciteM3(1), jour),
      surfaceMaxM2: Math.floor(regles.capaciteMaxM3 / regles.capaciteM3(1)),
      autorisation: { auDelaDeM3: regles.seuilM3, mois: regles.delaiMois },
      conservationArroseAns: lireNombre(p, 'duree_suspension_arrose'),
      porteeDuDebardeurM: monde().distanceDebardageMaxM,
      disponibleCentimes: disponibleDuJoueur(lire, monde()),
      empruntableCentimes: patrimoine.capaciteDEmprunt(lire, jour),
      dureeDuPretAnnees: laBanque(p).duree_ans,
      surPiste: {
        volumeM3: versM3(surPiste.reduce((s, l) => s + l.volume, 0)),
        unites: [...new Set(surPiste.map((l) => l.unite))],
        pistesFermees: enPeriodeHumide(lire, monde(), jour),
      },
      dessertes: siennes.flatMap((unite) => {
        const metres = metresARenforcer(unite, monde(), renforcementsDuJoueur(lire));
        return metres === 0 ? [] : [{ unite, metres, prixCentimes: prixDuRenforcement(metres, monde()), entretienParAnCentimes: regles.entretienDeLaDesserteParAn(prixDuRenforcement(metres, monde())) }];
      }),
      enlevements: enlevementsDeLaConsigne(consignesDuJoueur(lire<EtatDesConsignes>('consignes'), monde().joueur, p)),
      aUneScierie: scieriesDuJoueur(lire, monde()).length > 0,
      voyages: vueDesVoyages(jour, lire),
    };
  };
}
