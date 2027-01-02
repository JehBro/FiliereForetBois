// Les semaines d'achats, de chantiers et de camions (U-0147) : textes et lecture de ce que le joueur saisit, sans
// dessin. Le serveur dit la proposition et vérifie la demande.

import type { LigneDAchat } from '../../../noyau/src/partie-assemblee/achats-du-scieur';
import type { SemaineDeCamions } from '../../../noyau/src/partie-assemblee/vue-du-depot';
import type { VoyagePlanifie } from '../../../noyau/src/partie-assemblee/voyages-reserves';
import { formeDeLaConsigne, lireConsigne, type BoisDuBassin } from '../../../noyau/src/supply/consignes';
import type { DateDeJeu } from './bassin';
import { brouillonDe, champAffiche, consigneSaisie, type ChampAffiche, type Saisie } from './consignes';
import { nomDuJour, nomDuTransport, type Voyages } from './depot';
import { debutPrevu, quiFait, type Chantier } from './equipes';
import { nomDeLaParcelle } from './evenements';
import { montantExact } from './montants';
import { volume } from './scieries';

// ---------------------------------------------------------------- achats

export const COMMENT_ACHETER = 'Cette semaine-là, la scierie ne cherche que ces bois, sans dépasser vos prix, et n’en fait pas venir de l’extérieur. Ce qu’elle n’a pas trouvé ne se reporte pas. Une semaine fixée sans aucune ligne n’achète rien.';
export const RIEN_A_ACHETER = 'Le jeu ne propose aucun achat cette semaine-là : la scierie a de quoi tourner, ou rien de ce qui est en vente ne lui convient.';
export const ACHATS_ILLISIBLES = 'Remplissez chaque ligne une seule fois par bois, avec des nombres entiers de m³.';

export function champsDesAchats(bois: BoisDuBassin): ChampAffiche[] {
  const { cles, valeurs } = formeDeLaConsigne('C2', bois).lignes!;
  return [...cles, ...valeurs].map((champ) => champAffiche(champ, bois));
}

export const saisiesDesAchats = (lignes: LigneDAchat[], bois: BoisDuBassin): Saisie[] => brouillonDe({ code: 'C2', active: true, parametres: { lignes } }, bois).lignes;

export function lireLesAchats(saisies: Saisie[], bois: BoisDuBassin): LigneDAchat[] | string {
  if (saisies.length === 0) return [];
  const lue = lireConsigne(consigneSaisie('C2', { active: true, champs: {}, lignes: saisies }, bois), bois);
  return lue === null ? ACHATS_ILLISIBLES : (lue.parametres.lignes as LigneDAchat[]);
}

// ---------------------------------------------------------------- chantiers

export const COMMENT_COMMENCER = 'Un chantier coché commence quand son tour vient, s’il vient cette semaine-là. Un chantier qui n’est pas coché attend, et garde sa place dans la file. Ceux qui ont commencé continuent. Donné à une de vos équipes, un chantier l’attend toute la semaine, même si une autre est libre ; elle finit d’abord celui qu’elle a commencé, puis le prend avant les autres.';
export const AUCUN_CHANTIER_A_COMMENCER = 'Aucun de vos chantiers n’attend de commencer.';

// Ceux qui n'ont pas commencé, et qu'aucune équipe ne vient faire exprès.
export const chantiersACommencer = (chantiers: Chantier[]): Chantier[] => chantiers.filter((c) => c.peutEtreDecale);

export const intituleDuChantier = (chantier: Chantier): string => `${nomDeLaParcelle(chantier.unite)}, ${volume(chantier.volumeM3)}, ${quiFait(chantier).toLowerCase()}. ${debutPrevu(chantier)}.`;

// ---------------------------------------------------------------- camions

export const COMMENT_ENLEVER = 'Cette semaine-là, le transporteur ne vient chercher en forêt que le bois réservé ici ; le reste attend. Vos propres camions, eux, roulent toujours. Le bois réservé attend ses camions jusqu’au jour dit.';
export const AUCUN_CAMION_A_RESERVER = 'Aucun bois coupé à vous n’attend de camion, ou il n’a nulle part où aller.';
export const CAMIONS_ILLISIBLES = 'Choisissez une parcelle et un jour, et écrivez un nombre entier de camions, sans dépasser ceux qui restent ce jour-là.';

type Semaine = Pick<SemaineDeCamions<DateDeJeu>, 'jours'>;

export const boisARetirer = ({ parcelles }: Pick<Voyages, 'parcelles'>): Voyages['parcelles'] => parcelles.filter((x) => x.tarifCentimes !== null);

export const champsDesCamions = (voyages: Pick<Voyages, 'parcelles'>, { jours }: Semaine): ChampAffiche[] => [
  { nom: 'unite', intitule: 'Bois à prendre', unite: '', choix: boisARetirer(voyages).map((x) => ({ valeur: String(x.unite), libelle: nomDuTransport(x) })) },
  { nom: 'jour', intitule: 'Jour', unite: '', choix: jours.map((j) => ({ valeur: String(j.numero), libelle: nomDuJour(j) })) },
  { nom: 'voyages', intitule: 'Camions', unite: '' },
];

export const saisiesDesCamions = (lignes: VoyagePlanifie[]): Saisie[] => lignes.map(({ unite, jour, voyages }) => ({ unite: String(unite), jour: String(jour), voyages: String(voyages) }));

// Deux lignes pour le même bois et le même jour se réunissent.
export function lireLesCamions(saisies: Saisie[], { jours }: Semaine): VoyagePlanifie[] | string {
  const lus: VoyagePlanifie[] = [];
  for (const { unite, jour, voyages } of saisies) {
    if (!unite || !jour || !/^[1-9]\d*$/.test((voyages ?? '').trim())) return CAMIONS_ILLISIBLES;
    const connu = lus.find((v) => v.unite === Number(unite) && v.jour === Number(jour));
    if (connu === undefined) lus.push({ unite: Number(unite), jour: Number(jour), voyages: Number(voyages) });
    else connu.voyages += Number(voyages);
  }
  const reserves = (numero: number) => lus.filter((v) => v.jour === numero).reduce((s, v) => s + v.voyages, 0);
  return jours.some((j) => reserves(j.numero) > j.places) ? CAMIONS_ILLISIBLES : lus;
}

export function prixDeLaSemaine(lus: VoyagePlanifie[] | string, { parcelles }: Pick<Voyages, 'parcelles'>): string {
  if (typeof lus === 'string') return '';
  const total = lus.reduce((s, v) => s + v.voyages * (parcelles.find((x) => x.unite === v.unite)?.tarifCentimes ?? 0), 0);
  return total === 0 ? 'Aucun camion réservé : le transporteur ne viendra pas cette semaine-là.' : `${montantExact(total)}, à payer le jour de chaque voyage.`;
}
