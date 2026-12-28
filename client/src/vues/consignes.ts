// Ce que dit l'écran des consignes (V6, U-0101, D-0267) : textes, champs et comparaisons,
// sans dessin. Les règles de saisie viennent du noyau, et le serveur les vérifie de nouveau.

import { champsUtiles, formeDeLaConsigne, type BoisDuBassin, type Champ, type CodeConsigne, type Consigne } from '../../../noyau/src/supply/consignes';
import { nomDeLEssence } from './fiche-de-parcelle';
import { nomDeLaScierie } from './evenements';
import { consignesDuRole, type Role } from './pilotage';

export interface ConsignesDuJoueur {
  consignes: Consigne[];
  // Celles de chacune de ses scieries (D-0329 P5).
  scieries: { rang: number; consignes: Consigne[] }[];
  parDefaut: Consigne[];
  // Jours avant qu'un bois abattu aujourd'hui s'abîme, par essence (D-0299).
  delaisDeVente: Record<string, number>;
  bois: BoisDuBassin;
  metiers: Role[];
  pertesMaximalesParSemaine: number;
}

export const NOMS_DES_METIERS: Record<Role, string> = {
  forestier: 'Forestier',
  exploitant: 'Exploitant',
  negociant: 'Négociant',
  transporteur: 'Transporteur',
  scieur: 'Scieur',
};

export const TEXTES: Record<CodeConsigne, { titre: string; explication: string }> = {
  C1: { titre: 'Vente de mes bois', explication: 'Quand mettre en vente les bois récoltés. Un bois qui attend au bord de la route s’abîme et perd de sa valeur.' },
  C2: { titre: 'Achats de ma scierie', explication: 'Les bois que la scierie cherche à acheter chaque semaine, et le prix qu’elle ne dépasse pas.' },
  C3: { titre: 'Stocks à garder', explication: 'Le stock visé pour chaque diamètre, et le niveau sous lequel vous êtes prévenu.' },
  C4: { titre: 'Ordre des enlèvements', explication: 'Les lots que les camions vont chercher en premier, et l’endroit où ils les portent. Une scierie se sert aussi à votre dépôt, dès que son parc a de la place.' },
  C5: { titre: 'Mise à disposition de mes camions', explication: 'La part de vos camions que les autres peuvent louer, et ce qui se passe quand il vous en manque.' },
  C6: { titre: 'Stock d’hiver', explication: 'Un stock constitué avant l’hiver, quand les chantiers ralentissent et que le bois se fait rare.' },
};

// Ce que chaque consigne par défaut fait pour un joueur absent (D-0122).
const PROTECTIONS: Partial<Record<CodeConsigne, string>> = {
  C1: 'Vos bois récoltés sont vendus avant de s’abîmer.',
  C4: 'Les camions enlèvent d’abord les bois les plus anciens.',
  C6: 'La scierie se constitue un stock avant l’hiver.',
};

const INTITULES: Record<string, string> = {
  vente: 'Mettre en vente',
  prixPlancherCentimesM3: 'Prix plancher',
  dureeMaximaleJours: 'Attente maximale',
  essence: 'Essence',
  classe: 'Diamètre',
  volumeM3ParSemaine: 'Volume visé',
  prixMaximalCentimesM3: 'Prix maximal',
  lieu: 'Lieu',
  cibleM3: 'Stock visé',
  alerteM3: 'M’alerter sous',
  priorite: 'Enlever d’abord',
  partOffertePourCent: 'Part de mes camions proposée aux autres',
  serviceSiManque: 'S’il me manque des camions',
  semaines: 'Niveau visé',
  moisDeDebut: 'Commencer en',
};

const UNITES: Record<string, string> = {
  prixPlancherCentimesM3: '€/m³',
  dureeMaximaleJours: 'jours',
  volumeM3ParSemaine: 'm³/semaine',
  prixMaximalCentimesM3: '€/m³',
  cibleM3: 'm³',
  alerteM3: 'm³',
  partOffertePourCent: '%',
  semaines: 'semaines de consommation',
};

const CHOIX: Record<string, string> = {
  avant_degradation: 'automatique, avant que le bois s’abîme',
  des_la_recolte: 'dès la récolte',
  prix_plancher: 'au-dessus d’un prix plancher',
  duree_maximale: 'après une attente maximale',
  parc: 'Parc à grumes',
  depot: 'Dépôt',
  scierie: 'Ma scierie',
  plus_anciens: 'les bois les plus anciens',
  plus_proches: 'les bois les plus proches',
  commandes_du_carnet: 'les bois de mes commandes',
  oui: 'louer des camions',
  non: 'attendre les miens',
};

const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const CENTIMES_PAR_EURO = 100;

export interface ChampAffiche {
  nom: string;
  intitule: string;
  unite: string;
  // Présents pour une liste à choisir, absents pour un nombre.
  choix?: { valeur: string; libelle: string }[];
}

export function champAffiche(champ: Champ, bois: BoisDuBassin): ChampAffiche {
  const { nom } = champ;
  const base = { nom, intitule: INTITULES[nom], unite: UNITES[nom] ?? '' };
  if (nom === 'moisDeDebut') return { ...base, choix: MOIS.map((mois, rang) => ({ valeur: String(rang + 1), libelle: mois })) };
  if (champ.sorte === 'entier') return base;
  return { ...base, choix: champ.valeurs.map((valeur) => ({ valeur, libelle: libelleDuChoix(nom, valeur, bois) })) };
}

function libelleDuChoix(nom: string, valeur: string, bois: BoisDuBassin): string {
  if (nom === 'essence') return nomDeLEssence(valeur);
  if (nom === 'classe') return `${valeur} cm${valeur === bois.classesDeDiametre.at(-1) ? ' et plus' : ''}`;
  return CHOIX[valeur];
}

const estUnPrix = (nom: string) => nom.endsWith('CentimesM3');

// Du réglage vers le champ de saisie, et retour : les prix se saisissent en euros.
export function versLaSaisie(nom: string, valeur: unknown): string {
  if (valeur === undefined) return '';
  return estUnPrix(nom) ? String((valeur as number) / CENTIMES_PAR_EURO).replace('.', ',') : String(valeur);
}

function depuisLaSaisie(champ: Champ, saisie: string): unknown {
  if (champ.sorte === 'choix') return saisie;
  const nombre = Number(saisie.replace(',', '.'));
  return estUnPrix(champ.nom) ? Math.round(nombre * CENTIMES_PAR_EURO) : nombre;
}

export type Saisie = Record<string, string>;

export interface Brouillon {
  active: boolean;
  champs: Saisie;
  lignes: Saisie[];
}

export function brouillonDe({ code, active, parametres }: Consigne, bois: BoisDuBassin): Brouillon {
  const forme = formeDeLaConsigne(code, bois);
  const lire = (champs: Champ[], valeurs: Record<string, unknown>) => Object.fromEntries(champs.map(({ nom }) => [nom, versLaSaisie(nom, valeurs[nom])]));
  const lignes = (parametres.lignes ?? []) as Record<string, unknown>[];
  return {
    active,
    champs: lire(forme.champs, parametres),
    lignes: lignes.map((ligne) => lire([...forme.lignes!.cles, ...forme.lignes!.valeurs], ligne)),
  };
}

// La consigne à envoyer. Un champ laissé vide n'est pas envoyé : le serveur dira s'il manque.
export function consigneSaisie(code: CodeConsigne, { active, champs, lignes }: Brouillon, bois: BoisDuBassin): Consigne {
  if (!active) return { code, active, parametres: {} };
  const forme = formeDeLaConsigne(code, bois);
  const lire = (attendus: Champ[], saisie: Saisie) =>
    Object.fromEntries(attendus.filter(({ nom }) => (saisie[nom] ?? '').trim() !== '').map((champ) => [champ.nom, depuisLaSaisie(champ, saisie[champ.nom])]));
  const parametres = lire(champsUtiles(forme.champs, champs), champs);
  if (forme.lignes === undefined) return { code, active, parametres };
  const { cles, valeurs } = forme.lignes;
  return { code, active, parametres: { ...parametres, lignes: lignes.map((ligne) => lire([...cles, ...valeurs], ligne)) } };
}

export function memeConsigne(a: Consigne, b: Consigne): boolean {
  return JSON.stringify([a.active, a.parametres]) === JSON.stringify([b.active, b.parametres]);
}

export function estModifiee(consigne: Consigne, parDefaut: Consigne[]): boolean {
  return !parDefaut.some((c) => c.code === consigne.code && memeConsigne(consigne, c));
}

export function consignesDuMetier(metier: Role, consignes: Consigne[]): Consigne[] {
  const codes = consignesDuRole(metier);
  return consignes.filter((c) => codes.includes(c.code));
}

export interface OngletDeConsignes {
  nom: string;
  consignes: Consigne[];
  // La scierie que l'onglet règle ; null pour les consignes qui valent pour tout son bois.
  scierie: number | null;
}

// Un onglet par métier, et par scierie quand il en a plusieurs.
export function ongletsDesConsignes({ metiers, consignes, scieries }: Pick<ConsignesDuJoueur, 'metiers' | 'consignes' | 'scieries'>): OngletDeConsignes[] {
  return metiers.flatMap((metier): OngletDeConsignes[] =>
    (metier !== 'scieur'
      ? [{ nom: NOMS_DES_METIERS[metier], consignes: consignesDuMetier(metier, consignes), scierie: null }]
      : scieries.map((s) => ({ nom: scieries.length === 1 ? NOMS_DES_METIERS.scieur : nomDeLaScierie(s.rang), consignes: consignesDuMetier(metier, s.consignes), scierie: s.rang }))));
}

// Les protections encore en place, avec le plafond de pertes qu'elles assurent (D-0122, D-0240).
export function protectionsEnPlace(consignes: Consigne[], parDefaut: Consigne[]): string[] {
  return consignes.filter((c) => !estModifiee(c, parDefaut)).flatMap(({ code }) => PROTECTIONS[code] ?? []);
}

export function phraseDuPlafond(pertesMaximalesParSemaine: number): string {
  const part = (pertesMaximalesParSemaine * 100).toLocaleString('fr-FR', { maximumFractionDigits: 1 });
  return `Les réglages par défaut vous protègent pendant une absence : vous ne perdez pas plus de ${part} % de votre valeur par semaine.`;
}

// Le délai « automatique » de la vente change avec l'essence et la saison (D-0299 P5).
export function phraseDuDelai(delais: Record<string, number>): string {
  const jours = Object.values(delais);
  const [court, long] = [Math.min(...jours), Math.max(...jours)];
  const attente = court === long ? `${court} jours` : `de ${court} à ${long} jours selon l’essence`;
  return `En ce moment, un bois abattu peut attendre ${attente}.`;
}
