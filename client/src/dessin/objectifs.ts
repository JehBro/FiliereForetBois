// Dessin de V17 : l'encart des objectifs, replié en bas à gauche de la carte (D-0266).

import croix from 'lucide-static/icons/x.svg';
import fait from 'lucide-static/icons/circle-check.svg';
import cercle from 'lucide-static/icons/circle.svg';
import drapeau from 'lucide-static/icons/flag.svg';
import deplier from 'lucide-static/icons/chevron-up.svg';
import { objectifsSuivis, PISTES, resumeDesObjectifs, type EtatDObjectif, type ObjectifSuivi, type Piste } from '../vues/objectifs';
import { dessin, element } from './elements';

const MARQUES: Record<EtatDObjectif, { icone: string; mot: string }> = {
  atteint: { icone: fait, mot: 'Atteint' },
  en_cours: { icone: drapeau, mot: 'En cours' },
  a_venir: { icone: cercle, mot: 'À venir' },
};

export interface SuiviDesObjectifs {
  piste: Piste;
  atteints: string[];
  // Rend null si le changement est enregistré, sinon la phrase à montrer.
  suivre(piste: Piste): Promise<string | null>;
}

export interface EncartDesObjectifs {
  encart: HTMLElement;
  // Le rouvre quand le joueur l'a masqué.
  rouvrir: HTMLElement;
  atteindre(ids: string[]): void;
  // V20 : revenir à la première étape du tutoriel guidé.
  rejouerLeTutoriel(): void;
}

// Rend l'encart, le bouton qui le rouvre quand le joueur l'a masqué, et de quoi le tenir à jour.
export function encartDesObjectifs(suivi: SuiviDesObjectifs): EncartDesObjectifs {
  let { piste, atteints } = suivi;
  const entete = element('button', { class: 'objectifs-entete', type: 'button', 'aria-expanded': 'false', 'aria-controls': 'objectifs-detail' });
  const detail = element('div', { id: 'objectifs-detail', class: 'objectifs-detail', hidden: '' });
  const masquer = element('button', { class: 'carte-fermer', type: 'button', 'aria-label': 'Masquer les objectifs', title: 'Masquer les objectifs' }, dessin(croix, 'icone'));
  const encart = element('section', { class: 'carte-objectifs', 'aria-label': 'Objectifs' }, entete, masquer, detail);
  const rouvrir = element('button', { type: 'button', hidden: '' }, dessin(drapeau, 'icone'), 'Objectifs');

  entete.addEventListener('click', () => {
    ouvrirLeDetail(detail.hidden);
  });
  const ouvrirLeDetail = (ouvert: boolean) => {
    detail.hidden = !ouvert;
    entete.setAttribute('aria-expanded', String(ouvert));
  };
  const montrer = (visible: boolean) => {
    encart.hidden = !visible;
    rouvrir.hidden = visible;
    (visible ? entete : rouvrir).focus();
  };
  masquer.addEventListener('click', () => montrer(false));
  rouvrir.addEventListener('click', () => montrer(true));

  const message = element('p', { class: 'message', role: 'status' });
  const contenu = element('div', {});
  detail.append(contenu, choixDeLaPiste(), message);
  const liste = detail.querySelector('select')!;
  remplir();
  if (piste === 'tutoriel') ouvrirLeDetail(true);
  return {
    rejouerLeTutoriel: () => {
      montrer(true);
      ouvrirLeDetail(true);
      liste.value = 'tutoriel';
      liste.dispatchEvent(new Event('change'));
    },
    encart,
    rouvrir,
    atteindre: (ids) => {
      if (ids.length === atteints.length) return;
      atteints = ids;
      remplir();
    },
  };

  function remplir(): void {
    const suivis = objectifsSuivis(piste, atteints);
    const { rang, texte } = resumeDesObjectifs(suivis);
    entete.replaceChildren(element('span', { class: 'objectifs-rang' }, rang, dessin(deplier, 'icone')), element('strong', {}, texte));
    contenu.replaceChildren(
      suivis.length === 0
        ? element('p', { class: 'aide' }, 'La carte libre n’impose aucun objectif. Vous pouvez suivre ceux d’un métier.')
        : element('ol', { class: 'objectifs-liste' }, ...suivis.map((o) => ligne(o, piste === 'tutoriel' && o.etat === 'en_cours'))),
    );
  }

  function choixDeLaPiste(): HTMLElement {
    const liste = element('select', {}, ...PISTES.map(({ piste: valeur, nom }) => element('option', { value: valeur, ...(valeur === piste ? { selected: '' } : {}) }, nom)));
    liste.addEventListener('change', () => {
      const precedente = piste;
      piste = liste.value as Piste;
      message.textContent = '';
      remplir();
      void suivi.suivre(piste).then((refus) => {
        if (refus === null) return;
        piste = precedente;
        liste.value = precedente;
        message.textContent = refus;
        remplir();
      });
    });
    return element('label', { class: 'objectifs-piste' }, 'Objectifs suivis', liste);
  }
}

// Pendant le tutoriel, l'étape en cours s'explique sans qu'on le demande.
function ligne(objectif: ObjectifSuivi, dejaExplique: boolean): HTMLElement {
  const { icone, mot } = MARQUES[objectif.etat];
  const reponse = element('p', { class: 'aide', role: 'status' }, dejaExplique ? objectif.ou : '');
  const montreMoi = element('button', { class: 'objectifs-montrer', type: 'button', 'aria-label': `Montre-moi : ${objectif.texte}` }, 'Montre-moi');
  montreMoi.addEventListener('click', () => (reponse.textContent = reponse.textContent === '' ? objectif.ou : ''));
  return element('li', { class: `objectif-${objectif.etat}` },
    dessin(icone, 'icone'),
    element('div', {}, element('p', { class: 'objectif-texte' }, element('span', { class: 'objectifs-rang' }, mot), objectif.texte), montreMoi, reponse),
  );
}
