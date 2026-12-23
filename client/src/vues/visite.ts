// Cadre permanent et déroulé d'une visite : D-0253, D-0254, D-0262, D-0268, D-0269.

export type ModeDePartie = 'solo' | 'scenario' | 'multijoueur';

// D-0148, D-0149 : le joueur règle la vitesse et la pause seulement quand il joue seul.
export function controleDuTempsVisible(mode: ModeDePartie): boolean {
  return mode !== 'multijoueur';
}

export function elementsDuBandeau(): ('date_et_saison' | 'tresorerie' | 'valeur_nette' | 'alertes')[] {
  return ['date_et_saison', 'tresorerie', 'valeur_nette', 'alertes'];
}

export function ecransDeLaBarre(): string[] {
  return ['consignes', 'marche', 'finances_et_scores', 'journal', 'encyclopedie', 'cartes', 'compte'];
}

const NOMBRE_D_ECRANS = 20; // D-0262 : V1 à V20

export function ecrans(): string[] {
  return Array.from({ length: NOMBRE_D_ECRANS }, (_, i) => `V${i + 1}`);
}

// Le gain de carte vient après le résumé, jamais avant (D-0253 P5).
export function ordreALArrivee(): ('retour' | 'resume' | 'gain_de_carte' | 'carte')[] {
  return ['retour', 'resume', 'gain_de_carte', 'carte'];
}

// D-0254 P6 : aucun e-mail de jeu en janvier.
export function emailsEnvoyes(): string[] {
  return ['lien_de_connexion'];
}

// Les dates sont au format AAAA-MM-JJ : l'ordre du texte est l'ordre des jours.
function parDate(a: string, b: string): number {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

// D-0254 P3.
export function listeADecider<C extends { objet: string; dateLimite: string }>(choix: C[]): C[] {
  return [...choix].sort((a, b) => parDate(a.dateLimite, b.dateLimite));
}

export interface EvenementJournal {
  date: string;
  type: string;
  texte: string;
}

export function filtrerJournal(evenements: EvenementJournal[], filtre: { types?: string[]; depuis?: string }): EvenementJournal[] {
  return evenements.filter(
    (e) => (filtre.types === undefined || filtre.types.includes(e.type)) && (filtre.depuis === undefined || e.date >= filtre.depuis),
  );
}

export type EcranDeRetour =
  | { ecran: 'rattrapage'; joursFaits: number; joursTotal: number }
  | { ecran: 'resume_de_l_absence'; evenements: EvenementJournal[] };

export function ecranDeRetour(rattrapage: { joursFaits: number; joursTotal: number }, journalDeLAbsence: EvenementJournal[]): EcranDeRetour {
  if (rattrapage.joursFaits < rattrapage.joursTotal) return { ecran: 'rattrapage', ...rattrapage };
  return { ecran: 'resume_de_l_absence', evenements: journalDeLAbsence };
}

const LIGNES_DU_RESUME = 5; // D-0253 P4

// Les plus récents d'abord ; s'ils ne tiennent pas, la dernière ligne renvoie au journal.
export function resumeDeLAbsence(journalDeLAbsence: EvenementJournal[]): string[] {
  const recents = [...journalDeLAbsence].sort((a, b) => parDate(b.date, a.date)).map((e) => `${e.date} : ${e.texte}`);
  if (recents.length <= LIGNES_DU_RESUME) return recents;
  const affiches = recents.slice(0, LIGNES_DU_RESUME - 1);
  return [...affiches, `${recents.length - affiches.length} autres événements dans le journal`];
}

function anneeDe(evenement: EvenementJournal): number {
  return Number(evenement.date.split('-')[0]);
}

// D-0269 : le détail des dernières années de jeu, puis un bilan par année.
export function journalConserve(
  evenements: EvenementJournal[],
  anneeCourante: number,
  dureeDetailAnnees: number,
): { details: EvenementJournal[]; bilansParAnnee: number[] } {
  const premiereAnneeDetaillee = anneeCourante - dureeDetailAnnees + 1;
  const anciennes = evenements.map(anneeDe).filter((annee) => annee < premiereAnneeDetaillee);
  return {
    details: evenements.filter((e) => anneeDe(e) >= premiereAnneeDetaillee),
    bilansParAnnee: [...new Set(anciennes)].sort((a, b) => a - b),
  };
}
