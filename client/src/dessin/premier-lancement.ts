// Dessin de V16 : chaque étape remplace la précédente dans la page.

import type { RoleDEntree } from '../vues/objectifs';
import type { NomDeScenario } from '../vues/scenario';
import * as vue from '../vues/premier-lancement';
import { dessin, element } from './elements';
import { iconesDEntree, iconesDeMetier, logo } from './icones';
import { paysage } from './paysage';

export interface Depart {
  entree: vue.Entree;
  metier: RoleDEntree | null;
  // null pour le tutoriel et un scénario : leur région est imposée (D-0286, D-0173).
  region: string | null;
  scenario?: NomDeScenario;
}

export interface ActionsDuPremierLancement {
  // Rendent null si tout va bien, sinon la phrase à montrer au joueur.
  changerDePseudonyme(pseudonyme: string): Promise<string | null>;
  commencer(depart: Depart): Promise<string | null>;
}

// Pied de page des premières étapes : un relief quelconque, purement décoratif.
const DECOR = paysage({ plaine: 0.45, colline: 0.3, montagne: 0.25 }, 0.6, 1000);

export function afficherPremierLancement(
  page: HTMLElement,
  pseudonymeActuel: string,
  proposition: vue.PropositionDeDepart,
  actions: ActionsDuPremierLancement,
): void {
  let parcours = vue.debutDuParcours();
  let pseudonyme = pseudonymeActuel;

  function aller(suivant: vue.Parcours): void {
    parcours = suivant;
    dessiner();
    // Le clavier et le lecteur d'écran repartent du titre de la nouvelle étape.
    page.querySelector('h1')?.focus();
    window.scrollTo(0, 0);
  }

  function dessiner(): void {
    const contenu = { pseudonyme: etapePseudonyme, entree: etapeEntree, metier: etapeMetier, region: etapeRegion }[parcours.etape]();
    const main = element('main', { class: `etape etape-${parcours.etape}` }, ...contenu);
    page.replaceChildren(entete(parcours.etape), main);
    if (parcours.etape !== 'region') page.append(dessin(DECOR, 'decor'));
  }

  function etapePseudonyme(): HTMLElement[] {
    const saisie = element('input', { id: 'pseudonyme', name: 'pseudonyme', autocomplete: 'nickname', required: '', value: pseudonyme, 'aria-describedby': 'aide-pseudonyme message' });
    const message = zoneDeMessage();
    const formulaire = element(
      'form',
      { class: 'formulaire', novalidate: '' },
      element('label', { for: 'pseudonyme' }, 'Votre pseudonyme'),
      saisie,
      element('p', { id: 'aide-pseudonyme', class: 'aide' }, 'C’est le nom que voient les autres joueurs. Vous pourrez le changer dans votre compte.'),
      message,
      element('button', { class: 'bouton', type: 'submit' }, 'Continuer'),
    );
    envoiUnique(formulaire, message, async () => {
      const refus = saisie.value === pseudonyme ? null : await actions.changerDePseudonyme(saisie.value);
      if (refus !== null) {
        saisie.setAttribute('aria-invalid', 'true');
        saisie.focus();
        return refus;
      }
      pseudonyme = saisie.value.trim();
      aller(vue.pseudonymeValide(parcours));
      return null;
    });
    return [titre('Bienvenue dans ForetBois'), chapeau('Quel nom voulez-vous porter dans le jeu ?'), formulaire];
  }

  function etapeEntree(): HTMLElement[] {
    const message = zoneDeMessage();
    const cartes = vue.cartesDEntree(proposition).map((c) => {
      const carte = element(
        'button',
        { class: c.miseEnAvant ? 'carte carte-en-avant' : 'carte', type: 'button' },
        dessin(iconesDEntree[c.entree], 'icone'),
        element('span', { class: 'carte-titre' }, c.titre),
        element('span', { class: 'carte-phrase' }, c.phrase),
      );
      carte.addEventListener('click', async () => {
        const suivant = vue.choisirEntree(parcours, c.entree);
        if (suivant.etape !== 'entree') return aller(suivant);
        // D-0286 : rien d'autre à choisir, la partie commence.
        carte.disabled = true;
        message.textContent = (await actions.commencer({ entree: c.entree, metier: null, region: null, scenario: c.scenario })) ?? '';
        carte.disabled = false;
      });
      return carte;
    });
    return [
      titre(`${pseudonyme}, comment voulez-vous commencer ?`),
      chapeau('Dans tous les cas, vous êtes libre d’acheter ce que vous voulez.'),
      element('div', { class: 'cartes-entree' }, ...cartes),
      message,
      boutonRetour(),
    ];
  }

  function etapeMetier(): HTMLElement[] {
    const cartes = vue.cartesDeMetier(proposition).map((c) => {
      const carte = element(
        'button',
        { class: 'carte', type: 'button' },
        dessin(iconesDeMetier[c.metier], 'icone'),
        element('span', { class: 'carte-titre' }, c.titre),
        element('span', { class: 'carte-phrase' }, c.phrase),
        element('span', { class: 'carte-detail' }, element('strong', {}, 'Au départ'), ` ${c.situation}`),
        element('span', { class: 'carte-detail' }, element('strong', {}, 'Premier objectif'), ` ${c.premierObjectif}`),
      );
      carte.addEventListener('click', () => aller(vue.choisirMetier(parcours, c.metier)));
      return carte;
    });
    return [
      titre('Quel métier vous attire ?'),
      chapeau('Le métier choisit seulement vos premiers objectifs. Vous pourrez en changer, ou en exercer plusieurs.'),
      element('div', { class: 'cartes-metier' }, ...cartes),
      boutonRetour(),
    ];
  }

  function etapeRegion(): HTMLElement[] {
    const message = zoneDeMessage();
    const formulaire = element(
      'form',
      { novalidate: '' },
      element('fieldset', { class: 'cartes-region' }, element('legend', { class: 'invisible' }, 'Région du bassin'), ...proposition.regions.map(carteDeRegion)),
      message,
      element('div', { class: 'actions' }, boutonRetour(), element('button', { class: 'bouton', type: 'submit' }, 'Commencer la partie')),
    );
    formulaire.addEventListener('change', () => (message.textContent = ''));
    envoiUnique(formulaire, message, async () => {
      const region = new FormData(formulaire).get('region');
      if (typeof region !== 'string') return 'Choisissez une région pour commencer.';
      return actions.commencer({ entree: parcours.entree!, metier: parcours.metier, region });
    });
    return [
      titre('Dans quelle région ?'),
      chapeau('Votre bassin est inventé : aucun lieu réel n’y figure. Sa forêt, son relief et ses scieries ressemblent à ceux de la région choisie.'),
      formulaire,
    ];
  }

  function boutonRetour(): HTMLElement {
    const bouton = element('button', { class: 'bouton-retour', type: 'button' }, 'Retour');
    bouton.addEventListener('click', () => aller(vue.revenir(parcours)));
    return bouton;
  }

  dessiner();
}

function entete(etape: vue.Etape): HTMLElement {
  const reperes = vue.reperes(etape).map(({ libelle, etat }) => element('li', { class: `repere repere-${etat}`, ...(etat === 'en_cours' ? { 'aria-current': 'step' } : {}) }, libelle));
  return element('header', { class: 'entete' }, element('p', { class: 'marque' }, dessin(logo, 'icone'), 'ForetBois'), element('ol', { class: 'reperes', 'aria-label': 'Étapes' }, ...reperes));
}

function carteDeRegion(region: vue.RegionProposee): HTMLElement {
  const c = vue.carteDeRegion(region);
  return element(
    'label',
    { class: 'carte carte-region' },
    dessin(paysage(region.relief, region.partBoisee, 320), 'vignette'),
    element('span', { class: 'carte-titre' }, element('input', { type: 'radio', name: 'region', value: c.id }), c.nom),
    element('span', { class: 'chiffres' }, element('span', {}, c.foret), element('span', {}, c.scieries)),
    element('span', { class: 'carte-phrase' }, c.relief),
  );
}

function titre(texte: string): HTMLElement {
  return element('h1', { tabindex: '-1' }, texte);
}

function chapeau(texte: string): HTMLElement {
  return element('p', { class: 'chapeau' }, texte);
}

function zoneDeMessage(): HTMLElement {
  return element('p', { id: 'message', class: 'message', role: 'alert' });
}

// Un seul envoi à la fois, même si le joueur clique deux fois.
function envoiUnique(formulaire: HTMLFormElement, message: HTMLElement, envoyer: () => Promise<string | null>): void {
  let enCours = false;
  formulaire.addEventListener('submit', async (evenement) => {
    evenement.preventDefault();
    if (enCours) return;
    enCours = true;
    message.textContent = '';
    message.textContent = (await envoyer()) ?? '';
    enCours = false;
  });
}
