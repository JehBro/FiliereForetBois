// Entrées par rôle et objectifs de départ (V16, V17) : D-0252, D-0260, D-0261.
//
// Un objectif atteint ne rapporte pas d'argent : une marque de progression, puis le suivant.

export type RoleDEntree = 'proprietaire' | 'scieur' | 'negociant' | 'exploitant' | 'transporteur';

export interface Objectif {
  id: string;
  texte: string;
  recompenseCentimes: 0;
}

const PARCELLE = 'la fiche d’une parcelle';
const MARCHE = 'l’écran du marché';
const SCIERIE = 'le panneau de la scierie';
const EXPLOITATION = 'le panneau d’exploitation';
const FLOTTE = 'le panneau de la flotte';

// Où aller quand l'écran existe.
const CHEMINS: Record<string, string> = {
  acheter_foret: 'Ouvrez « Marché », en haut de l’écran, puis « Forêts à vendre ». Choisissez une forêt : sa fiche s’ouvre, et l’onglet Actions permet de faire une offre.',
  acheter_petite_scierie: 'Ouvrez « Scieries », en haut de l’écran. Choisissez une petite scierie et faites une offre, avec un prêt de la banque.',
  monter_son_equipe: 'Ouvrez « Exploitation », en haut de l’écran, puis « Monter une équipe ». L’objectif est atteint quand tous les salariés sont là.',
  acheter_lot_de_grumes: 'Ouvrez « Marché », en haut de l’écran, puis « Coupes à vendre ». Choisissez une coupe et faites une offre. Votre scierie peut aussi acheter seule.',
  acheter_coupe_sur_pied: 'Achetez d’abord une petite scierie, qui recevra le bois. Ouvrez ensuite « Marché », en haut de l’écran, puis « Coupes à vendre ».',
  acheter_camion: 'Ouvrez « Flotte », en haut de l’écran, puis « Acheter un camion ». La banque en prête une partie.',
  vendre_premier_voyage: 'Ouvrez « Flotte », en haut de l’écran, puis « Vendre des voyages ». Choisissez la part de vos camions à proposer aux scieries.',
  remplir_une_semaine: 'Dans « Flotte », le calendrier montre les voyages de chaque camion. Il en faut au moins un vendu par camion, du lundi au vendredi d’une même semaine.',
  acheter_deuxieme_camion: 'Ouvrez « Flotte », en haut de l’écran, puis « Acheter un camion ».',
  commander_coupe: 'Cliquez sur votre forêt, sur la carte ou dans « Mes actifs ». Dans l’onglet Actions de sa fiche, choisissez une coupe et mettez-la en vente : les arbres à couper sont marqués.',
  obtenir_pefc: 'Cliquez sur une de vos forêts, sur la carte ou dans « Mes actifs ». En bas de l’onglet Actions de sa fiche, choisissez PEFC et certifiez-la.',
  vendre_premiere_coupe: 'Cliquez sur une de vos parcelles, sur la carte ou dans « Mes actifs ». L’onglet Actions de sa fiche permet d’y vendre une coupe.',
};

// Le dernier texte est l'écran où cela se passera (inventaire des écrans, D-0262).
const OBJECTIFS: Record<RoleDEntree, [id: string, texte: string, ecran: string | null][]> = {
  proprietaire: [
    ['acheter_foret', 'Acheter une première forêt', 'le panneau d’achat de forêt'],
    ['vendre_premiere_coupe', 'Faire marteler et vendre une première coupe', PARCELLE],
    ['reboiser_parcelle', 'Reboiser une parcelle coupée avec l’aide au renouvellement', PARCELLE],
    ['obtenir_pefc', 'Obtenir la certification PEFC', PARCELLE],
  ],
  scieur: [
    ['acheter_petite_scierie', 'Acheter une petite scierie à ruban avec un emprunt', SCIERIE],
    ['acheter_lot_de_grumes', 'Acheter un premier lot de grumes', MARCHE],
    ['livrer_commande', 'Livrer une première commande du carnet', MARCHE],
    ['vendre_connexes', 'Vendre ses connexes', SCIERIE],
  ],
  negociant: [
    ['acheter_lot_bord_de_route', 'Acheter un lot bord de route', MARCHE],
    ['regler_consigne_de_transport', 'Régler une consigne de transport', 'l’écran des consignes'],
    ['revendre_avec_marge', 'Revendre avec une marge, à une scierie ou par conteneur', MARCHE],
    ['ecouler_stock', 'Écouler un stock avant qu’il se dégrade', 'le panneau du dépôt'],
  ],
  exploitant: [
    ['acheter_coupe_sur_pied', 'Acheter une coupe sur pied', MARCHE],
    ['faire_exploiter', 'La faire exploiter par une entreprise de travaux forestiers', EXPLOITATION],
    ['vendre_par_qualite', 'Vendre les lots par qualité', MARCHE],
    ['monter_son_equipe', 'Monter sa propre équipe', EXPLOITATION],
  ],
  transporteur: [
    ['acheter_camion', 'Acheter un camion grumier', FLOTTE],
    ['vendre_premier_voyage', 'Vendre un premier voyage', FLOTTE],
    ['remplir_une_semaine', 'Remplir une semaine complète de voyages', FLOTTE],
    ['acheter_deuxieme_camion', 'Acheter un deuxième camion', FLOTTE],
  ],
};

// D-0252 : la séquence du tutoriel guidé. On le passe en choisissant d'autres objectifs.
const TUTORIEL: (typeof OBJECTIFS)[RoleDEntree] = [
  ['acheter_foret', 'Acheter une parcelle de forêt', null],
  ['commander_coupe', 'Y commander une coupe', null],
  ['vendre_premiere_coupe', 'Vendre le lot de bois', null],
];

export function rolesDEntree(): RoleDEntree[] {
  return Object.keys(OBJECTIFS) as RoleDEntree[];
}

export function objectifsDuRole(role: RoleDEntree): Objectif[] {
  return OBJECTIFS[role].map(([id, texte]) => ({ id, texte, recompenseCentimes: 0 }));
}

// ---------------------------------------------------------------- V17 (D-0266)

export type Piste = RoleDEntree | 'commune' | 'tutoriel';

export const PISTES: { piste: Piste; nom: string }[] = [
  { piste: 'proprietaire', nom: 'Propriétaire forestier' },
  { piste: 'exploitant', nom: 'Exploitant' },
  { piste: 'transporteur', nom: 'Transporteur' },
  { piste: 'scieur', nom: 'Scieur' },
  { piste: 'negociant', nom: 'Négociant' },
  { piste: 'tutoriel', nom: 'Apprendre pas à pas' },
  { piste: 'commune', nom: 'Carte libre' },
];

export type EtatDObjectif = 'atteint' | 'en_cours' | 'a_venir';

export interface ObjectifSuivi {
  id: string;
  texte: string;
  etat: EtatDObjectif;
  // Réponse à « Montre-moi ».
  ou: string;
}

const ou = (id: string, ecran: string | null) =>
  CHEMINS[id] ?? (ecran === null ? 'L’écran prévu pour cela n’existe pas encore.' : `Cela se fera dans ${ecran}, qui n’existe pas encore.`);

// Dans l'ordre : le premier qui n'est pas atteint est en cours, les suivants attendent.
export function objectifsSuivis(piste: Piste, atteints: string[]): ObjectifSuivi[] {
  if (piste === 'commune') return [];
  const objectifs = piste === 'tutoriel' ? TUTORIEL : OBJECTIFS[piste];
  const rangEnCours = objectifs.findIndex(([id]) => !atteints.includes(id));
  return objectifs.map(([id, texte, ecran], rang) => {
    const attente: EtatDObjectif = rang === rangEnCours ? 'en_cours' : 'a_venir';
    return { id, texte, etat: atteints.includes(id) ? 'atteint' : attente, ou: ou(id, ecran) };
  });
}

// La ligne de l'encart replié.
export function resumeDesObjectifs(suivis: ObjectifSuivi[]): { rang: string; texte: string } {
  if (suivis.length === 0) return { rang: 'Objectifs', texte: 'Choisir un métier à suivre' };
  const enCours = suivis.findIndex((o) => o.etat === 'en_cours');
  if (enCours === -1) return { rang: 'Objectifs', texte: 'Atteints : essayez un autre métier' };
  return { rang: `Objectif ${enCours + 1} sur ${suivis.length}`, texte: suivis[enCours].texte };
}

// ---------------------------------------------------------------- D-0298

const OBJECTIFS_PAR_METIER = 4;

// Les objectifs communs de la carte libre sont remis après janvier.
export function objectifsCommuns(): Objectif[] {
  return [];
}

export function proposeUnAutreMetier(atteints: number): boolean {
  return atteints >= OBJECTIFS_PAR_METIER;
}

// Une ligne par camion, ses voyages vendus du lundi au vendredi.
export function semaineCompleteDeVoyages(voyagesVendusParCamion: number[][]): boolean {
  return voyagesVendusParCamion.length > 0 && voyagesVendusParCamion.every((jours) => jours.every((voyages) => voyages >= 1));
}

export function stockEcouleAvantDegradation(lot: { partVendue: number; classePerdueAvantLaFinDeLaVente: boolean }): boolean {
  return lot.partVendue >= 1 && !lot.classePerdueAvantLaFinDeLaVente;
}
