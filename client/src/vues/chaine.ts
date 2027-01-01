// La chaîne d'approvisionnement d'une scierie du joueur (U-0142, D-0160 S3) : textes et nombres, sans dessin.
// Tout est calculé par le serveur.

import type { NomDEtage } from '../../../noyau/src/partie-assemblee/chaine-de-la-scierie';
import { dateEnClair } from './bassin';
import type { Ligne } from './fiche-de-parcelle';
import { volume, type MaScierie } from './scieries';

export type Chaine = MaScierie['chaine'];

const ETAGES: Record<NomDEtage, string> = {
  sur_pied: 'Acheté, encore en forêt',
  bord_de_route: 'Au bord des routes',
  depot: 'À vos dépôts',
  parc: 'Au parc à grumes',
  sciages_verts: 'Sciages verts, séchoir compris',
  sciages_secs: 'Sciages secs',
};

export const COMMENT_LIRE_LES_JOURS = 'Un jour de sciage, c’est ce que la ligne scie en une journée à sa cadence normale. Pour les sciages, c’est le temps qu’elle met à les produire.';
export const CE_QUE_DISENT_LES_SEMAINES = 'Ce que la ligne pourra scier sans nouvel achat : le bois du parc, celui qui sort de vos chantiers, vos contrats, et des camions qui livrent comme ces dernières semaines.';
export const CE_QUE_DIT_LE_TRANSPORT = 'Prévu : le bois qui attendait un camion en début de semaine, dans la limite de ce que le parc pouvait recevoir. Les camions servent aussi d’autres clients, et ne passent pas sur une piste mouillée.';
export const COMMENT_MARCHE_LE_PARC = 'Les camions déchargent au stock d’entrée, puis les grumes sont triées par diamètre. Ce qui ne tient pas dans son box reste à l’entrée, et un camion ne décharge pas si le box de son bois est plein.';
export const RIEN_A_SIGNALER = 'Rien à signaler : la ligne a du bois pour les prochaines semaines.';
export const AUCUNE_LIVRAISON = 'Le suivi commence avec la première semaine de la scierie.';

const pluriel = (nombre: number, nom: string) => `${nombre.toLocaleString('fr-FR')} ${nom}${nombre > 1 ? 's' : ''}`;

// Moins de dix jours : la demi-journée compte.
const jours = (nombre: number): string => {
  const arrondi = nombre < 10 ? Math.round(nombre * 2) / 2 : Math.round(nombre);
  return arrondi === 0 && nombre > 0 ? 'moins d’un demi-jour' : pluriel(arrondi, 'jour');
};

export const lignesDesEtages = ({ etages }: Chaine): string[][] => etages.map(({ nom, volumeM3, joursDeSciage }) => [ETAGES[nom], volume(volumeM3), jours(joursDeSciage)]);

// Le stock d'entrée, puis un box par diamètre (U-0028).
export const lignesDuParc = ({ stockEntree, boxes }: Chaine): string[][] => [
  ['Stock d’entrée', volume(stockEntree.volumeM3), volume(stockEntree.capaciteM3)],
  ...boxes.map(({ classe, volumeM3, capaciteM3 }) => [`Box ${classe} cm`, volume(volumeM3), volume(capaciteM3)]),
];

export const diametresInconnus = ({ diametreInconnuM3 }: Chaine): string | null =>
  (Math.round(diametreInconnuM3) === 0 ? null : `${volume(diametreInconnuM3)} venus sans diamètre connu sont répartis entre les boxes.`);

export function alertesDeLaChaine({ chaine, saisieVendueLe }: Pick<MaScierie, 'chaine' | 'saisieVendueLe'>): string[] {
  const { ruptureLe, parcSature, boxes, commandes: { menacees } } = chaine;
  const pleins = parcSature ? [] : boxes.filter((b) => b.bloqueM3 > 0);
  return [
    // Une scierie saisie n'achète plus : l'écran le dit déjà.
    ...(ruptureLe === null || saisieVendueLe !== null ? [] : [phraseDeLaRupture(ruptureLe)]),
    ...(parcSature ? ['Le parc est plein : le bois qui attend dehors ne peut pas entrer.'] : []),
    ...pleins.map(({ classe, bloqueM3 }) => `Le box ${classe} cm est plein : ${volume(bloqueM3)} de ce diamètre attendent dehors qu’il se vide.`),
    ...(menacees === 0 ? [] : [menacees === 1 ? 'Une commande risque de ne pas être prête à temps.' : `${menacees} commandes risquent de ne pas être prêtes à temps.`]),
  ];
}

function phraseDeLaRupture({ du, dansSemaines }: NonNullable<Chaine['ruptureLe']>): string {
  if (dansSemaines === 0) return 'La ligne manquera de bois dès cette semaine.';
  return `La ligne manquera de bois dans ${pluriel(dansSemaines, 'semaine')}, à partir du ${dateEnClair(du)}, sans nouvel achat.`;
}

export function faceAuxStocks({ plan, commandes, camions }: Chaine): Ligne[] {
  const { voyagesAFaire, reserves } = camions;
  const reservesAuTotal = reserves.reduce((s, r) => s + r.voyages, 0);
  return [
    ['Plan de la semaine', `${volume(plan.cetteSemaineM3)} à scier ; ${volume(plan.pleineCadenceM3)} à cadence normale`],
    ['Commandes acceptées', commandes.nombre === 0 ? 'aucune' : commandes.aScierM3 === 0 ? `${commandes.nombre}, toutes prêtes` : `${commandes.nombre} ; ${volume(commandes.aScierM3)} de sciages à faire, soit ${jours(commandes.joursDeSciage)} de sciage`],
    ['Voyages de camion à faire', voyagesAFaire === 0 ? 'aucun' : pluriel(voyagesAFaire, 'voyage')],
    ['Camions réservés', reserves.length === 0 ? 'aucun' : `${pluriel(reservesAuTotal, 'voyage')}, le premier le ${dateEnClair(reserves[0].jour)}`],
  ];
}

const CENT = 100;

// Ce que la ligne aura, en pour cent de ce qu'elle peut scier ; rien à scier pendant un arrêt, ou la semaine finie.
export const semainesCouvertes = ({ semaines }: Chaine): { repere: string; valeur: number; texte: string }[] => semaines.map(({ besoinM3, possibleM3 }, rang) => {
  const part = besoinM3 === 0 ? 0 : Math.floor((possibleM3 / besoinM3) * CENT);
  return { repere: String(rang + 1), valeur: part, texte: besoinM3 === 0 ? 'rien à scier' : `${part} %` };
});

// De la semaine en cours à la plus ancienne.
export const lignesDesLivraisons = ({ livraisons }: Chaine): string[][] => livraisons.map(({ du, prevuM3, recuM3 }, rang) => {
  const enCours = rang === livraisons.length - 1;
  return [`${dateEnClair(du)}${enCours ? ' (en cours)' : ''}`, volume(prevuM3), volume(recuM3), enCours ? '' : ecartEnM3(recuM3 - prevuM3)];
}).reverse();

const ecartEnM3 = (m3: number): string => (Math.round(m3) === 0 ? '0 m³' : `${m3 > 0 ? '+' : '−'}${volume(Math.abs(m3))}`);
