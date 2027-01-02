// Les prévisions (U-0129 à U-0131) : ce qui se vendra, ce que ma scierie peut en attendre, ce qui se transportera.
// Textes et nombres, sans dessin. Les volumes viennent du serveur ; ici, on les additionne selon les filtres.

import type { BoisAbattu, PrevisionsDUneScierie, VueDesPrevisions } from '../../../noyau/src/partie-assemblee/vue-des-previsions';
import type { BoisPrevu, MaCoupePrevue } from '../../../noyau/src/partie-assemblee/previsions-de-ventes';
import type { TransportPrevu } from '../../../noyau/src/partie-assemblee/previsions-de-transport';
import { dateEnClair, nomDuMois, type DateDeJeu } from './bassin';
import { indicationDeClasseDeQualite, type ClasseDeQualite } from './charte';
import { nomDeLaParcelle } from './evenements';
import { nomDeLaCoupe, nomDeLEssence, volumeEstime, type Ligne } from './fiche-de-parcelle';
import { m3 } from './depot';
import { repereDeLaCourbe } from './finances';
import { metresCubes } from './marche';
import { montantExact } from './montants';

export type Previsions = VueDesPrevisions<DateDeJeu>;
export type ScieriePrevue = PrevisionsDUneScierie<DateDeJeu>;
type Secteur = BoisPrevu['secteur'];

export const ZONES: Record<Secteur, string> = { nord_ouest: 'Nord-ouest', nord_est: 'Nord-est', sud_ouest: 'Sud-ouest', sud_est: 'Sud-est' };
export const QUALITES: ClasseDeQualite[] = ['Q1', 'Q2', 'Q3', 'rebut'];
export const nomDeLaQualite = (qualite: ClasseDeQualite): string => indicationDeClasseDeQualite(qualite).libelle;

export const CE_QUI_EST_PREVU = 'Le bois déjà au catalogue et celui que les autres propriétaires vendront sans doute, d’après leurs forêts et leurs habitudes. Une coupe présentée en séance ne trouve pas toujours preneur : seule compte la part qui se vend d’ordinaire. Vos propres coupes sont à part, plus bas.';
export const AUCUNE_COUPE_PREVUE = 'Aucune de vos coupes n’est en vente, ni inscrite à votre calendrier ou à votre plan de gestion pour ces douze mois.';
export const CE_QUI_SE_TRANSPORTE = 'Le bois à scier qui part du bord des routes. Le vôtre est exact : il sort de vos chantiers ouverts. Celui des autres est une estimation.';
export const COMMENT_LIRE_LES_ZONES = 'Le bassin est découpé en quatre zones. « À connaître » : le bois n’est pas encore vendu.';
export const COMMENT_LIRE_MA_SCIERIE = 'À gauche, ce que vos coupes et vos contrats doivent apporter, toutes essences et toutes zones ensemble. À droite, le bois sur pied que vous pourriez acheter, selon vos choix.';
export const AUCUN_BOIS_ABATTU = 'Aucun bois coupé ne correspond à ces choix.';

const CENT = 100;
const PAS_DE_LA_MARGE = 5;
const arrondi = (marge: number): number => Math.round((marge * CENT) / PAS_DE_LA_MARGE) * PAS_DE_LA_MARGE;
// D-0390 : la marge mesurée sur des parties jouées.
export const phraseDeLaMarge = ({ marge }: Pick<Previsions['ventes'], 'marge'>, periode: string): string =>
  `Une estimation est juste à ${arrondi(marge.total)} % près environ sur ${periode}, et à ${arrondi(marge.mois)} % près pour un mois seul, sans compter les tempêtes et les changements d’avis des propriétaires. Une essence ou une zone prise seule s’en écarte davantage.`;

export const nomCourtDuMois = (mois: DateDeJeu): string => `${nomDuMois(mois)}, année ${mois.annee}`;
export const repereDuMois = (mois: DateDeJeu): string => repereDeLaCourbe(mois, false);

const vide = (volume: number): string => (Math.round(volume) === 0 ? '' : m3(volume));
const environ = (volume: number): string => (Math.round(volume) === 0 ? '' : volumeEstime(volume));
const somme = <T>(liste: T[], volume: (element: T) => number): number => liste.reduce((s, x) => s + volume(x), 0);

// null : tout.
export interface FiltreDeVentes {
  essence: string | null;
  secteur: Secteur | null;
  qualite: ClasseDeQualite | null;
  classe: string | null;
}

function volumeRetenu({ qualites }: Previsions['ventes'], { qualite, classe }: FiltreDeVentes): (bois: BoisPrevu) => number {
  return (bois) => {
    if (classe !== null) return bois.parClasseM3[classe] ?? 0;
    if (qualite === null) return bois.aScierM3 + bois.industrieM3;
    if (qualite === 'rebut') return bois.industrieM3;
    const { Q1, Q2, Q3 } = qualites[bois.essence];
    // Le bois à scier se partage entre les trois premières qualités.
    return (bois.aScierM3 * qualites[bois.essence][qualite]) / (Q1 + Q2 + Q3);
  };
}

export interface VentesDuMois {
  mois: DateDeJeu;
  auCatalogueM3: number;
  estimeM3: number;
}

export function ventesParMois(ventes: Previsions['ventes'], filtre: FiltreDeVentes, essences: string[] | null = null): VentesDuMois[] {
  const volume = volumeRetenu(ventes, filtre);
  const retenus = ventes.bois.filter((b) => (filtre.essence === null || b.essence === filtre.essence) && (filtre.secteur === null || b.secteur === filtre.secteur) && (essences === null || essences.includes(b.essence)));
  return ventes.mois.map((mois, rang) => {
    const duMois = retenus.filter((b) => b.mois === rang);
    return { mois, auCatalogueM3: somme(duMois.filter((b) => b.auCatalogue), volume), estimeM3: somme(duMois.filter((b) => !b.auCatalogue), volume) };
  });
}

export const ligneDuMois = ({ mois, auCatalogueM3, estimeM3 }: VentesDuMois): string[] => [nomCourtDuMois(mois), vide(auCatalogueM3), environ(estimeM3)];

const parNom = (a: string, b: string) => nomDeLEssence(a).localeCompare(nomDeLEssence(b));
export const essencesPrevues = ({ bois }: Previsions['ventes']): string[] => [...new Set(bois.map((b) => b.essence))].sort(parNom);

const ETATS: Record<MaCoupePrevue['etat'], string> = { en_vente: 'En vente', attend_l_autorisation: 'Attend l’autorisation', au_calendrier: 'À votre calendrier', au_plan: 'Au plan de gestion' };

function quand({ etat, le }: MaCoupePrevue<DateDeJeu>): string {
  if (le === null) return 'Dès maintenant';
  if (etat === 'au_plan') return `Année ${le.annee}`;
  if (etat === 'au_calendrier') return nomCourtDuMois(le);
  return etat === 'en_vente' ? `Séance du ${dateEnClair(le)}` : `Réponse le ${dateEnClair(le)}`;
}

export const ligneDeMaCoupe = (coupe: MaCoupePrevue<DateDeJeu>): string[] =>
  [nomDeLaParcelle(coupe.unite), nomDeLaCoupe(coupe.sorte), ETATS[coupe.etat], quand(coupe), coupe.volumeM3 === null ? 'Inconnu sans expertise' : metresCubes(coupe.volumeM3)];

// ---------------------------------------------------------------- la scierie

export const lignesDeLaScierie = (scierie: ScieriePrevue, { budgetCentimes }: Previsions): Ligne[] => [
  ['Besoin de la ligne à pleine cadence', `${m3(scierie.besoinM3ParMois)} par mois`],
  ['Au parc', m3(scierie.auParcM3)],
  ['À vous au bord des routes', m3(scierie.auBordDeLaRouteM3)],
  ['Ce que vous pouvez dépenser en coupes', montantExact(budgetCentimes)],
];

export function moisDeMaScierie(previsions: Previsions, scierie: ScieriePrevue, filtre: FiltreDeVentes): string[][] {
  const ventes = ventesParMois(previsions.ventes, filtre, scierie.essences).map((v) => ligneDuMois(v));
  return scierie.parMois.map(({ chantiersM3, contratsM3 }, rang) => {
    const [mois, ...aVendre] = ventes[rang];
    return [mois, vide(chantiersM3), vide(contratsM3), ...aVendre];
  });
}

// Le bois coupé se choisit par essence et par zone ; son diamètre ne s'affiche pas.
export const boisAbattus = ({ abattu }: ScieriePrevue, { essence, secteur }: FiltreDeVentes): string[][] =>
  abattu.filter((b) => (essence === null || b.essence === essence) && (secteur === null || b.secteur === secteur)).map(ligneDuBoisAbattu);

const ligneDuBoisAbattu = ({ coupeEn, essence, qualite, secteur, aMoi, volumeM3 }: BoisAbattu<DateDeJeu>): string[] =>
  [nomCourtDuMois(coupeEn), nomDeLEssence(essence), nomDeLaQualite(qualite), ZONES[secteur], aMoi ? 'À vous' : 'À vendre', metresCubes(volumeM3)];

// ---------------------------------------------------------------- les transports

export type Arrivee = Exclude<TransportPrevu['vers'], null> | 'a_connaitre';
export const ARRIVEES: Record<Arrivee, string> = { ...ZONES, hors_du_bassin: 'Hors du bassin', a_connaitre: 'À connaître' };

export interface FiltreDeTransports {
  de: Secteur | null;
  vers: Arrivee | null;
}

export interface TransportsDuMois {
  mois: DateDeJeu;
  aMoiM3: number;
  autresM3: number;
  voyages: number;
}

export function transportsParMois({ mois, prevus }: Previsions['transports'], { de, vers }: FiltreDeTransports): TransportsDuMois[] {
  const retenus = prevus.filter((t) => (de === null || t.de === de) && (vers === null || (t.vers ?? 'a_connaitre') === vers));
  return mois.map((debut, rang) => {
    const duMois = retenus.filter((t) => t.mois === rang);
    return { mois: debut, aMoiM3: somme(duMois.filter((t) => t.aMoi), (t) => t.volumeM3), autresM3: somme(duMois.filter((t) => !t.aMoi), (t) => t.volumeM3), voyages: somme(duMois, (t) => t.voyages) };
  });
}

export const ligneDesTransports = ({ mois, aMoiM3, autresM3, voyages }: TransportsDuMois): string[] =>
  [nomCourtDuMois(mois), vide(aMoiM3), environ(autresM3), Math.round(voyages) === 0 ? '' : Math.round(voyages).toLocaleString('fr-FR')];

// D'où vers où, sur toute la période.
export function trajets({ prevus }: Previsions['transports']): string[][] {
  const arrivees = Object.keys(ARRIVEES) as Arrivee[];
  return (Object.keys(ZONES) as Secteur[]).map((de) => [ZONES[de], ...arrivees.map((vers) => environ(somme(prevus.filter((t) => t.de === de && (t.vers ?? 'a_connaitre') === vers), (t) => t.volumeM3)))]);
}
