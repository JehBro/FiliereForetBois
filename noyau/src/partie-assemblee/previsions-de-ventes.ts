// Le bois qui se vendra dans les 12 prochains mois (U-0129, D-0155, D-0156, D-0171 F1).
//
// Mes coupes et celles déjà au catalogue sont connues. Le reste s'estime d'après les forêts prêtes à couper
// et les habitudes de leurs propriétaires, sans simuler ni le marché ni les aléas. Une estimation est floue :
// son écart est tiré une fois pour ce bois et ce mois, et ne change pas d'un affichage à l'autre.

import { creerDebouchesExterieurs } from '../bots/debouches-exterieurs';
import { chablisAVendre } from '../foret/chablis';
import { depuisM3, versM3 } from '../foret/grandeurs';
import type { EtatDeLaForet, UniteForestiere } from '../foret/module-croissance';
import { creerHasard, deriverGraine, tirerEntier } from '../hasard/hasard';
import { NOMBRE_DE_MOTS_32 } from '../hasard/mots32';
import { lireNombre, lireTable, valeurDeLaTable, type Parametres } from '../parametres';
import { partDesLotsPresentesQuiSeVend } from '../marche/part-vendue-en-seance';
import { creerEstimation, volumeAnnonce } from '../recolte/estimation';
import { departsParMois, partQuiPartEnUnMois, partRetireeEnUnMois, type SuiviDeLAttente } from '../supply/attente';
import type { ClasseQualite } from '../supply/stocks';
import { debutDeLAnnee, moisPlusTard, positionDansLAnnee, premierJourDuMois } from '../temps/calendrier';
import type { EtatDesAutorisations } from './autorisations';
import { boisDuLot } from './achats-du-scieur';
import type { EtatDesBots } from './bots';
import { calendrierDuJoueur } from './calendrier-de-coupes';
import type { LireModule } from './commandes-de-foret';
import { boisDeLaCoupe, COUPE_DES_CHABLIS, coupePossible, peutPasserEnSeance, sciagesParClasse, volumeTotal, type Composant, type Coupe, type ChoixDEclaircie } from './coupes';
import { creerCoupesDesProprietaires } from './coupes-des-proprietaires';
import { coupeDuJoueur, sorteDeLaCoupe, type SorteDeCoupe } from './coupes-du-joueur';
import { uniteExpertisee } from './expertises';
import { leJoueurVend } from './gestion-pour-autrui';
import { attendUnAcheteur, estJourDeSeance, estPublic, type EtatDuMarche, type LotSurPied } from './marche-du-bois';
import { sePeutCouper, type Monde } from './monde';
import { creerPlanDeGestion } from './plan-de-gestion';
import type { EtatDesForets } from './proprietes';
import { creerSecteurs, type Secteur } from './secteurs';
import type { Archetype } from './valeurs';

export interface BoisPrevu {
  // Rang du mois où il se vend ; 0 pour le mois en cours.
  mois: number;
  secteur: Secteur;
  essence: string;
  // Sinon, c'est une estimation.
  auCatalogue: boolean;
  aScierM3: number;
  industrieM3: number;
  // Le bois à scier, par classe de diamètre des arbres.
  parClasseM3: Record<string, number>;
}

export interface MaCoupePrevue<Date = number> {
  unite: number;
  sorte: SorteDeCoupe;
  // `au_plan` : inscrite au plan de gestion, pas encore mise en vente.
  // `au_calendrier` : le joueur a choisi son mois.
  etat: 'en_vente' | 'attend_l_autorisation' | 'au_calendrier' | 'au_plan';
  // Jour de la séance ou de la réponse ; pour une coupe du plan, le début de son année. null : elle se vend dès aujourd'hui.
  le: Date | null;
  // null : la forêt n'est pas expertisée.
  volumeM3: number | null;
}

// D-0390 : l'écart entre une prévision et ce qui arrive, mesuré sur des parties jouées, en part. Il est plus
// grand pour un mois seul que pour toute la période.
export interface MargeDUnePrevision {
  mois: number;
  total: number;
}

export interface PrevisionsDeVentes<Date = number> {
  // Le premier jour de chaque mois.
  mois: Date[];
  bois: BoisPrevu[];
  marge: MargeDUnePrevision;
  classesDeDiametre: string[];
  // Ce que donne d'ordinaire le bois à scier de chaque essence.
  qualites: Record<string, Record<ClasseQualite, number>>;
  mesCoupes: MaCoupePrevue<Date>[];
}

interface BoisDUneCoupe {
  composants: Composant[];
  sciages: { essence: string; classe: string; m3: number }[];
}

interface MiseEnVente {
  le: number;
  // Part de la coupe mise en vente ce jour-là.
  part: number;
  enSeance: boolean;
}

export interface ContexteDePrevision {
  lire: LireModule;
  jourDeJeu: number;
  graine: number;
}

export const MOIS_PREVUS = 12; // constante : D-0156, horizon du forestier et du scieur
const JOURS_ENTRE_SEANCES_AU_PLUS = 400; // constante : technique, plus d'une année de recherche

export const moisAVenir = (jour: number, nombre: number): number[] => Array.from({ length: nombre }, (_, rang) => moisPlusTard(premierJourDuMois(jour), rang));

export const margeMesuree = (quoi: 'ventes' | 'transports', p: Parametres): MargeDUnePrevision => {
  const marges = lireTable(p, 'marge_prevision');
  const lire = (periode: string) => valeurDeLaTable(marges, `${quoi}_${periode}`, 'marge_prevision');
  return { mois: lire('1_mois'), total: lire(quoi === 'ventes' ? '12_mois' : '6_mois') };
};

// D-0392 P3 : quand part un bois qui commence à attendre, d'après les mois passés de la partie.
export function creerDeparts(attente: SuiviDeLAttente | undefined, jour: number, nombreDeMois: number) {
  const passes = attente?.passes ?? [];
  const partParMois = partQuiPartEnUnMois(passes);
  const partRetiree = partRetireeEnUnMois(passes);
  const fin = moisPlusTard(premierJourDuMois(jour), 1);
  const partDuMoisEnCours = (fin - jour) / (fin - premierJourDuMois(jour));
  return (entreeAuRang: number) => departsParMois(entreeAuRang, nombreDeMois, partParMois, partDuMoisEnCours, partRetiree);
}

// D-0304 P4 : le flou d'une estimation est l'erreur du niveau succinct, sans expertise de ces forêts.
const ecartDuFlou = (p: Parametres): number => creerEstimation(p).ecartTypeDEstimation(valeurDeLaTable(lireTable(p, 'erreur_estimation'), 'defaut', 'erreur_estimation'), false);

// D-0171 F1 : une graine par acteur, cible et date.
export function facteurDeFlou(cible: string, moisVise: number, { graine }: Pick<ContexteDePrevision, 'graine'>, monde: Monde, p: Parametres): number {
  let hasard = creerHasard(deriverGraine(graine, `prevision:${monde.joueur}:${cible}`, moisVise));
  const uniforme = () => {
    const { valeur, etat } = tirerEntier(hasard, 0, NOMBRE_DE_MOTS_32 - 1);
    hasard = etat;
    return valeur / NOMBRE_DE_MOTS_32;
  };
  return versM3(volumeAnnonce(depuisM3(1), ecartDuFlou(p), { uniforme }));
}

export function creerPrevisionsDeVentes(monde: () => Monde, p: Parametres) {
  const proprietaires = creerCoupesDesProprietaires(monde, p);
  const plan = creerPlanDeGestion(monde, p);
  const partFaconnee = creerDebouchesExterieurs(p).partVenteFaconnee('publique', { publique: valeurDeLaTable(lireTable(p, 'part_vente_faconnee'), 'publique', 'part_vente_faconnee') });

  // Chercher les arbres d'une éclaircie coûte cher, et une forêt ne change qu'une fois par mois.
  const coupes = new WeakMap<UniteForestiere, { coupe: Coupe | null }>();
  function prochaineCoupe(unite: UniteForestiere): Coupe | null {
    const connue = coupes.get(unite) ?? { coupe: coupePossible(unite, monde(), p) };
    coupes.set(unite, connue);
    return connue.coupe;
  }

  // Une coupe paraît au catalogue avant sa séance ; un lot public attend une grande séance.
  function seanceApres(jour: number, publique: boolean): number {
    const { ventes } = monde();
    for (let j = jour + ventes.joursDePublication; j < jour + JOURS_ENTRE_SEANCES_AU_PLUS; j++) {
      if (estJourDeSeance(j, monde(), p) && (!publique || ventes.lotPublicAdmis(positionDansLAnnee(j).mois))) return j;
    }
    throw new Error(`aucune séance dans l'année qui suit le jour ${jour}`);
  }

  // De gré à gré, elle se vend dès qu'elle est permise.
  const seVendLe = (lot: LotSurPied, permiseLe: number, jour: number): number => (lot.enSeance ? Math.max(jour, seanceApres(permiseLe, estPublic(lot, monde()))) : Math.max(jour, permiseLe));

  // Exactes : les miennes en vente ou en attente, puis celles que mon plan prévoit d'ici la fin.
  function mesCoupes(lots: LotSurPied[], reponses: Map<number, number>, avant: number, { lire, jourDeJeu: jour }: ContexteDePrevision): MaCoupePrevue[] {
    const forets = lire<EtatDesForets>('forets');
    const { unites } = lire<EtatDeLaForet>('croissance');
    const parCoupe = new Map<string, MaCoupePrevue>();
    for (const lot of lots) {
      const sorte = sorteDeLaCoupe(lot);
      const cle = `${lot.unite}:${sorte}`;
      const attend = lot.enVenteDepuis === null;
      const le = attend ? (reponses.get(lot.id) ?? jour) : lot.enSeance ? seVendLe(lot, lot.enVenteDepuis!, jour) : null;
      parCoupe.set(cle, { unite: lot.unite, sorte, etat: attend ? 'attend_l_autorisation' : 'en_vente', le, volumeM3: (parCoupe.get(cle)?.volumeM3 ?? 0) + versM3(lot.volumeAnnonce) });
    }
    const annoncer = (unite: number, sorte: SorteDeCoupe, etat: MaCoupePrevue['etat'], le: number, eclaircie?: ChoixDEclaircie): void => {
      const cle = `${unite}:${sorte}`;
      if (le >= avant || parCoupe.has(cle)) return;
      const connue = uniteExpertisee(unites[unite], forets, unite);
      const coupe = connue === null ? null : coupeDuJoueur(sorte, connue, monde(), p, eclaircie);
      parCoupe.set(cle, { unite, sorte, etat, le, volumeM3: coupe === null ? null : versM3(volumeTotal(boisDeLaCoupe(coupe, connue!, monde()))) });
    };
    for (const { mois, demande } of calendrierDuJoueur(forets)) annoncer(demande.unite, demande.coupe, 'au_calendrier', mois, demande.eclaircie);
    for (const { unite, sorte, annee } of plan.programmeActuel(forets, jour)) annoncer(unite, sorte, 'au_plan', debutDeLAnnee(annee));
    return [...parCoupe.values()].sort((a, b) => (a.le ?? jour) - (b.le ?? jour) || a.unite - b.unite);
  }

  return function previsionsDeVentes(contexte: ContexteDePrevision): PrevisionsDeVentes {
    const { lire, jourDeJeu: jour } = contexte;
    const { unites } = lire<EtatDeLaForet>('croissance');
    const forets = lire<EtatDesForets>('forets');
    const { lots, retires, attente, seances } = lire<EtatDuMarche>('marche');
    const reponses = new Map(lire<EtatDesAutorisations>('reglementation').demandes.map((d) => [d.lot, d.reponseLe]));
    const secteurDe = creerSecteurs(monde());
    const mois = moisAVenir(jour, MOIS_PREVUS);
    const finDuDernier = moisPlusTard(mois[0], MOIS_PREVUS);
    const rangDuMois = (le: number): number | null => (le >= finDuDernier ? null : mois.filter((debut) => debut <= le).length - 1);
    const prevus = new Map<string, BoisPrevu>();
    const departs = creerDeparts(attente, jour, MOIS_PREVUS);
    const vendueEnSeance = partDesLotsPresentesQuiSeVend(seances?.passes ?? []);

    // La part qui se vend chaque mois. De gré à gré, le bois attend son acheteur. Une séance en vend la part
    // ordinaire (D-0393 P2) ; l'invendu rejoint le bois en attente au début du mois suivant.
    function partsParMois(mises: MiseEnVente[]): number[] {
      const parts = mois.map(() => 0);
      for (const { le, part, enSeance } of mises) {
        const rang = rangDuMois(le);
        if (rang === null) continue;
        const vendue = enSeance ? part * vendueEnSeance : 0;
        parts[rang] += vendue;
        for (const depart of departs(enSeance ? rang + 1 : rang)) parts[depart.rang] += (part - vendue) * depart.part;
      }
      return parts;
    }

    function ajouter(parts: number[], unite: number, auCatalogue: boolean, facteur: number, bois: BoisDUneCoupe): void {
      for (const [rang, part] of parts.entries()) if (part * facteur > 0) ajouterAuMois(rang, unite, auCatalogue, part * facteur, bois);
    }

    function ajouterAuMois(rang: number, unite: number, auCatalogue: boolean, part: number, { composants, sciages }: BoisDUneCoupe): void {
      const secteur = secteurDe(unite);
      const bois = (essence: string): BoisPrevu => {
        const cle = `${rang}|${secteur}|${essence}|${auCatalogue}`;
        const connu = prevus.get(cle) ?? { mois: rang, secteur, essence, auCatalogue, aScierM3: 0, industrieM3: 0, parClasseM3: {} };
        prevus.set(cle, connu);
        return connu;
      };
      for (const { essence, usage, volume } of composants) bois(essence)[usage === 'sciage' ? 'aScierM3' : 'industrieM3'] += versM3(volume) * part;
      for (const { essence, classe, m3 } of sciages) {
        const { parClasseM3 } = bois(essence);
        parClasseM3[classe] = (parClasseM3[classe] ?? 0) + m3 * part;
      }
    }

    function boisDe(coupe: Coupe, unite: UniteForestiere): BoisDUneCoupe {
      const sciages = coupe.chablis
        ? chablisAVendre(unite).flatMap(({ volumeParClasse, essences }) => sciagesParClasse(volumeParClasse, { ...unite, essences }, monde()))
        : sciagesParClasse(coupe.prelevement, unite, monde());
      return { composants: boisDeLaCoupe(coupe, unite, monde()), sciages: sciages.map(({ volume, ...bois }) => ({ ...bois, m3: versM3(volume) })) };
    }

    // Le volume annoncé au catalogue a son erreur d'estimation ; le vrai reste inconnu.
    function ajouterUnLot(lot: LotSurPied, le: number, auCatalogue: boolean): void {
      const rapport = lot.volumeAnnonce / volumeTotal(lot.composants);
      const sciages = Object.entries(lot.revente === undefined ? boisDuLot(lot, monde(), lire) : {}).map(([cle, m3]) => {
        const [essence, classe] = cle.split('|');
        return { essence, classe, m3 };
      });
      const enSeance = lot.enSeance && !attendUnAcheteur(lot);
      ajouter(partsParMois([{ le: enSeance ? le : Math.max(jour, lot.enVenteDepuis ?? le), part: 1, enSeance }]), lot.unite, auCatalogue, rapport, { composants: lot.composants, sciages });
    }

    const duJoueur = (lot: LotSurPied) => leJoueurVend(monde(), forets, lot);
    for (const lot of lots.filter((l) => !duJoueur(l))) {
      if (lot.enVenteDepuis !== null) ajouterUnLot(lot, seVendLe(lot, lot.enVenteDepuis, jour), true);
      else ajouterUnLot(lot, seVendLe(lot, reponses.get(lot.id) ?? jour, jour), false);
    }

    // D-0337 P5 : une forêt dont la coupe est en vente, ou qui change de mains, n'en prépare pas d'autre.
    const occupees = new Set([...lots, ...retires, ...forets.annonces, ...forets.promesses].map((l) => l.unite));
    // `aScier` : sans rien à scier, tout part de gré à gré (D-0407 P2).
    const ceQueFerait = (archetype: Archetype, premierDuMois: number, aScier: boolean): MiseEnVente[] => {
      const publique = archetype === 'publique';
      const abattue = publique ? partFaconnee : 0;
      const enSeance = !aScier ? 0 : (1 - abattue) * monde().ventes.partVendueEnSeance(archetype);
      return [{ le: premierDuMois, part: 1 - enSeance, enSeance: false }, { le: seanceApres(premierDuMois, publique), part: enSeance, enSeance: true }];
    };
    const chances = proprietaires.chancesDeCouper(lire<EtatDesBots>('bots').rythmeDesCoupes ?? 1, { lire });
    const decisionsDe = (archetype: Archetype, aScier: boolean) => ({
      prochaine: partsParMois(ceQueFerait(archetype, mois[1], aScier)),
      toutes: partsParMois(mois.slice(1).flatMap((debut) => ceQueFerait(archetype, debut, aScier))),
    });
    const decisions = new Map([...new Set(chances.map((c) => c.archetype))].map((archetype) => [archetype, { aScier: decisionsDe(archetype, true), industrie: decisionsDe(archetype, false) }]));
    const voie = ({ composants }: BoisDUneCoupe) => (peutPasserEnSeance(composants) ? 'aScier' : 'industrie');
    const archetypes = new Map(chances.map((c) => [c.rang, c.archetype]));

    for (const { rang, archetype, chanceParMois } of chances) {
      if (occupees.has(rang)) continue;
      const unite = unites[rang];
      const sesDecisions = decisions.get(archetype)!;
      // I-0061 B1 : un bois menacé se vend dès le mois suivant.
      if (chablisAVendre(unite).length > 0) {
        const bois = boisDe(COUPE_DES_CHABLIS, unite);
        ajouter(sesDecisions[voie(bois)].prochaine, rang, false, 1, bois);
        continue;
      }
      const coupe = prochaineCoupe(unite);
      if (coupe === null) continue;
      const bois = boisDe(coupe, unite);
      ajouter(sesDecisions[voie(bois)].toutes, rang, false, chanceParMois, bois);
    }
    // Un lot retiré sans acheteur revient quelques mois plus tard (D-0289 P5).
    for (const { unite, partDeLaCoupe, retourLe } of retires) {
      const archetype = archetypes.get(unite);
      const coupe = archetype === undefined ? null : prochaineCoupe(unites[unite]);
      if (coupe === null) continue;
      const bois = boisDe(coupe, unites[unite]);
      ajouter(partsParMois(ceQueFerait(archetype!, Math.max(retourLe, mois[1]), peutPasserEnSeance(bois.composants))), unite, false, partDeLaCoupe, bois);
    }

    const flouter = (bois: BoisPrevu): BoisPrevu => {
      const flou = bois.auCatalogue ? 1 : facteurDeFlou(`ventes:${bois.secteur}:${bois.essence}`, mois[bois.mois], contexte, monde(), p);
      return { ...bois, aScierM3: Math.round(bois.aScierM3 * flou), industrieM3: Math.round(bois.industrieM3 * flou), parClasseM3: Object.fromEntries(Object.entries(bois.parClasseM3).map(([classe, m3]) => [classe, Math.round(m3 * flou)])) };
    };

    return {
      mois,
      bois: [...prevus.values()].map(flouter),
      marge: margeMesuree('ventes', p),
      classesDeDiametre: monde().classesDeDiametre,
      qualites: Object.fromEntries(Object.entries(monde().essences).map(([essence, { qualites }]) => [essence, qualites])),
      mesCoupes: mesCoupes(lots.filter((l) => duJoueur(l) && l.revente === undefined), reponses, finDuDernier, contexte),
    };
  };
}
