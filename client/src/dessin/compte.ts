// Dessin de V14 et V20 : mon compte, mes données, et les réglages d'affichage.

import { choixDeLaTaille, CE_QUE_NOUS_GARDONS, nomDuFichier, PHRASE_DU_RECOMMENCEMENT, reglagesDeV20, phraseDeLaSuppression, type Compte } from '../vues/compte';
import { boutonDesConditions } from './conditions';
import { ouvrirEcran } from './ecran';
import { element } from './elements';
import { enregistrer } from './enregistrer';
import { ongletDuModeTest, type AccesAuModeTest } from './mode-test';
import { onglets } from './onglets';
import { choisirLesAnimations, sansAnimation } from './animations';
import { choisirLaTailleDuTexte, tailleDuTexte } from './taille-du-texte';

export interface AccesAuCompte {
  lire(): Promise<Compte>;
  donnees(): Promise<unknown>;
  // Rendent null si c'est fait, sinon la phrase à montrer.
  changerDePseudonyme(pseudonyme: string): Promise<string | null>;
  changerDAdresse(email: string): Promise<string | null>;
  // Celles-ci quittent la partie en cours : la page se recharge.
  seDeconnecter(partout: boolean): Promise<string | null>;
  recommencer(): Promise<string | null>;
  supprimer(): Promise<string | null>;
  modeTest: AccesAuModeTest;
}

export interface TutorielsDuJeu {
  rejouerLeTutoriel(): void;
  revoirLesTutoriels(): void;
}

export function ouvrirLeCompte(acces: AccesAuCompte, tutoriels: TutorielsDuJeu): Promise<void> {
  return ouvrirEcran('Mon compte', 'Chargement de votre compte…', 'Votre compte n’a pas pu être chargé.', acces.lire, (compte, fermer) =>
    onglets('Mon compte', 'compte', [
      { nom: 'Compte', contenu: () => identite(compte, acces) },
      { nom: 'Mes données', contenu: () => mesDonnees(compte, acces) },
      { nom: 'Ma partie', contenu: () => partie(acces) },
      { nom: 'Réglages', contenu: () => [...reglagesDeV20().map((nom) => REGLAGES[nom]()), reglagesDesTutoriels(tutoriels, fermer)] },
      ...(compte.administrateur ? [{ nom: 'Mode test', contenu: () => ongletDuModeTest(acces.modeTest, fermer) }] : []),
    ]));
}

const section = (titre: string, ...contenu: HTMLElement[]) => element('section', { class: 'compte-section' }, element('h2', {}, titre), ...contenu);

function bouton(texte: string, classe: string, action: () => void): HTMLButtonElement {
  const b = element('button', { class: classe, type: 'button' }, texte);
  b.addEventListener('click', action);
  return b;
}

function identite(compte: Compte, acces: AccesAuCompte): HTMLElement[] {
  const message = element('p', { class: 'message', role: 'alert' });
  const quitter = async (partout: boolean) => (message.textContent = (await acces.seDeconnecter(partout)) ?? '');
  return [
    champ('Votre pseudonyme', compte.pseudonyme, { autocomplete: 'nickname' }, 'C’est le nom que voient les autres joueurs.', 'Changer de pseudonyme', async (saisi) => {
      const refus = await acces.changerDePseudonyme(saisi);
      if (refus === null) compte.pseudonyme = saisi;
      return refus ?? { fait: 'C’est changé.' };
    }),
    champ('Votre adresse e-mail', compte.email, { type: 'email', autocomplete: 'email' }, 'Elle sert seulement à vous envoyer un lien de connexion.', 'Changer d’adresse', async (saisi) =>
      (await acces.changerDAdresse(saisi)) ?? { fait: 'Un lien vient de partir vers la nouvelle adresse. Elle remplacera l’ancienne quand vous l’aurez ouvert.' }),
    section('Se déconnecter',
      element('p', {}, 'Votre partie vous attend sur le serveur. Pour revenir, demandez un nouveau lien.'),
      element('div', { class: 'actions' }, bouton('Se déconnecter ici', 'bouton', () => void quitter(false)), bouton('Se déconnecter de tous mes appareils', 'bouton-retour', () => void quitter(true))),
      message),
  ];
}

function champ(intitule: string, valeur: string, attributs: Record<string, string>, explication: string, action: string, envoyer: (saisi: string) => Promise<string | { fait: string }>): HTMLElement {
  const saisie = element('input', { value: valeur, required: '', ...attributs });
  const message = element('p', { class: 'message', role: 'alert' });
  const confirmation = element('p', { class: 'aide', role: 'status' });
  const valider = element('button', { class: 'bouton', type: 'submit' }, action);
  const formulaire = element('form', { class: 'formulaire', novalidate: '' }, element('label', {}, intitule, saisie), element('p', { class: 'aide' }, explication), message, confirmation, valider);
  formulaire.addEventListener('submit', async (e) => {
    e.preventDefault();
    valider.disabled = true;
    const reponse = await envoyer(saisie.value.trim());
    message.textContent = typeof reponse === 'string' ? reponse : '';
    confirmation.textContent = typeof reponse === 'string' ? '' : reponse.fait;
    valider.disabled = false;
  });
  return formulaire;
}

export function mesDonnees(compte: Compte, acces: Pick<AccesAuCompte, 'donnees' | 'supprimer'>): HTMLElement[] {
  const message = element('p', { class: 'message', role: 'alert' });
  const telecharger = async () => {
    try {
      message.textContent = '';
      enregistrer(await acces.donnees(), nomDuFichier('mes-donnees', new Date()));
    } catch {
      message.textContent = 'Vos données n’ont pas pu être préparées. Réessayez dans un instant.';
    }
  };
  return [
    section('Ce que le jeu garde sur vous', element('ul', {}, ...CE_QUE_NOUS_GARDONS.map((t) => element('li', {}, t))), element('p', {}, 'Nous ne vous demandons ni votre nom, ni votre âge.'), boutonDesConditions()),
    section('Récupérer mes données', element('p', {}, 'Un fichier avec votre adresse, votre pseudonyme, votre partie et vos décisions.'), bouton('Télécharger mes données', 'bouton', () => void telecharger()), message),
    aConfirmer('Supprimer mon compte', phraseDeLaSuppression(compte), 'Supprimer mon compte pour toujours', acces.supprimer),
  ];
}

const partie = (acces: AccesAuCompte): HTMLElement[] => [aConfirmer('Recommencer la partie', PHRASE_DU_RECOMMENCEMENT, 'Effacer ma partie et recommencer', acces.recommencer)];

// Une action sans retour : un premier bouton explique, un second agit.
function aConfirmer(titre: string, consequences: string, confirmer: string, agir: () => Promise<string | null>): HTMLElement {
  const zone = element('div', { class: 'compte-confirmation' });
  const montrer = () => {
    const message = element('p', { class: 'message', role: 'alert' });
    const oui = bouton(confirmer, 'bouton bouton-danger', async () => {
      oui.disabled = true;
      message.textContent = (await agir()) ?? '';
      oui.disabled = false;
    });
    const non = bouton('Annuler', 'bouton-retour', demander);
    zone.replaceChildren(element('p', {}, consequences), element('div', { class: 'actions' }, oui, non), message);
    non.focus();
  };
  const demander = () => zone.replaceChildren(bouton(`${titre}…`, 'bouton-retour', montrer));
  demander();
  return section(titre, zone);
}

function reglagesDesTutoriels({ rejouerLeTutoriel, revoirLesTutoriels }: TutorielsDuJeu, fermer: () => void): HTMLElement {
  const puisFermer = (action: () => void) => () => {
    fermer();
    action();
  };
  return section('Tutoriels',
    element('p', {}, 'Le tutoriel guidé vous fait acheter une forêt, commander une coupe et vendre le bois. Les tutoriels courts expliquent chaque écran à sa première ouverture.'),
    element('div', { class: 'actions' }, bouton('Rejouer le tutoriel guidé', 'bouton-retour', puisFermer(rejouerLeTutoriel)), bouton('Revoir les tutoriels courts', 'bouton-retour', puisFermer(revoirLesTutoriels))));
}

const REGLAGES = { taille_du_texte: reglageDuTexte, animations: reglageDesAnimations };

// La couleur et le texte disent la même chose sans l'animation (D-0254).
function reglageDesAnimations(): HTMLElement {
  const saisie = element('input', { type: 'checkbox', ...(sansAnimation() ? {} : { checked: '' }) });
  saisie.addEventListener('change', () => choisirLesAnimations(saisie.checked));
  return element('fieldset', { class: 'compte-tailles' }, element('legend', {}, 'Animations'), element('label', {}, saisie, 'Animer les repères de la carte'), element('p', { class: 'aide' }, 'Ce choix vaut pour ce navigateur.'));
}

function reglageDuTexte(): HTMLElement {
  const choix = choixDeLaTaille().map(({ taille, nom }) => {
    const saisie = element('input', { type: 'radio', name: 'taille-du-texte', ...(taille === tailleDuTexte() ? { checked: '' } : {}) });
    saisie.addEventListener('change', () => choisirLaTailleDuTexte(taille));
    return element('label', {}, saisie, nom);
  });
  return element('fieldset', { class: 'compte-tailles' }, element('legend', {}, 'Taille du texte'), ...choix, element('p', { class: 'aide' }, 'Ce choix vaut pour ce navigateur.'));
}
