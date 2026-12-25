// Les camions du joueur, leur semaine et leurs voyages (V19, D-0272) : textes et nombres, sans
// dessin. Tout est calculé par le serveur.

import type { BilanDesVoyages, CamionVu, ClientDeLaFlotte, SemaineDeVoyages, VueDeLaFlotte } from '../../../noyau/src/partie-assemblee/vue-de-la-flotte';
import type { Consigne } from '../../../noyau/src/supply/consignes';
import { dateEnClair, nomDuMois, type DateDeJeu } from './bassin';
import { nomDeLaScierie } from './evenements';
import type { Ligne } from './fiche-de-parcelle';
import { montantExact } from './montants';

export type Flotte = VueDeLaFlotte<DateDeJeu> & { demandeEnAttente: boolean };
type Camion = CamionVu<DateDeJeu>;
type Semaine = SemaineDeVoyages<DateDeJeu>;
type Bilan = BilanDesVoyages<DateDeJeu>;
type Client = ClientDeLaFlotte<DateDeJeu>;

const JOURS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];
const MOIS_PAR_AN = 12;

export const nomDuCamion = (id: number) => `Camion ${id}`;
const pluriel = (nombre: number, mot: string) => `${nombre} ${mot}${nombre > 1 ? 's' : ''}`;

// ---------------------------------------------------------------- mes camions

export function ageDuCamion({ acheteLe }: Camion, aujourdhui: DateDeJeu): string {
  const mois = (aujourdhui.annee - acheteLe.annee) * MOIS_PAR_AN + aujourdhui.mois - acheteLe.mois - (aujourdhui.jourDuMois < acheteLe.jourDuMois ? 1 : 0);
  const annees = Math.floor(mois / MOIS_PAR_AN);
  const reste = mois % MOIS_PAR_AN;
  if (mois === 0) return 'Moins d’un mois';
  return [...(annees > 0 ? [pluriel(annees, 'an')] : []), ...(reste > 0 ? [`${reste} mois`] : [])].join(' et ');
}

export const ligneDuCamion = (camion: Camion, aujourdhui: DateDeJeu): string[] =>
  [nomDuCamion(camion.id), ageDuCamion(camion, aujourdhui), montantExact(camion.prixCentimes), montantExact(camion.valeurComptableCentimes), `${montantExact(camion.entretienMensuelCentimes)} par mois`, montantExact(camion.reventeCentimes)];

export const joursDeLaSemaine = ({ jours }: Semaine): string[] => jours.map(({ jour }, rang) => `${JOURS[rang]} ${jour.jourDuMois}`);
export const titreDeLaSemaine = ({ lundi }: Semaine, enCours: boolean) => `${enCours ? 'Cette semaine' : 'La semaine dernière'}, à partir du ${dateEnClair(lundi)}`;

// Une case du calendrier. Les voyages pour soi sont dits à part : ils ne rapportent rien.
export function caseDuCalendrier({ aVenir, parCamion }: Semaine['jours'][number], camion: number): string {
  const { vendus, pourMoi } = parCamion.find((c) => c.camion === camion)!;
  if (aVenir) return '';
  const parts = [...(vendus > 0 ? [`${pluriel(vendus, 'vendu')}`] : []), ...(pourMoi > 0 ? [`${pourMoi} pour moi`] : [])];
  return parts.length === 0 ? 'Au garage' : parts.join(', ');
}

export const AUCUN_CAMION = 'Vous n’avez pas encore de camion. Le transporteur du bassin livre votre bois au tarif courant.';

// ---------------------------------------------------------------- vendre des voyages

export function phraseDeLOffre({ offre: { partPourCent, serviceSiManque }, camions }: Flotte): string {
  if (camions.length === 0) return 'Achetez d’abord un camion. Vous choisirez ensuite quelle part de son temps proposer aux scieries du bassin.';
  const part = partPourCent === 0 ? 'Vous ne proposez rien aux autres : vos camions ne roulent que pour votre bois.' : `Vous proposez ${partPourCent} % de la semaine de vos camions aux scieries du bassin.`;
  return `${part} ${serviceSiManque ? 'S’ils ne suffisent pas à votre bois, le transporteur du bassin prend le relais.' : 'Votre bois attend vos camions, même s’ils sont pris ailleurs.'}`;
}

const kilometre = (centimes: number) => `${(centimes / 100).toLocaleString('fr-FR', { maximumFractionDigits: 2 })} €`;

export function phraseDuTarif({ tarif: { fixeCentimes, parKmCentimes, palierKm, parKmAuDelaCentimes, partVariable } }: Flotte): string {
  return `Un voyage se paie ${montantExact(fixeCentimes)}, plus ${kilometre(parKmCentimes)} par kilomètre jusqu’à ${palierKm} km et ${kilometre(parKmAuDelaCentimes)} au-delà. C’est le même tarif chez tous. ${Math.round(partVariable * 100)} % partent en carburant, conducteur, route et péages.`;
}

export const COMMENT_ON_VOUS_CHOISIT = 'À tarif égal, une scierie prend le transporteur qui a la plus grande part de camions libres. Un camion fait plusieurs tours par jour quand la forêt est proche, et ne roule pas le week-end.';

export const reglageDeLOffre = (partOffertePourCent: number, serviceSiManque: boolean): { type: 'regler_consigne'; consigne: Consigne } =>
  ({ type: 'regler_consigne', consigne: { code: 'C5', active: true, parametres: { partOffertePourCent, serviceSiManque: serviceSiManque ? 'oui' : 'non' } } });

// Le pourcentage écrit par le joueur ; null s'il n'est pas un entier de 0 à 100.
export function lirePart(texte: string): number | null {
  const propre = texte.replace('%', '').trim();
  return /^\d{1,3}$/.test(propre) && Number(propre) <= 100 ? Number(propre) : null;
}

export const ligneDuClient = ({ scierie, voyages, recetteCentimes, dernierLe }: Client): string[] => [nomDeLaScierie(scierie), String(voyages), montantExact(recetteCentimes), dateEnClair(dernierLe)];
export const AUCUN_CLIENT = 'Aucun voyage vendu ces dernières semaines.';

// ---------------------------------------------------------------- le bilan au voyage

const enMoyenne = (centimes: number, voyages: number) => (voyages === 0 ? '' : montantExact(Math.round(centimes / voyages)));

export const titreDuBilan = ({ mois }: Bilan) => `${nomDuMois(mois)}, année ${mois.annee}`;

// Total du mois, puis moyenne d'un voyage.
export function lignesDuBilan({ voyagesVendus: n, recetteCentimes, coutDesVoyagesVendusCentimes }: Bilan): string[][] {
  const marge = recetteCentimes - coutDesVoyagesVendusCentimes;
  return [
    ['Recette', montantExact(recetteCentimes), enMoyenne(recetteCentimes, n)],
    ['Carburant, conducteur, route et péages', `− ${montantExact(coutDesVoyagesVendusCentimes)}`, n === 0 ? '' : `− ${enMoyenne(coutDesVoyagesVendusCentimes, n)}`],
    ['Marge', montantExact(marge), enMoyenne(marge, n)],
  ];
}

export function phraseDuBilan({ voyagesVendus, voyagesPourMoi, coutDeMesVoyagesCentimes }: Bilan, { camions }: Flotte): string {
  const entretien = camions.reduce((s, c) => s + c.entretienMensuelCentimes, 0);
  const pourMoi = voyagesPourMoi === 0 ? '' : ` ${pluriel(voyagesPourMoi, 'voyage')} pour votre bois, ${montantExact(coutDeMesVoyagesCentimes)} de frais.`;
  return `${voyagesVendus === 0 ? 'Aucun voyage vendu' : pluriel(voyagesVendus, voyagesVendus > 1 ? 'voyages vendu' : 'voyage vendu')}.${pourMoi} La marge doit encore payer l’entretien, ${montantExact(entretien)} par mois, et l’usure des camions.`;
}

// ---------------------------------------------------------------- acheter

export const lignesDuCamionNeuf = ({ neuf }: Flotte): Ligne[] => [
  ['Camion grumier avec grue, neuf', montantExact(neuf.prixCentimes)],
  ['Entretien', `${montantExact(neuf.entretienMensuelCentimes)} par mois, puis davantage avec l’âge`],
];

export function phraseDuPretDeCamion({ neuf: { pretMaximumCentimes } }: Flotte): string {
  return pretMaximumCentimes === 0 ? 'La banque ne prête pas pour cet achat.' : `La banque prête jusqu’à ${montantExact(pretMaximumCentimes)} : le camion sert de garantie. Laissez vide pour ne pas emprunter.`;
}
