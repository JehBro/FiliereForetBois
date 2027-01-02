// Les équipes de chantier du joueur et ses chantiers (V18, D-0272) : textes et nombres, sans
// dessin. Tout est calculé par le serveur.

import type { ChantierDuJoueur, EquipeVue as EquipeDuNoyau, ModeleDEquipe, VueDesEquipes } from '../../../noyau/src/partie-assemblee/vue-des-equipes';
import { dateEnClair, type DateDeJeu } from './bassin';
import { nomDeLaParcelle } from './evenements';
import type { Ligne } from './fiche-de-parcelle';
import { montantExact } from './montants';
import { volume } from './scieries';

export type Equipes = VueDesEquipes<DateDeJeu> & { demandeEnAttente: boolean };
export type Equipe = EquipeDuNoyau<DateDeJeu>;
export type Chantier = ChantierDuJoueur<DateDeJeu>;
type Chaine = ModeleDEquipe['chaine'];
type Machine = ModeleDEquipe['machines'][number]['actif'];

const CHAINES: Record<Chaine, { nom: string; description: string }> = {
  mecanisee: { nom: 'Mécanisée', description: 'Une abatteuse coupe, un porteur sort le bois. La plus rapide, sur les terrains où les engins passent.' },
  manuelle: { nom: 'Manuelle', description: 'Deux bûcherons à la tronçonneuse, un débusqueur qui tire les bois. Moins chère à l’achat, plus lente.' },
  cable: { nom: 'Câble', description: 'Un câble tendu sort le bois des fortes pentes, où les engins ne passent pas. Elle ne travaille que là.' },
  cheval: { nom: 'Cheval', description: 'Un bûcheron et un cheval de débardage. Très peu d’argent à avancer, très peu de bois par mois.' },
};

const MACHINES: Record<Machine, [une: string, plusieurs: string]> = {
  abatteuse: ['abatteuse', 'abatteuses'],
  porteur: ['porteur', 'porteurs'],
  debusqueur: ['débusqueur', 'débusqueurs'],
  cable_mat: ['câble-mât équipé', 'câbles-mâts équipés'],
  equipement_bucheron: ['équipement de bûcheron', 'équipements de bûcheron'],
  cheval: ['cheval de débardage équipé', 'chevaux de débardage équipés'],
};

export const nomDeLaChaine = (chaine: Chaine) => CHAINES[chaine].nom;
export const descriptionDeLaChaine = (chaine: Chaine) => CHAINES[chaine].description;
export const nomDeLEquipe = (id: number) => `Équipe ${id}`;

export const nomDuMateriel = ({ actif, nombre }: { actif: Machine; nombre: number }) => `${nombre} ${MACHINES[actif][nombre > 1 ? 1 : 0]}`;

const ETATS: Record<Equipe['etat'], string> = { au_travail: 'Au travail', libre: 'Libre', incomplete: 'Incomplète' };
export const etatDeLEquipe = ({ etat }: Equipe) => ETATS[etat];

export function lignesDeLEquipe(equipe: Equipe): Ligne[] {
  return [
    ['Salariés', `${equipe.salaries} sur ${equipe.salariesVoulus}`],
    ['Bois sorti au plus', `${volume(equipe.capaciteM3ParMois)} par mois`],
    ['Salaires', `${montantExact(equipe.salairesMensuelsCentimes)} par mois`],
    ['Entretien', `${montantExact(equipe.entretienMensuelCentimes)} par mois`],
  ];
}

export const lignesDuMateriel = ({ materiel }: Equipe): string[][] =>
  materiel.map((m) => [nomDuMateriel(m), dateEnClair(m.acheteLe), montantExact(m.nombre * m.prixUnitaireCentimes), montantExact(m.valeurComptableCentimes)]);

export function lignesDeLaRevente({ reventeCentimes, licenciementsCentimes, salaries }: Equipe): Ligne[] {
  return [
    ['Machines d’occasion', montantExact(reventeCentimes)],
    ...(salaries === 0 ? [] : [['Départ des salariés, un mois de préavis compris', `− ${montantExact(licenciementsCentimes)}`] as Ligne]),
    [reventeCentimes >= licenciementsCentimes ? 'Il vous reste' : 'Il vous en coûte', montantExact(Math.abs(reventeCentimes - licenciementsCentimes))],
  ];
}

export const REVENDRE_AU_TRAVAIL = 'Elle est sur un chantier : vous pourrez la revendre quand il sera fini.';

const enPourCent = (part: number) => `${Math.round(part * 100)} %`;

export function phraseDuRecrutement({ chanceDeRecruterParMois: chance }: Pick<Equipes, 'chanceDeRecruterParMois'>, postes: number): string {
  return `${postes === 1 ? 'Un poste est ouvert' : `${postes} postes sont ouverts`}. Chaque premier du mois, chacun a ${enPourCent(chance)} de chances de trouver un salarié. Tant qu’il en manque un, l’équipe ne travaille pas, mais ses machines s’entretiennent et ses salariés se paient.`;
}

// ---------------------------------------------------------------- monter une équipe

export function machinesDuModele({ machines }: ModeleDEquipe): string[][] {
  return machines.map((m) => [nomDuMateriel(m), montantExact(m.prixUnitaireCentimes), montantExact(m.nombre * m.prixUnitaireCentimes)]);
}

export const aPayer = ({ prixCentimes, aideCentimes }: ModeleDEquipe) => prixCentimes - aideCentimes;

export function coutDuModele(modele: ModeleDEquipe): Ligne[] {
  return [
    ['Prix des machines', montantExact(modele.prixCentimes)],
    ['Aide à l’investissement', `− ${montantExact(modele.aideCentimes)}`],
    ['À payer', montantExact(aPayer(modele))],
  ];
}

export function chargesDuModele({ capaciteM3ParMois, salairesMensuelsCentimes, entretienMensuelCentimes }: ModeleDEquipe): Ligne[] {
  return [
    ['Bois sorti au plus', `${volume(capaciteM3ParMois)} par mois`],
    ['Salaires, équipe au complet', `${montantExact(salairesMensuelsCentimes)} par mois`],
    ['Entretien des machines', `${montantExact(entretienMensuelCentimes)} par mois`],
  ];
}

// Ce que chaque m³ coûte quand l'équipe travaille tous les jours.
export function coutAPleinTravail({ capaciteM3ParMois, salairesMensuelsCentimes, entretienMensuelCentimes }: ModeleDEquipe): string {
  const parM3 = montantExact(Math.round((salairesMensuelsCentimes + entretienMensuelCentimes) / capaciteM3ParMois));
  return `Avec du travail tous les jours, salaires et entretien reviennent à environ ${parM3} par m³. S’y ajoutent le gazole, l’assurance et les transferts. Sans chantier, ces charges se paient quand même.`;
}

export function phraseDuPret({ pretMaximumCentimes }: ModeleDEquipe): string {
  return pretMaximumCentimes === 0 ? 'La banque ne prête pas pour cet achat.' : `La banque prête jusqu’à ${montantExact(pretMaximumCentimes)} : les machines servent de garantie.`;
}

export const MACHINES_NEUVES = 'Les machines s’achètent neuves. Personne n’en vend d’occasion dans le bassin pour l’instant.';

// ---------------------------------------------------------------- les chantiers

export function quiFait({ aMesEquipes, dejaAvance }: Chantier): string {
  if (dejaAvance) return 'Une équipe d’une autre région';
  return aMesEquipes ? 'Mes équipes' : 'Une entreprise du bassin';
}

export const offreDAvance = ({ debut, prixCentimes, auLieuDeCentimes }: NonNullable<Chantier['avance']>): string =>
  `Avancer au ${dateEnClair(debut)}, travaux à ${montantExact(prixCentimes)} au lieu de ${montantExact(auLieuDeCentimes)}`;

export function ouEnEst({ etat, debutPrevuLe, finPrevueLe }: Chantier): string {
  const fin = finPrevueLe === null ? '' : `, fin vers le ${dateEnClair(finPrevueLe)}`;
  switch (etat) {
    case 'au_travail': return `En cours${fin}`;
    case 'sol_humide': return 'Arrêté : le sol est trop humide pour les engins';
    case 'danger_de_feu': return 'Arrêté : danger de feu extrême, la forêt est interdite aux engins';
    case 'en_vente': return 'Arrêté : la coupe est remise en vente';
    case 'en_attente': return `${debutPrevu({ debutPrevuLe })}${fin}`;
  }
}

export const debutPrevu = ({ debutPrevuLe }: Pick<Chantier, 'debutPrevuLe'>): string => (debutPrevuLe === null ? 'En attente, pas avant un an' : `Début vers le ${dateEnClair(debutPrevuLe)}`);

export const commencerAvant = ({ limite }: Pick<Chantier, 'limite'>): string =>
  limite === null ? '' : `${dateEnClair(limite.le)}, sinon ${limite.ensuite === 'penalite' ? 'une pénalité' : 'la coupe est perdue'}`;

const dureeEnJours = (jours: number) => (jours <= 1 ? '1 jour' : `${jours} jours`);

export const PREMIERE_LIBRE = 'La première équipe libre';

// Les équipes à qui donner ce chantier, avec le temps qu'il leur faut.
export const choixDeLEquipe = ({ equipesPossibles }: Pick<Chantier, 'equipesPossibles'>, equipes: Pick<Equipe, 'id' | 'chaine'>[]): { valeur: string; libelle: string }[] => [
  { valeur: '', libelle: PREMIERE_LIBRE },
  ...equipesPossibles.map(({ equipe, jours }) => {
    const { chaine } = equipes.find((e) => e.id === equipe)!;
    return { valeur: String(equipe), libelle: `${nomDeLEquipe(equipe)}, ${nomDeLaChaine(chaine).toLowerCase()}, environ ${dureeEnJours(jours)}` };
  }),
];

// Qui travaille où, semaine par semaine : une ligne par équipe au complet.
export function semainesDesEquipes({ equipes, planDesChantiers: { semaines } }: Pick<Equipes, 'equipes' | 'planDesChantiers'>): { entetes: string[]; lignes: string[][] } {
  const travail = (equipe: number) => semaines.map(({ travaux }) =>
    travaux.filter((t) => t.equipe === equipe).map((t) => `${nomDeLaParcelle(t.unite)}, ${dureeEnJours(t.jours)}, ${volume(t.volumeM3)}`).join(' ; ') || 'Rien de prévu');
  return {
    entetes: ['Équipe', ...semaines.map((s) => `Semaine du ${dateEnClair(s.du)}`)],
    lignes: equipes.filter((e) => e.etat !== 'incomplete').map(({ id }) => [nomDeLEquipe(id), ...travail(id)]),
  };
}

export const SI_RIEN_NE_S_ARRETE = 'Ce que vos équipes feront si rien n’arrête les chantiers : un sol trop humide ou un danger de feu extrême décale tout.';
export const AUCUN_CHANTIER = 'Aucun chantier pour l’instant. Vos équipes travaillent sur les coupes que vous achetez, et aujourd’hui seule votre scierie en achète. Le bois de vos forêts se vend sur pied : son acheteur s’occupe du chantier.';
export const COMMENT_CA_MARCHE = 'Vos équipes prennent d’abord vos chantiers les plus anciens, un à la fois, sans attendre leur tour derrière les autres. Une coupe confiée à une entreprise entre dans la file du bassin. Décalé, un chantier laisse passer ceux qui arrivent avant sa nouvelle date. Pour l’avancer, une équipe vient exprès d’une autre région : elle coûte plus cher, et les autres chantiers du bassin gardent leur tour. Ne décalez pas un chantier sans fin : une coupe achetée et jamais commencée revient à son vendeur. Les dates supposent que rien n’arrête les chantiers d’ici là.';
export const POURQUOI_TOUT_EST_ARRETE: Record<NonNullable<Equipes['arret']>, string> = {
  sol_humide: 'C’est la période humide : les engins s’embourberaient, aucun chantier du bassin ne travaille. Chacun reprendra quand le sol portera de nouveau.',
  danger_de_feu: 'Année sèche, danger de feu extrême : les engins n’ont pas le droit d’entrer en forêt. Tous les chantiers du bassin attendent la fin du mois.',
};
