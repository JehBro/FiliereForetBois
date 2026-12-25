// Dessin de V15 : entrer dans un monde d'essai, y régler les paramètres du jeu, exporter l'essai.

import { nomDuFichier } from '../vues/compte';
import { chercher, valeurEnTexte, valeurSaisie, type MondeDEssai, type ParametreDuJeu } from '../vues/mode-test';
import { ouvrirEcran } from './ecran';
import { element } from './elements';
import { enregistrer } from './enregistrer';
import { table } from './finances';

export interface AccesAuModeTest {
  // null hors du monde d'essai.
  lire(): Promise<MondeDEssai | null>;
  // Rendent null si c'est fait, sinon la phrase à montrer.
  entrer(dedans: boolean): Promise<string | null>;
  regler(nom: string, valeur: unknown): Promise<string | null>;
}

export function ongletDuModeTest(acces: AccesAuModeTest, fermer: () => void): HTMLElement[] {
  const zone = element('div', { class: 'compte-section' }, element('p', { role: 'status' }, 'Lecture…'));
  void acces.lire().then(
    (monde) => zone.replaceChildren(...(monde === null ? dehors(acces) : dedans(acces, fermer))),
    () => zone.replaceChildren(element('p', { class: 'message' }, 'Le mode test ne répond pas. Réessayez dans un instant.')),
  );
  return [zone];
}

function dehors({ entrer }: AccesAuModeTest): HTMLElement[] {
  return [
    element('p', {}, 'Le monde d’essai est une autre partie, à part de la vôtre. Vous y réglez les paramètres du jeu ; aucun joueur ne voit ces réglages.'),
    boutonQuiPart('Entrer dans le monde d’essai', 'bouton', () => entrer(true)),
  ];
}

function dedans(acces: AccesAuModeTest, fermer: () => void): HTMLElement[] {
  const regler = element('button', { class: 'bouton', type: 'button' }, 'Régler les paramètres');
  regler.addEventListener('click', () => {
    fermer();
    void ouvrirLesParametres(acces);
  });
  return [
    element('p', {}, 'Vous êtes dans le monde d’essai. La vitesse du temps se règle sur la carte, jusqu’au paramètre vitesse_max.'),
    element('div', { class: 'actions' }, regler, boutonQuiPart('Revenir à ma partie', 'bouton-retour', () => acces.entrer(false))),
  ];
}

function boutonQuiPart(texte: string, classe: string, partir: () => Promise<string | null>): HTMLElement {
  const message = element('p', { class: 'message', role: 'alert' });
  const bouton = element('button', { class: classe, type: 'button' }, texte);
  bouton.addEventListener('click', async () => (message.textContent = (await partir()) ?? ''));
  return element('div', {}, bouton, message);
}

function ouvrirLesParametres(acces: AccesAuModeTest): Promise<void> {
  return ouvrirEcran('Mode test', 'Lecture des paramètres…', 'Les paramètres n’ont pas pu être lus.', acces.lire, (lu) => {
    let monde = lu!;
    const recherche = element('input', { type: 'search' });
    const liste = element('div', { class: 'essai-liste' });
    const journal = element('div', {});
    const dessiner = () => {
      const { trouves, caches } = chercher(monde.parametres, recherche.value);
      const vide = recherche.value.trim() === '' ? 'Aucun paramètre réglé pour l’instant. Cherchez-en un par son nom.' : 'Aucun paramètre ne porte ce nom.';
      liste.replaceChildren(
        ...(trouves.length === 0 ? [element('p', {}, vide)] : trouves.map((x) => ligne(x, regler))),
        ...(caches === 0 ? [] : [element('p', { class: 'aide' }, `Et ${caches} autres : précisez la recherche.`)]),
      );
      journal.replaceChildren(monde.reglages.length === 0 ? element('p', {}, 'Aucun réglage.') : table(['Le', 'Jour de jeu', 'Paramètre', 'Avant', 'Après'], [...monde.reglages].reverse().map((r) =>
        [new Date(r.instantReelMs).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }), String(r.jourDeJeu), r.nom, valeurEnTexte(r.ancienneValeur), valeurEnTexte(r.valeur)]), 5));
    };
    const regler = async (nom: string, valeur: unknown) => {
      const refus = await acces.regler(nom, valeur);
      if (refus !== null) return refus;
      monde = (await acces.lire()) ?? monde;
      dessiner();
      return null;
    };
    recherche.addEventListener('input', dessiner);
    dessiner();
    const exporter = element('button', { class: 'bouton', type: 'button' }, 'Exporter le journal des essais');
    exporter.addEventListener('click', () => {
      const { version, region, jourDeJeu, reglages, vitesses } = monde;
      enregistrer({ version, region, jourDeJeu, reglages, vitesses }, nomDuFichier('essais', new Date()));
    });
    return [
      element('p', { class: 'chapeau' }, `Un réglage vaut à partir du prochain jour de jeu, dans ce monde d’essai seulement. Fichier de paramètres : version ${monde.version}.`),
      element('label', { class: 'essai-recherche' }, 'Chercher un paramètre', recherche),
      liste,
      element('section', {}, element('h2', {}, 'Journal des essais'), journal, exporter),
    ];
  });
}

function ligne({ nom, unite, valeur, valeurDuFichier }: ParametreDuJeu, regler: (nom: string, valeur: unknown) => Promise<string | null>): HTMLElement {
  const long = typeof valeurDuFichier === 'object';
  const saisie = long ? element('textarea', { rows: '3', 'aria-label': nom }, valeurEnTexte(valeur)) : element('input', { value: valeurEnTexte(valeur), 'aria-label': nom });
  const message = element('p', { class: 'message', role: 'alert' });
  const envoyer = element('button', { class: 'bouton-retour', type: 'submit' }, 'Régler');
  const formulaire = element('form', { class: 'essai-parametre', novalidate: '' },
    element('strong', {}, nom), element('span', { class: 'aide' }, unite), element('div', {}, saisie, envoyer), element('span', { class: 'aide' }, `Fichier : ${valeurEnTexte(valeurDuFichier)}`), message);
  formulaire.addEventListener('submit', async (e) => {
    e.preventDefault();
    const nouvelle = valeurSaisie(saisie.value, valeurDuFichier);
    if (nouvelle === undefined) {
      message.textContent = 'Cette valeur ne se lit pas.';
      return;
    }
    envoyer.disabled = true;
    message.textContent = (await regler(nom, nouvelle)) ?? '';
    envoyer.disabled = false;
  });
  return formulaire;
}
