// Le marché (V7, D-0273 point 6, U-0102) : les prix du bassin, les coupes en vente, les séances.
// Textes et nombres, sans dessin. Tout est calculé par le serveur.

import type { VueDuCertificat } from '../../../noyau/src/partie-assemblee/chaine-de-controle';
import type { CoupeEnVente, LotJuge, VueDuMarche } from '../../../noyau/src/partie-assemblee/vue-du-marche';
import { dateEnClair, type DateDeJeu } from './bassin';
import { nomDeLaParcelle, nomDeLaScierie } from './evenements';
import { montantEstime, nomDeLEssence, type Ligne } from './fiche-de-parcelle';
import { indicationDeClasseDeQualite } from './charte';
import { ecartEnPourCent, montantExact } from './montants';

export type Marche = VueDuMarche<DateDeJeu> & { lotsEnAttente: number[]; contratEnAttente: boolean; certificat: Certificat };
export type Coupe = CoupeEnVente<DateDeJeu>;
export type Certificat = VueDuCertificat<DateDeJeu> & { enAttente: boolean };

const MOIS_PAR_AN = 12;

export const metresCubes = (m3: number) => `${m3.toLocaleString('fr-FR', { maximumFractionDigits: m3 < 10 ? 1 : 0 })} m³`;
const parM3 = (centimes: number, m3: number) => (m3 === 0 ? '' : montantExact(centimes / m3));

// ---------------------------------------------------------------- les prix

const PRODUITS: Record<string, string> = { chene: 'Chêne' };
export const NOMS_DES_FAMILLES: Record<string, string> = {
  construction: 'Construction', emballage: 'Emballage', menuiserie: 'Menuiserie', exterieur: 'Extérieur', divers: 'Usages divers',
};

export interface CoursDUnProduit {
  cle: string;
  nom: string;
  // De quoi tracer la courbe : du plus ancien relevé à aujourd'hui.
  valeurs: number[];
  ecrire(valeur: number): string;
  ligne: string[];
}

// Le prix d'il y a un an, ou le plus ancien connu.
const ilYAUnAn = (valeurs: number[]) => valeurs[Math.max(0, valeurs.length - 1 - MOIS_PAR_AN)];

function cours(cle: string, nom: string, valeurs: number[], ecrire: (v: number) => string): CoursDUnProduit {
  const aujourdhui = valeurs[valeurs.length - 1];
  return { cle, nom, valeurs, ecrire, ligne: [ecrire(aujourdhui), ecartEnPourCent(ilYAUnAn(valeurs), aujourdhui) ?? ''] };
}

export const coursDuBoisSurPied = ({ releves, departSurPied }: Marche): CoursDUnProduit[] =>
  Object.keys(departSurPied).map((produit) => cours(produit, PRODUITS[produit] ?? nomDeLEssence(produit), releves.map((r) => r.surPied[produit]), montantExact));

// 100 : le prix de départ de la partie.
const BASE_DE_L_INDICE = 100;

export const coursDesSciages = ({ releves }: Marche): CoursDUnProduit[] =>
  Object.keys(NOMS_DES_FAMILLES).map((famille) => cours(famille, NOMS_DES_FAMILLES[famille], releves.map((r) => (r.sciages[famille as keyof typeof r.sciages] ?? 1) * BASE_DE_L_INDICE), (v) => String(Math.round(v))));

export const prixDeLIndustrie = ({ industrie }: Marche): string[][] => industrie.map(({ essence, prixM3Centimes }) => [nomDeLEssence(essence), montantExact(prixM3Centimes)]);

export const CE_QU_EST_LE_COURS = 'Le cours du bois sur pied est la moyenne des ventes de l’année dans votre bassin, par m³ à scier. Personne ne le fixe : il monte quand les scieries se disputent les coupes.';
export const CE_QU_EST_L_INDICE = 'Les sciages partent de 100 au début de la partie. Une famille monte quand les scieries du bassin en produisent moins que la demande.';
export const CE_QU_EST_L_INDUSTRIE = 'Le bois trop petit ou trop abîmé pour être scié part à la papeterie, au panneau ou au chauffage. Prix par m³ au bord de la route.';

// ---------------------------------------------------------------- les coupes en vente

export type Canal = 'seance' | 'gre_a_gre';
export type TriDeCoupes = 'essence' | 'volume' | 'distance' | 'date';

export interface FiltreDeCoupes {
  canal: Canal | null;
  essence: string | null;
  // Seulement celles qu'une scierie du joueur peut scier.
  pourMaScierie: boolean;
  mesOffres: boolean;
}

export const canalDe = ({ seanceLe, prixDemandeCentimes, foretPublique }: Coupe): string =>
  seanceLe !== null ? `Séance du ${dateEnClair(seanceLe)}` : prixDemandeCentimes === null && !foretPublique ? 'Gré à gré, sans prix fixé' : 'Gré à gré';

const rangDeLaDate = ({ annee, mois, jourDuMois }: DateDeJeu) => (annee * MOIS_PAR_AN + mois) * 31 + jourDuMois;

export const aUneOffre = ({ offreCentimes, negociation }: Coupe) => offreCentimes !== null || negociation !== null;

// Une grande coupe se vend souvent en plusieurs lots pareils : on les numérote.
export function nomDeLaCoupe({ unite, lot }: Coupe, toutes: Coupe[]): string {
  const freres = toutes.filter((c) => c.unite === unite).map((c) => c.lot).sort((a, b) => a - b);
  return `${nomDeLaParcelle(unite)}${freres.length === 1 ? '' : `, lot ${freres.indexOf(lot) + 1}`}`;
}

export function filtrerLesCoupes(coupes: Coupe[], { canal, essence, pourMaScierie, mesOffres }: FiltreDeCoupes, tri: TriDeCoupes): Coupe[] {
  const cles: Record<TriDeCoupes, (c: Coupe) => number | string> = {
    essence: (c) => nomDeLEssence(c.essencePrincipale),
    volume: (c) => -c.volumeM3,
    distance: (c) => distanceDeMaScierie(c) ?? 0,
    // De gré à gré, une coupe s'achète aujourd'hui.
    date: (c) => (c.seanceLe === null ? 0 : rangDeLaDate(c.seanceLe)),
  };
  const cle = cles[tri];
  return coupes
    .filter((c) => (canal === null || (c.seanceLe !== null) === (canal === 'seance')) && (essence === null || c.essencePrincipale === essence))
    .filter((c) => (!pourMaScierie || c.empechement === null) && (!mesOffres || aUneOffre(c)))
    .sort((a, b) => (cle(a) < cle(b) ? -1 : cle(a) > cle(b) ? 1 : a.lot - b.lot));
}

// La plus proche de celles qui peuvent scier ce bois, ou de toutes si aucune ne le peut.
export function distanceDeMaScierie({ versMesScieries }: Coupe): number | null {
  return (versMesScieries.find((s) => s.empechement === null) ?? versMesScieries[0])?.distanceKm ?? null;
}

export function suiviDeLaCoupe({ offreCentimes, negociation }: Coupe): string {
  if (offreCentimes !== null) return `Offre de ${montantExact(offreCentimes)}`;
  if (negociation === null) return '';
  return negociation.contrePropositionCentimes === null ? 'Refusée' : `On vous demande ${montantExact(negociation.contrePropositionCentimes)}`;
}

export function ligneDeLaCoupe(c: Coupe): string[] {
  const distanceKm = distanceDeMaScierie(c);
  return [nomDeLEssence(c.essencePrincipale), canalDe(c), suiviDeLaCoupe(c), metresCubes(c.volumeM3), montantEstime(c.valeurAuCoursCentimes), ...(distanceKm === null ? [] : [`${Math.round(distanceKm)} km`])];
}

export function detailDeLaCoupe(c: Coupe): Ligne[] {
  return [
    ['Vente', canalDe(c)],
    ['Vendeur', c.foretPublique ? 'Forêt publique' : 'Propriétaire privé'],
    ...(c.mortsLe === null ? [] : [['État du bois', `arbres tombés ou morts depuis le ${dateEnClair(c.mortsLe)}, leur bois se dégrade`]] as Ligne[]),
    ['Volume annoncé', metresCubes(c.volumeM3)],
    ['Valeur au cours du jour', montantEstime(c.valeurAuCoursCentimes)],
    ...(c.prixDemandeCentimes === null ? [] : [['Prix demandé', `${montantExact(c.prixDemandeCentimes)}, soit ${parM3(c.prixDemandeCentimes, c.volumeM3)} par m³`]] as Ligne[]),
    ['Coupe et débardage', `environ ${montantExact(c.exploitationM3Centimes * c.volumeM3)}, soit ${montantExact(c.exploitationM3Centimes)} par m³`],
    ...c.versMesScieries.map(({ scierie, distanceKm, transportM3Centimes }): Ligne =>
      ['Transport', `environ ${montantExact(transportM3Centimes)} par m³, ${Math.round(distanceKm)} km jusqu’à ${c.versMesScieries.length === 1 ? 'votre scierie' : `la ${nomDeLaScierie(scierie).toLowerCase()}`}`]),
  ];
}

export const boisDeLaCoupe = ({ bois }: Coupe): string[][] => bois.map((b) => [nomDeLEssence(b.essence), metresCubes(b.aScierM3), metresCubes(b.industrieM3)]);

export function commentElleSeVend({ seanceLe, prixDemandeCentimes, foretPublique }: Coupe): string {
  if (seanceLe !== null) return 'Vente sous pli : chacun remet une offre sans voir celles des autres. La plus haute l’emporte et paie son prix, si elle dépasse le minimum secret du vendeur. L’argent de votre offre est réservé jusqu’à la séance.';
  if (prixDemandeCentimes === null && !foretPublique) return 'Ce propriétaire n’a pas fixé de prix. Il accepte une offre nettement au-dessus du cours, ou refuse, sans discuter.';
  return 'Vente directe : le vendeur répond au prochain jour de jeu. Au prix demandé, il accepte. En dessous, il peut accepter, proposer un autre prix ou refuser.';
}

export function reponseDuVendeur({ negociation, offreCentimes }: Coupe): string | null {
  if (offreCentimes !== null) return `Votre offre de ${montantExact(offreCentimes)} attend la séance. Une nouvelle offre la remplace.`;
  if (negociation === null) return null;
  const { jour, offreCentimes: offre, contrePropositionCentimes: contre, relancePossibleLe } = negociation;
  const debut = `Votre offre de ${montantExact(offre)} le ${dateEnClair(jour)}`;
  if (contre !== null) return `${debut} : le vendeur demande ${montantExact(contre)}.`;
  return `${debut} a été refusée.${relancePossibleLe === null ? '' : ` Vous pourrez en refaire une le ${dateEnClair(relancePossibleLe)}.`}`;
}

export const CE_QUI_SE_PAIE_PLUS_TARD = 'Le prix se paie en plusieurs fois, la coupe et le transport en plus. Le bois va à la scierie que vous choisissez parmi les vôtres. Si vous n’en avez pas, il attend au bord de la route, et vous le vendez dans l’onglet « Mon bois coupé ».';

// ---------------------------------------------------------------- le bois coupé du joueur

export type MonBois = Marche['monBois'][number];

export const nomDeMonBois = ({ essence, qualite }: MonBois): string => `${nomDeLEssence(essence)}, ${indicationDeClasseDeQualite(qualite).libelle.toLowerCase()}`;
const prixEnEntierEtAuM3 = (prix: number, volumeM3: number): string => `${montantExact(prix)}, soit ${parM3(prix, volumeM3)} par m³`;
export const ligneDeMonBois = ({ volumeM3, prixAuxScieriesCentimes: scieries, prixALIndustrieCentimes: industrie, horsDuBassin }: MonBois): string[] =>
  [metresCubes(volumeM3), ...[scieries, industrie].map((prix) => (prix === null ? 'Réservé à votre scierie' : prixEnEntierEtAuM3(prix, volumeM3))), prixHorsDuBassin(horsDuBassin, volumeM3)];

export const seVendHorsDuBassin = ({ horsDuBassin }: MonBois): boolean => horsDuBassin.volumeM3 > 0 && horsDuBassin.recetteCentimes > 0;
function prixHorsDuBassin({ volumeM3: part, recetteCentimes }: MonBois['horsDuBassin'], volumeM3: number): string {
  if (part === 0) return 'Bloqué sur une piste par la période humide';
  if (recetteCentimes <= 0) return 'Le transport coûte plus que le bois';
  const toutPart = part === volumeM3;
  return `${prixEnEntierEtAuM3(recetteCentimes, part)}${toutPart ? '' : `, pour ${metresCubes(part)} qui peuvent partir`}`;
}

export const AUCUN_BOIS_COUPE = 'Aucun bois à vendre au bord de la route. Achetez une coupe : une entreprise de travaux la fera, puis votre bois apparaîtra ici.';
export const COMMENT_SE_VEND_MON_BOIS = 'Une scierie qui a déjà trop de bois n’en prend pas : ce qui reste attend au bord de la route et s’abîme avec le temps. Les acheteurs d’industrie paient moins, mais prennent toutes les qualités. Le bois trop petit pour être scié leur est vendu sans que vous ayez à le faire. Hors du bassin, tout part tout de suite : vous touchez le prix payé au port, moins le transport, plus l’aide de l’État quand une crise l’a ouverte.';

// ---------------------------------------------------------------- les séances

export const lignesDesSeances = ({ seances }: Marche): string[][] =>
  seances.map(({ jour, grande, lots }) => [dateEnClair(jour), grande ? 'Grande vente, avec les forêts publiques' : 'Vente du mois', lots === 0 ? 'catalogue à venir' : `${lots} coupe${lots > 1 ? 's' : ''}`]);

export const phraseDesSeances = ({ joursDePublication }: Marche) => `Le catalogue d’une séance paraît ${joursDePublication} jours avant. Une coupe invendue passe ensuite de gré à gré.`;

export function phraseDuResultat({ lots }: NonNullable<Marche['derniereSeance']>): string {
  if (lots.length === 0) return 'Aucune coupe n’était au catalogue.';
  const vendus = lots.filter((l) => l.prixCentimes !== null).length;
  const offres = lots.reduce((s, l) => s + l.offres, 0) / lots.length;
  return `${vendus} coupe${vendus > 1 ? 's' : ''} vendue${vendus > 1 ? 's' : ''} sur ${lots.length}, ${offres.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} offre${offres >= 2 ? 's' : ''} par coupe en moyenne.`;
}

function monResultat({ gagne, offreDuJoueurCentimes: offre }: LotJuge): string {
  if (gagne) return 'Gagnée';
  return offre === null ? '' : `Perdue à ${montantExact(offre)}`;
}

export const ligneDuResultat = (l: LotJuge): string[] =>
  [nomDeLEssence(l.essence), monResultat(l), metresCubes(l.volumeM3), String(l.offres), l.prixCentimes === null ? 'Invendue' : montantExact(l.prixCentimes), l.prixCentimes === null ? '' : parM3(l.prixCentimes, l.volumeM3)];

// ---------------------------------------------------------------- la certification de l'entreprise (U-0137, D-0365)

export const A_QUOI_SERT_LE_CERTIFICAT = 'Une forêt certifiée donne du bois certifié. Quand vous l’achetez, il perd ce label, sauf si votre entreprise est certifiée elle aussi. Avec le certificat, vos sciages et vos grumes gardent le label. Certaines scieries n’achètent que du bois certifié, et des clients demandent des sciages certifiés.';

export function lignesDuCertificat({ jusquAu, arrete, chiffreDAffairesBoisCentimes, cotisationCentimes, auditCentimes }: Certificat): Ligne[] {
  const total = montantExact(cotisationCentimes + auditCentimes);
  return [
    ...(jusquAu === null ? [] : [[arrete ? 'Certifiée jusqu’au' : 'Certifiée, prochain paiement le', dateEnClair(jusquAu)] as Ligne]),
    ['Vos ventes de bois sur douze mois', montantExact(chiffreDAffairesBoisCentimes)],
    ['Cotisation, selon ces ventes', montantExact(cotisationCentimes)],
    ['Audit annuel', montantExact(auditCentimes)],
    [jusquAu === null ? 'À payer pour un an' : 'Prochaine année, au prix d’aujourd’hui', total],
  ];
}
