// Dessin de V10 : le retour en jeu, par-dessus la carte grisée (D-0268 points 1 et 2).

import { dateEnClair } from '../vues/bassin';
import { niveauDe } from '../vues/evenements';
import { grandsEvenements, ligneDUnEvenement, lienVersLeJournal, parcelleQuiPresse, phraseDuRattrapage, resumeDuRetour, type Retour } from '../vues/retour';
import { creerEcran } from './ecran';
import { element } from './elements';
import { niveauDAlerte } from './journal';

export interface SuitesDuRetour {
  // Le joueur a lu son résumé.
  lu(): void;
  // Ferme l'écran, puis la carte va à la parcelle qui presse, sinon à celles du joueur.
  reprendre(unite: number | null): void;
  ouvrirLeJournal(): void;
}

const LIGNES_AU_FIL_DU_CALCUL = 8;

// Rend de quoi redessiner l'écran à chaque tranche calculée par le serveur.
export function ouvrirLeRetour(suites: SuitesDuRetour): (retour: Retour, termine: boolean) => void {
  const { dialogue, contenu, fermer } = creerEcran('Pendant votre absence');
  let resume: Retour | null = null;
  let versLeJournal = false;
  // Pendant le calcul, il n'y a encore rien à reprendre.
  dialogue.addEventListener('cancel', (e) => resume === null && e.preventDefault());
  dialogue.addEventListener('close', () => {
    if (resume === null) return;
    suites.lu();
    if (versLeJournal) suites.ouvrirLeJournal();
    else suites.reprendre(parcelleQuiPresse(resume));
  });

  return (retour, termine) => {
    dialogue.querySelector<HTMLElement>('.carte-fermer')!.hidden = !termine;
    if (!termine) {
      contenu.replaceChildren(...rattrapage(retour));
      return;
    }
    const premierAffichage = resume === null;
    resume = retour;
    const reprendre = element('button', { class: 'bouton', type: 'button' }, 'Reprendre la partie');
    reprendre.addEventListener('click', fermer);
    const journal = element('button', { class: 'bouton-retour', type: 'button' }, lienVersLeJournal(retour));
    journal.addEventListener('click', () => {
      versLeJournal = true;
      fermer();
    });
    contenu.replaceChildren(
      element('p', { class: 'chapeau' }, `Depuis votre dernière visite, le ${dateEnClair(retour.depuis)}.`),
      element('ul', { class: 'retour-resume' }, ...resumeDuRetour(retour).map(({ texte, evenement }) =>
        element('li', {}, texte, ...(evenement === null || niveauDe(evenement.nom) === 'information' ? [] : [niveauDAlerte(niveauDe(evenement.nom))])))),
      element('div', { class: 'consigne-actions' }, reprendre, journal),
    );
    if (premierAffichage) reprendre.focus();
  };
}

function rattrapage(retour: Retour): HTMLElement[] {
  const phrase = phraseDuRattrapage(retour);
  return [
    element('p', { class: 'chapeau', role: 'status' }, phrase),
    element('progress', { class: 'retour-barre', max: String(Math.max(1, retour.moisTotal)), value: String(retour.moisRattrapes), 'aria-label': phrase }),
    element('ul', { class: 'retour-resume' }, ...grandsEvenements(retour.evenements).slice(0, LIGNES_AU_FIL_DU_CALCUL).map((e) => element('li', {}, ligneDUnEvenement(e)))),
  ];
}
