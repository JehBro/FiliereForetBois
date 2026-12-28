// Dessin de V6 : l'écran des consignes, un onglet par métier (U-0101, D-0267).
// La semaine en cours et la prévision à 4 semaines viendront avec les actifs du joueur.

import retirer from 'lucide-static/icons/trash-2.svg';
import bouclier from 'lucide-static/icons/shield-check.svg';
import { champsUtiles, formeDeLaConsigne, lireConsigne, type Champ, type Consigne } from '../../../noyau/src/supply/consignes';
import {
  brouillonDe, champAffiche, consigneSaisie, estModifiee, memeConsigne, ongletsDesConsignes, phraseDuDelai, phraseDuPlafond, protectionsEnPlace, TEXTES,
  type ConsignesDuJoueur, type OngletDeConsignes, type Saisie,
} from '../vues/consignes';
import { ouvrirEcran } from './ecran';
import { dessin, element } from './elements';
import { onglets } from './onglets';

export interface AccesAuxConsignes {
  lire(): Promise<ConsignesDuJoueur>;
  // Rend null si la consigne est enregistrée, sinon la phrase à montrer.
  regler(consigne: Consigne, scierie: number | null): Promise<string | null>;
}

export function ouvrirLesConsignes(acces: AccesAuxConsignes): Promise<void> {
  return ouvrirEcran('Mes consignes', 'Chargement de vos consignes…', 'Vos consignes n’ont pas pu être chargées.', acces.lire, (joueur) => [
    element('p', { class: 'chapeau' }, 'Vos consignes décident pour vous chaque jour de jeu, même en votre absence.'),
    ...(joueur.metiers.length === 0 ? sansActif(joueur) : parMetier(joueur, acces)),
  ]);
}

// D-0267 point 1 : un métier sans actif n'a pas d'onglet.
function sansActif({ consignes, parDefaut, pertesMaximalesParSemaine }: ConsignesDuJoueur): HTMLElement[] {
  return [
    element('section', { class: 'consignes-protections' },
      element('h2', {}, dessin(bouclier, 'icone'), 'Déjà prévu pour vous'),
      element('p', {}, phraseDuPlafond(pertesMaximalesParSemaine)),
      element('ul', {}, ...protectionsEnPlace(consignes, parDefaut).map((texte) => element('li', {}, texte))),
    ),
    element('p', {}, 'Vous ne possédez encore ni forêt, ni camion, ni scierie. Les réglages de chaque métier s’ouvriront ici avec votre premier achat.'),
  ];
}

function parMetier(joueur: ConsignesDuJoueur, acces: AccesAuxConsignes): HTMLElement[] {
  const plafond = element('p', { class: 'aide' }, phraseDuPlafond(joueur.pertesMaximalesParSemaine));
  const enregistrer = async (reglee: Consigne, onglet: OngletDeConsignes) => {
    const refus = await acces.regler(reglee, onglet.scierie);
    // Une même consigne peut servir à deux métiers.
    if (refus === null) for (const o of tous.filter((o) => o.scierie === onglet.scierie)) o.consignes = o.consignes.map((c) => (c.code === reglee.code ? reglee : c));
    return refus;
  };
  const tous = ongletsDesConsignes(joueur);
  return [plafond, ...onglets('Mes métiers', 'consignes', tous.map((onglet) => ({
    nom: onglet.nom,
    contenu: () => onglet.consignes.map((c) => ficheDeConsigne(c, joueur, (reglee) => enregistrer(reglee, onglet))),
  })))];
}

function ficheDeConsigne(depart: Consigne, { bois, parDefaut, delaisDeVente }: ConsignesDuJoueur, enregistrer: (consigne: Consigne) => Promise<string | null>): HTMLElement {
  let enVigueur = depart;
  let brouillon = brouillonDe(depart, bois);
  const { code } = depart;
  const { titre, explication } = TEXTES[code];
  const forme = formeDeLaConsigne(code, bois);

  const marque = element('span', {});
  const interrupteur = element('input', { type: 'checkbox' });
  const reglages = element('div', { class: 'consigne-reglages' });
  const message = element('p', { class: 'message', role: 'alert' });
  const confirmation = element('p', { class: 'aide', role: 'status' });
  const appliquer = element('button', { class: 'bouton', type: 'submit' }, 'Appliquer');
  const revenir = element('button', { class: 'bouton-retour', type: 'button' }, 'Revenir au réglage par défaut');

  const formulaire = element('form', { class: 'consigne', 'aria-label': titre, novalidate: '' },
    element('header', {}, element('h2', {}, titre), marque, element('label', { class: 'consigne-interrupteur' }, interrupteur, 'Activée')),
    element('p', {}, explication),
    reglages,
    message,
    element('div', { class: 'consigne-actions' }, appliquer, revenir, confirmation),
  );

  interrupteur.addEventListener('change', () => {
    brouillon.active = interrupteur.checked;
    // Une consigne à lignes s'ouvre avec une première ligne à remplir.
    if (brouillon.active && forme.lignes !== undefined && brouillon.lignes.length === 0) brouillon.lignes.push({});
    dessiner();
  });
  revenir.addEventListener('click', () => void envoyer(parDefaut.find((c) => c.code === code)!));
  formulaire.addEventListener('submit', (e) => {
    e.preventDefault();
    const lue = lireConsigne(consigneSaisie(code, brouillon, bois), bois);
    if (lue === null) message.textContent = forme.lignes === undefined ? 'Il manque une valeur, ou l’une d’elles est impossible.' : 'Remplissez chaque ligne une seule fois par bois, avec des nombres entiers de m³.';
    else void envoyer(lue);
  });
  dessiner();
  return formulaire;

  async function envoyer(consigne: Consigne): Promise<void> {
    appliquer.disabled = true;
    const refus = await enregistrer(consigne);
    if (refus === null) {
      enVigueur = consigne;
      brouillon = brouillonDe(consigne, bois);
    }
    dessiner();
    message.textContent = refus ?? '';
    confirmation.textContent = refus === null ? 'Enregistré. S’applique au prochain jour de jeu.' : '';
  }

  function dessiner(): void {
    const modifiee = estModifiee(enVigueur, parDefaut);
    marque.className = modifiee ? 'consigne-marque consigne-modifiee' : 'consigne-marque';
    marque.textContent = modifiee ? 'Modifiée' : 'Réglage par défaut';
    revenir.hidden = !modifiee;
    interrupteur.checked = brouillon.active;
    reglages.hidden = !brouillon.active;
    reglages.replaceChildren(...champsUtiles(forme.champs, brouillon.champs).map((c) => saisir(c, brouillon.champs)), ...lignes(), ...delai());
    noterUnChangement();
  }

  function delai(): HTMLElement[] {
    return brouillon.champs.vente === 'avant_degradation' ? [element('p', { class: 'aide consigne-delai' }, phraseDuDelai(delaisDeVente))] : [];
  }

  function noterUnChangement(): void {
    message.textContent = '';
    confirmation.textContent = '';
    appliquer.disabled = memeConsigne(consigneSaisie(code, brouillon, bois), enVigueur);
  }

  function lignes(): HTMLElement[] {
    if (forme.lignes === undefined) return [];
    const champs = [...forme.lignes.cles, ...forme.lignes.valeurs];
    const ajouter = element('button', { class: 'bouton-retour', type: 'button' }, 'Ajouter une ligne');
    ajouter.addEventListener('click', () => {
      brouillon.lignes.push({});
      dessiner();
    });
    return [
      ...brouillon.lignes.map((ligne, rang) => {
        const oter = element('button', { class: 'consigne-retirer', type: 'button', 'aria-label': `Retirer la ligne ${rang + 1}`, title: 'Retirer la ligne' }, dessin(retirer, 'icone'));
        oter.addEventListener('click', () => {
          brouillon.lignes.splice(rang, 1);
          dessiner();
        });
        return element('div', { class: 'consigne-ligne', role: 'group', 'aria-label': `Ligne ${rang + 1}` }, ...champs.map((c) => saisir(c, ligne)), oter);
      }),
      ajouter,
    ];
  }

  function saisir(champ: Champ, saisie: Saisie): HTMLElement {
    const { nom, intitule, unite, choix } = champAffiche(champ, bois);
    const valeur = saisie[nom] ?? '';
    const controle = choix === undefined
      ? element('input', { type: 'text', inputmode: 'decimal', size: '6', value: valeur })
      : element('select', {}, ...(valeur === '' ? [element('option', { value: '' }, 'À choisir')] : []), ...choix.map((c) => element('option', { value: c.valeur, ...(c.valeur === valeur ? { selected: '' } : {}) }, c.libelle)));
    // Une liste peut faire apparaître d'autres champs ; un nombre se tape sans redessiner.
    controle.addEventListener(choix === undefined ? 'input' : 'change', () => {
      saisie[nom] = controle.value;
      if (!forme.champs.some((c) => c.si?.nom === nom)) return noterUnChangement();
      dessiner();
      reglages.querySelector('select')?.focus();
    });
    return element('label', { class: 'consigne-champ' }, element('span', {}, intitule), element('span', { class: 'consigne-saisie' }, controle, unite));
  }
}
