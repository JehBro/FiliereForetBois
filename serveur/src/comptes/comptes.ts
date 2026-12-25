// Comptes des joueurs : e-mail et pseudonyme, connexion par lien, sessions, administration.
//
// D-0058 : un compte par adresse e-mail, la partie rattachée au compte.
// D-0062 : pas de mot de passe ; un lien à usage unique, valable duree_validite_lien.
// D-0074 : on ne garde que l'adresse et le pseudonyme ; export et suppression en libre-service.
// D-0170 (I-0056 M1 à M10, stories U-0002 à U-0017) : le détail des écrans de compte.
//
// Chaque fonction reçoit l'état et l'heure et rend le nouvel état : le Durable Object
// ne fait que garder cet état et appeler ces fonctions (tests du lot T6).
// Les jetons ne sont jamais gardés en clair, seulement leur empreinte (ARCHITECTURE §8.5).

import { createHash, randomBytes } from 'node:crypto';

export type Role = 'joueur' | 'administrateur';
export type IdCompte = string;

export interface ParametresComptes {
  dureeValiditeLienMs: number; // duree_validite_lien
  dureeSessionMs: number; // duree_session
  limiteLiensParHeure: number; // limite_liens_par_heure, par adresse
  // duree_blocage (U-0017, D-0250) : refus pendant cette durée une fois la limite atteinte.
  // Sans valeur, le refus dure tant que la limite est atteinte sur l'heure glissante.
  dureeBlocageMs?: number;
  delaiEffacementMs: number; // delai_effacement
  versionConditions: string; // version en vigueur des conditions d'utilisation
}

export type Motif = 'activation' | 'connexion' | 'confirmation_adresse' | 'avis_changement_adresse';

// Un e-mail que le Worker doit faire partir. Un avis sans lien porte un jeton vide.
export interface Envoi {
  a: string;
  jeton: string;
  motif: Motif;
}

interface Compte {
  id: IdCompte;
  // null une fois effacée, delai_effacement après la suppression.
  email: string | null;
  // null dès la suppression : l'historique affiche alors « ancien joueur ».
  pseudonyme: string | null;
  role: Role;
  suspendu: boolean;
  // Le premier lien utilisé confirme l'adresse (U-0003, fusionnée dans U-0002).
  adresseConfirmee: boolean;
  conditions: { version: string; instant: number };
  supprimeLe: number | null;
  // Instants des derniers liens de connexion envoyés (limite_liens_par_heure).
  liensEnvoyes: number[];
  // Groupes de joueurs choisis par l'administrateur (accès au feedback, D-0209 R5).
  groupes: string[];
}

interface Lien {
  compte: IdCompte;
  motif: 'activation' | 'connexion' | 'confirmation_adresse';
  expireLe: number;
  nouvelEmail?: string;
}

interface Session {
  compte: IdCompte;
  expireLe: number;
}

export interface EntreeJournalAdmin {
  auteur: IdCompte;
  action: 'suspendre' | 'reactiver' | 'ajouter_au_groupe' | 'retirer_du_groupe';
  compte: IdCompte;
  instant: number;
}

// Un type plutôt qu'une interface : il se range sous un objet JSON quelconque.
export type EtatComptes = {
  comptes: Record<IdCompte, Compte>;
  // Liens et sessions rangés par empreinte de leur jeton.
  liens: Record<string, Lien>;
  sessions: Record<string, Session>;
  journalAdmin: EntreeJournalAdmin[];
  prochainNumero: number;
};

export interface Resultat {
  etat: EtatComptes;
  reponse: string;
  envois: Envoi[];
}

export interface Ouverture {
  etat: EtatComptes;
  session: string;
  compte: IdCompte;
}

export type FicheAdministrateur = {
  compte: IdCompte;
  pseudonyme: string;
  suspendu: boolean;
  role: Role;
  adresseConfirmee: boolean;
  supprime: boolean;
  groupes: string[];
};

export const CODES_D_ERREUR = [
  'conditions_non_acceptees',
  'adresse_invalide',
  'adresse_prise',
  'pseudonyme_invalide',
  'pseudonyme_pris',
  'lien_invalide_ou_expire',
  'compte_inconnu',
  'reserve_aux_administrateurs',
  'groupe_invalide',
] as const;
export type CodeDErreur = (typeof CODES_D_ERREUR)[number];

// Le message est le code : il traverse ainsi l'appel entre Worker et Durable Object.
export class ErreurDeCompte extends Error {
  constructor(readonly code: CodeDErreur) {
    super(code);
  }
}

const NOM_D_UN_COMPTE_SUPPRIME = 'ancien joueur';
const MS_PAR_HEURE = 3_600_000; // constante : limite_liens_par_heure se compte sur une heure
const OCTETS_PAR_JETON = 32; // constante : 256 bits d'aléa par jeton
const LONGUEUR_MAX_PSEUDONYME = 30; // constante : garde-fou d'affichage, pas une règle du jeu
const FORME_D_UNE_ADRESSE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// U-0006 : la même réponse, que l'adresse existe ou non.
const REPONSE_NEUTRE = 'Si cette adresse peut recevoir un lien, il vient de partir.';
const REPONSE_INSCRIPTION = 'Un lien d\'activation vient de partir vers cette adresse.';
const REPONSE_CHANGEMENT = 'Un lien de confirmation vient de partir vers la nouvelle adresse.';

export function etatVide(): EtatComptes {
  return { comptes: {}, liens: {}, sessions: {}, journalAdmin: [], prochainNumero: 1 };
}

// ---------------------------------------------------------------- inscription et connexion

// U-0002, U-0004 : e-mail, pseudonyme et acceptation explicite des conditions.
export function inscrire(
  etat: EtatComptes,
  email: string,
  pseudonyme: string,
  conditionsAcceptees: boolean,
  maintenant: number,
  p: ParametresComptes,
): Resultat {
  if (!conditionsAcceptees) throw new ErreurDeCompte('conditions_non_acceptees');
  const adresse = normaliserAdresse(email);
  if (compteParAdresse(etat, adresse) !== null) throw new ErreurDeCompte('adresse_prise');
  const id = `compte-${etat.prochainNumero}`;
  const nom = pseudonymeLibre(etat, id, pseudonyme);
  const compte: Compte = {
    id,
    email: adresse,
    pseudonyme: nom,
    role: 'joueur',
    suspendu: false,
    adresseConfirmee: false,
    conditions: { version: p.versionConditions, instant: maintenant },
    supprimeLe: null,
    liensEnvoyes: [],
    groupes: [],
  };
  const avecCompte = { ...etat, comptes: { ...etat.comptes, [id]: compte }, prochainNumero: etat.prochainNumero + 1 };
  const { etat: nouvelEtat, jeton } = creerLien(avecCompte, { compte: id, motif: 'activation', expireLe: maintenant + p.dureeValiditeLienMs });
  return { etat: nouvelEtat, reponse: REPONSE_INSCRIPTION, envois: [{ a: adresse, jeton, motif: 'activation' }] };
}

// D-0074, U-0011 : le pseudonyme se change librement, tant qu'il reste unique.
export function changerDePseudonyme(etat: EtatComptes, compte: IdCompte, pseudonyme: string): EtatComptes {
  return remplacerCompte(etat, { ...lireCompte(etat, compte), pseudonyme: pseudonymeLibre(etat, compte, pseudonyme) });
}

// Rend le pseudonyme nettoyé, ou refuse s'il est vide, trop long ou porté par un autre compte.
function pseudonymeLibre(etat: EtatComptes, compte: IdCompte, pseudonyme: string): string {
  const nom = pseudonyme.trim();
  if (nom === '' || nom.length > LONGUEUR_MAX_PSEUDONYME) throw new ErreurDeCompte('pseudonyme_invalide');
  const dejaPris = Object.values(etat.comptes).some((c) => c.id !== compte && c.pseudonyme?.toLowerCase() === nom.toLowerCase());
  if (dejaPris) throw new ErreurDeCompte('pseudonyme_pris');
  return nom;
}

// U-0006 : rien ne part vers une adresse inconnue, un compte supprimé ou suspendu,
// ni au-delà de limite_liens_par_heure ; la réponse affichée ne le dit jamais.
export function demanderLien(etat: EtatComptes, email: string, maintenant: number, p: ParametresComptes): Resultat {
  const rien: Resultat = { etat, reponse: REPONSE_NEUTRE, envois: [] };
  const compte = FORME_D_UNE_ADRESSE.test(email.trim()) ? compteParAdresse(etat, normaliserAdresse(email)) : null;
  if (compte === null || compte.suspendu || compte.email === null) return rien;
  const fenetre = Math.max(MS_PAR_HEURE, p.dureeBlocageMs ?? 0);
  const recents = compte.liensEnvoyes.filter((instant) => maintenant - instant < fenetre);
  if (estBloque(recents, maintenant, p)) return rien;
  const avecEnvoi = remplacerCompte(etat, { ...compte, liensEnvoyes: [...recents, maintenant] });
  const { etat: nouvelEtat, jeton } = creerLien(avecEnvoi, { compte: compte.id, motif: 'connexion', expireLe: maintenant + p.dureeValiditeLienMs });
  return { etat: nouvelEtat, reponse: REPONSE_NEUTRE, envois: [{ a: compte.email, jeton, motif: 'connexion' }] };
}

// U-0017 : la limite se compte sur l'heure glissante ; atteinte, elle bloque les demandes
// pendant duree_blocage à partir de l'envoi qui l'a atteinte.
function estBloque(recents: number[], maintenant: number, p: ParametresComptes): boolean {
  const dansLHeure = recents.filter((instant) => maintenant - instant < MS_PAR_HEURE);
  if (dansLHeure.length >= p.limiteLiensParHeure) return true;
  if (p.dureeBlocageMs === undefined) return false;
  for (let i = p.limiteLiensParHeure - 1; i < recents.length; i++) {
    const premier = recents[i - (p.limiteLiensParHeure - 1)];
    const limiteAtteinte = recents[i] - premier < MS_PAR_HEURE;
    if (limiteAtteinte && maintenant - recents[i] < p.dureeBlocageMs) return true;
  }
  return false;
}

// Un lien sert une fois, avant son expiration. Il confirme l'adresse (activation),
// ou la nouvelle adresse (U-0011), puis ouvre une session sur cet appareil.
export function utiliserLien(etat: EtatComptes, jeton: string, maintenant: number, p: ParametresComptes): Ouverture {
  const cle = empreinte(jeton);
  const lien = etat.liens[cle];
  if (lien === undefined || maintenant > lien.expireLe) throw new ErreurDeCompte('lien_invalide_ou_expire');
  const compte = etat.comptes[lien.compte];
  if (compte === undefined || compte.supprimeLe !== null || compte.suspendu) throw new ErreurDeCompte('lien_invalide_ou_expire');

  const { [cle]: _utilise, ...liensRestants } = etat.liens;
  let confirme: Compte = { ...compte, adresseConfirmee: true };
  if (lien.motif === 'confirmation_adresse' && lien.nouvelEmail !== undefined) {
    if (compteParAdresse(etat, lien.nouvelEmail) !== null) throw new ErreurDeCompte('adresse_prise');
    confirme = { ...confirme, email: lien.nouvelEmail };
  }
  const session = jetonAleatoire();
  const nouvelEtat: EtatComptes = {
    ...remplacerCompte({ ...etat, liens: liensRestants }, confirme),
    sessions: { ...etat.sessions, [empreinte(session)]: { compte: compte.id, expireLe: maintenant + p.dureeSessionMs } },
  };
  return { etat: nouvelEtat, session, compte: compte.id };
}

// p reste dans la signature : la durée est fixée à l'ouverture, mais l'appelant
// passe toujours les paramètres en vigueur.
export function compteDeLaSession(etat: EtatComptes, session: string, maintenant: number, p: ParametresComptes): IdCompte | null {
  void p;
  const trouvee = etat.sessions[empreinte(session)];
  if (trouvee === undefined || maintenant > trouvee.expireLe) return null;
  const compte = etat.comptes[trouvee.compte];
  if (compte === undefined || compte.supprimeLe !== null || compte.suspendu) return null;
  return compte.id;
}

// U-0008 : seule la session de cet appareil est fermée.
export function deconnecter(etat: EtatComptes, session: string): EtatComptes {
  const { [empreinte(session)]: _fermee, ...sessions } = etat.sessions;
  return { ...etat, sessions };
}

// U-0008 : sur tous les appareils ; les liens de connexion en attente ne valent plus rien non plus.
export function deconnecterPartout(etat: EtatComptes, compte: IdCompte): EtatComptes {
  return retirerAccesDuCompte(etat, compte);
}

// ---------------------------------------------------------------- conditions d'utilisation (U-0004)

export function doitAccepterLesConditions(etat: EtatComptes, compte: IdCompte, versionEnVigueur: string): boolean {
  return lireCompte(etat, compte).conditions.version !== versionEnVigueur;
}

export function accepterLesConditions(etat: EtatComptes, compte: IdCompte, version: string, maintenant: number): EtatComptes {
  return remplacerCompte(etat, { ...lireCompte(etat, compte), conditions: { version, instant: maintenant } });
}

export function acceptation(etat: EtatComptes, compte: IdCompte): { version: string; instant: number } {
  return { ...lireCompte(etat, compte).conditions };
}

// ---------------------------------------------------------------- adresse, export, suppression

// U-0011, I-0056 M5 : l'adresse ne change qu'une fois la nouvelle confirmée ; l'ancienne est prévenue.
export function changerDAdresse(etat: EtatComptes, compte: IdCompte, nouvelEmail: string, maintenant: number, p: ParametresComptes): Resultat {
  const actuel = lireCompte(etat, compte);
  const adresse = normaliserAdresse(nouvelEmail);
  if (compteParAdresse(etat, adresse) !== null) throw new ErreurDeCompte('adresse_prise');
  const { etat: nouvelEtat, jeton } = creerLien(etat, {
    compte,
    motif: 'confirmation_adresse',
    expireLe: maintenant + p.dureeValiditeLienMs,
    nouvelEmail: adresse,
  });
  const envois: Envoi[] = [{ a: adresse, jeton, motif: 'confirmation_adresse' }];
  if (actuel.email !== null) envois.push({ a: actuel.email, jeton: '', motif: 'avis_changement_adresse' });
  return { etat: nouvelEtat, reponse: REPONSE_CHANGEMENT, envois };
}

export function emailDuCompte(etat: EtatComptes, compte: IdCompte): string | null {
  return etat.comptes[compte]?.email ?? null;
}

// U-0013 : ce que le jeu garde du joueur, dans un format lisible.
export function exporter(etat: EtatComptes, compte: IdCompte, partie: unknown, journal: unknown[]) {
  const c = lireCompte(etat, compte);
  return { email: c.email ?? '', pseudonyme: c.pseudonyme ?? NOM_D_UN_COMPTE_SUPPRIME, partie, journal };
}

// U-0014 : le pseudonyme disparaît tout de suite, les sessions et liens aussi ;
// l'adresse attend delai_effacement (purger).
export function supprimer(etat: EtatComptes, compte: IdCompte, maintenant: number): EtatComptes {
  const c = lireCompte(etat, compte);
  const sansAcces = retirerAccesDuCompte(etat, compte);
  return remplacerCompte(sansAcces, { ...c, pseudonyme: null, supprimeLe: maintenant, liensEnvoyes: [] });
}

// Efface les adresses des comptes supprimés depuis delai_effacement, et les liens
// et sessions échus.
export function purger(etat: EtatComptes, maintenant: number, p: ParametresComptes): EtatComptes {
  const comptes: Record<IdCompte, Compte> = {};
  for (const c of Object.values(etat.comptes)) {
    const aEffacer = c.supprimeLe !== null && maintenant - c.supprimeLe >= p.delaiEffacementMs;
    comptes[c.id] = aEffacer ? { ...c, email: null } : c;
  }
  return {
    ...etat,
    comptes,
    liens: garderLesValables(etat.liens, maintenant),
    sessions: garderLesValables(etat.sessions, maintenant),
  };
}

export function nomAffiche(etat: EtatComptes, compte: IdCompte): string {
  return etat.comptes[compte]?.pseudonyme ?? NOM_D_UN_COMPTE_SUPPRIME;
}

// ---------------------------------------------------------------- rôles et administration (U-0015, U-0016)

export function role(etat: EtatComptes, compte: IdCompte): Role {
  return lireCompte(etat, compte).role;
}

// Appelée par le serveur pour les comptes désignés dans sa configuration, jamais depuis le navigateur.
export function nommerAdministrateur(etat: EtatComptes, compte: IdCompte): EtatComptes {
  return remplacerCompte(etat, { ...lireCompte(etat, compte), role: 'administrateur' });
}

export function suspendre(etat: EtatComptes, auteur: IdCompte, compte: IdCompte, maintenant: number): EtatComptes {
  verifierAdministrateur(etat, auteur);
  const suspendu = remplacerCompte(retirerAccesDuCompte(etat, compte), { ...lireCompte(etat, compte), suspendu: true });
  return journaliser(suspendu, { auteur, action: 'suspendre', compte, instant: maintenant });
}

export function reactiver(etat: EtatComptes, auteur: IdCompte, compte: IdCompte, maintenant: number): EtatComptes {
  verifierAdministrateur(etat, auteur);
  const reactive = remplacerCompte(etat, { ...lireCompte(etat, compte), suspendu: false });
  return journaliser(reactive, { auteur, action: 'reactiver', compte, instant: maintenant });
}

// L'administrateur ne voit ni lien ni session : l'état n'en garde que l'empreinte.
export function ficheAdministrateur(etat: EtatComptes, auteur: IdCompte, compte: IdCompte): FicheAdministrateur {
  verifierAdministrateur(etat, auteur);
  const c = lireCompte(etat, compte);
  return {
    compte: c.id,
    pseudonyme: c.pseudonyme ?? NOM_D_UN_COMPTE_SUPPRIME,
    suspendu: c.suspendu,
    role: c.role,
    adresseConfirmee: c.adresseConfirmee,
    supprime: c.supprimeLe !== null,
    groupes: [...c.groupes],
  };
}

// D-0209 R5 : l'administrateur range les joueurs en groupes pour leur ouvrir le feedback.
export function ajouterAuGroupe(etat: EtatComptes, auteur: IdCompte, compte: IdCompte, groupe: string, maintenant: number): EtatComptes {
  verifierAdministrateur(etat, auteur);
  const c = lireCompte(etat, compte);
  const nom = groupe.trim();
  if (nom === '') throw new ErreurDeCompte('groupe_invalide');
  if (c.groupes.includes(nom)) return etat;
  const avecGroupe = remplacerCompte(etat, { ...c, groupes: [...c.groupes, nom] });
  return journaliser(avecGroupe, { auteur, action: 'ajouter_au_groupe', compte, instant: maintenant });
}

export function retirerDuGroupe(etat: EtatComptes, auteur: IdCompte, compte: IdCompte, groupe: string, maintenant: number): EtatComptes {
  verifierAdministrateur(etat, auteur);
  const c = lireCompte(etat, compte);
  if (!c.groupes.includes(groupe)) return etat;
  const sansGroupe = remplacerCompte(etat, { ...c, groupes: c.groupes.filter((g) => g !== groupe) });
  return journaliser(sansGroupe, { auteur, action: 'retirer_du_groupe', compte, instant: maintenant });
}

export function groupesDuCompte(etat: EtatComptes, compte: IdCompte): string[] {
  return [...lireCompte(etat, compte).groupes];
}

export function journalAdministrateur(etat: EtatComptes): EntreeJournalAdmin[] {
  return [...etat.journalAdmin];
}

// ---------------------------------------------------------------- outils internes

function normaliserAdresse(email: string): string {
  const adresse = email.trim().toLowerCase();
  if (!FORME_D_UNE_ADRESSE.test(adresse)) throw new ErreurDeCompte('adresse_invalide');
  return adresse;
}

// Compte actif ou en attente qui porte cette adresse ; un compte supprimé ne la retient plus.
function compteParAdresse(etat: EtatComptes, adresse: string): Compte | null {
  return Object.values(etat.comptes).find((c) => c.email === adresse && c.supprimeLe === null) ?? null;
}

function lireCompte(etat: EtatComptes, compte: IdCompte): Compte {
  const trouve = etat.comptes[compte];
  if (trouve === undefined) throw new ErreurDeCompte('compte_inconnu');
  return trouve;
}

function remplacerCompte(etat: EtatComptes, compte: Compte): EtatComptes {
  return { ...etat, comptes: { ...etat.comptes, [compte.id]: compte } };
}

function verifierAdministrateur(etat: EtatComptes, auteur: IdCompte): void {
  if (etat.comptes[auteur]?.role !== 'administrateur') throw new ErreurDeCompte('reserve_aux_administrateurs');
}

function journaliser(etat: EtatComptes, entree: EntreeJournalAdmin): EtatComptes {
  return { ...etat, journalAdmin: [...etat.journalAdmin, entree] };
}

function creerLien(etat: EtatComptes, lien: Lien): { etat: EtatComptes; jeton: string } {
  const jeton = jetonAleatoire();
  return { etat: { ...etat, liens: { ...etat.liens, [empreinte(jeton)]: lien } }, jeton };
}

function retirerAccesDuCompte(etat: EtatComptes, compte: IdCompte): EtatComptes {
  const autres = <T extends { compte: IdCompte }>(table: Record<string, T>) =>
    Object.fromEntries(Object.entries(table).filter(([, valeur]) => valeur.compte !== compte));
  return { ...etat, liens: autres(etat.liens), sessions: autres(etat.sessions) };
}

function garderLesValables<T extends { expireLe: number }>(table: Record<string, T>, maintenant: number): Record<string, T> {
  return Object.fromEntries(Object.entries(table).filter(([, valeur]) => maintenant <= valeur.expireLe));
}

// Le serveur a droit à l'aléa de la plateforme (le noyau, non : D-0136).
function jetonAleatoire(): string {
  return randomBytes(OCTETS_PAR_JETON).toString('hex');
}

function empreinte(jeton: string): string {
  return createHash('sha256').update(jeton).digest('hex');
}
