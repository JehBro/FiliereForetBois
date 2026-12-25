// Dessin de V11 : « Je pars » (U-0095, D-0274 point 1). Jamais obligatoire.

import { consignesActives, consignesReglables, risquesDeLAbsence, type AvantDePartir, type Risque } from '../vues/avant-de-partir';
import { phraseDuPlafond, TEXTES, type ConsignesDuJoueur } from '../vues/consignes';
import type { Finances } from '../vues/finances';
import { phraseDeLAbsence } from '../vues/temps';
import { ouvrirEcran } from './ecran';
import { element } from './elements';
import { choixDeLaVitesse } from './temps';

export interface AccesAuDepart {
  lire(): Promise<{ avant: AvantDePartir; finances: Finances; consignes: ConsignesDuJoueur }>;
  // Rend null si c'est réglé, sinon la phrase à montrer.
  reglerLAbsence(vitesse: number): Promise<string | null>;
}

export function ouvrirAvantDePartir(acces: AccesAuDepart, voirLesConsignes: () => void): Promise<void> {
  return ouvrirEcran('Avant de partir', 'Lecture de vos affaires…', 'Vos affaires n’ont pas pu être lues.', acces.lire, ({ avant, finances, consignes }, fermer) => {
    const versLesConsignes = () => {
      fermer();
      voirLesConsignes();
    };
    const risques = risquesDeLAbsence(avant, finances);
    const actives = consignesActives(consignes);
    const reglables = consignesReglables(consignes);
    const regler = element('button', { class: 'bouton-retour', type: 'button' }, 'Régler mes consignes');
    regler.addEventListener('click', versLesConsignes);
    return [
      element('p', { class: 'chapeau' }, 'Rien ne vous oblige à passer par ici : vous pouvez aussi fermer la page.'),
      vitesse(avant, acces),
      element('section', {}, element('h2', {}, 'Ce qui peut arriver'),
        ...(risques.length === 0 ? [element('p', {}, 'Rien ne presse : vous n’avez ni paiement prévu, ni bois qui attend.')] : [element('ul', { class: 'depart-risques' }, ...risques.map((r) => ligne(r, r.consigne !== null && reglables.has(r.consigne))))])),
      element('section', {}, element('h2', {}, 'Vos consignes actives'),
        actives.length === 0 ? element('p', {}, 'Aucune : personne ne décidera à votre place.') : element('ul', {}, ...actives.map((titre) => element('li', {}, titre))),
        element('p', { class: 'aide' }, phraseDuPlafond(consignes.pertesMaximalesParSemaine)),
        regler),
    ];
  });
}

function vitesse({ vitesses: { absence, minimumAbsence, maximum } }: AvantDePartir, acces: AccesAuDepart): HTMLElement {
  const phrase = element('p', { class: 'aide', role: 'status' }, phraseDeLAbsence(absence));
  const choix = choixDeLaVitesse(absence, minimumAbsence, maximum, async (choisie) => {
    const refus = await acces.reglerLAbsence(choisie);
    phrase.textContent = refus ?? phraseDeLAbsence(choisie);
    return refus;
  });
  return element('section', {}, element('h2', {}, 'Le temps pendant votre absence'), element('label', { class: 'depart-vitesse' }, 'Vitesse du temps', choix), phrase);
}

const ligne = ({ titre, texte, consigne }: Risque, reglable: boolean) =>
  element('li', {}, element('strong', {}, titre), element('span', {}, texte), ...(consigne === null || !reglable ? [] : [element('span', { class: 'aide' }, `Consigne utile : ${TEXTES[consigne].titre.toLowerCase()}.`)]));
