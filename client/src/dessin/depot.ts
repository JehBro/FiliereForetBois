// Dessin de V5 (D-0330) : construire un dépôt de bois, puis suivre ce qu'il contient et le vendre.

import type { CommandeDeDepot, SorteDeDepot } from '../../../noyau/src/partie-assemblee/depot-du-joueur';
import type { CommandeDeVente } from '../../../noyau/src/partie-assemblee/ventes-au-bord-de-la-route';
import {
  COMMENT_SE_VEND_LE_DEPOT, DEPOT_VIDE, lignesDeMonDepot, lignesDuProjet, lireLaTaille, NOM_DE_LA_SORTE, phraseDeLAutorisation, phraseDeLaSorte, phraseDesCamions, POURQUOI_UN_DEPOT,
  reglageDesCamions, SORTES, type Depot, type MonDepot,
} from '../vues/depot';
import { montantExact } from '../vues/montants';
import { aide, EN_ATTENTE, lignes } from './champs';
import { ouvrirEcran } from './ecran';
import { element } from './elements';
import { tableDeMonBois } from './marche';

export interface AccesAuDepot {
  lire(): Promise<Depot>;
  // Rend null si la demande est reçue, sinon la phrase à montrer.
  commander(commande: CommandeDeDepot | CommandeDeVente | ReturnType<typeof reglageDesCamions>): Promise<string | null>;
}

// Ce que le joueur a déjà choisi, gardé pendant qu'il cherche une place sur la carte.
export interface Projet {
  sorte: SorteDeDepot;
  taille: string;
  site: number | null;
}

export type ChoisirSurLaCarte = (emplacements: Depot['emplacements'], choisi: (site: number | null) => void) => void;

const PREMIER_PROJET: Projet = { sorte: 'sec', taille: '1000', site: null };

export function ouvrirLeDepot(acces: AccesAuDepot, choisirSurLaCarte: ChoisirSurLaCarte, projet: Projet = PREMIER_PROJET): Promise<void> {
  return ouvrirEcran('Dépôt', 'Chargement de votre dépôt…', 'Votre dépôt n’a pas pu être chargé.', acces.lire, (lu, fermer) => {
    if (lu.demandeEnAttente) return [aide(EN_ATTENTE)];
    if (lu.depot !== null) return monDepot(lu, lu.depot, acces.commander);
    const surLaCarte = (suivant: Projet) => {
      fermer();
      choisirSurLaCarte(lu.emplacements, (site) => void ouvrirLeDepot(acces, choisirSurLaCarte, { ...suivant, site: site ?? suivant.site }));
    };
    return [construire(lu, projet, surLaCarte, acces.commander)];
  });
}

function construire(lu: Depot, projet: Projet, surLaCarte: (projet: Projet) => void, commander: AccesAuDepot['commander']): HTMLElement {
  const taille = element('input', { type: 'text', inputmode: 'numeric', size: '8', value: projet.taille });
  const sorte = element('select', {}, ...SORTES.map((s) => element('option', { value: s }, NOM_DE_LA_SORTE[s])));
  sorte.value = projet.sorte;
  const choisie = () => sorte.value as SorteDeDepot;
  const detail = element('div', {});
  const message = element('p', { class: 'message', role: 'alert' });
  const placer = element('button', { class: 'bouton-retour', type: 'button' }, projet.site === null ? 'Choisir sur la carte' : 'Changer de place');
  const envoyer = element('button', { class: 'bouton', type: 'submit' }, 'Construire');
  const champ = (intitule: string, ...saisie: (HTMLElement | string)[]) => element('label', { class: 'consigne-champ' }, element('span', {}, intitule), element('span', { class: 'consigne-saisie' }, ...saisie));
  const remplir = () => {
    const lue = lireLaTaille(taille.value, lu.capaciteMaxM3);
    detail.replaceChildren(aide(phraseDeLaSorte(choisie(), lu)), lignes([...lignesDuProjet(lu.couts[choisie()], lue), ['En caisse', montantExact(lu.disponibleCentimes)]]), aide(phraseDeLAutorisation(lu.autorisation, lue)));
  };
  const formulaire = element('form', { class: 'fiche-action depot-projet', novalidate: '' },
    element('p', {}, POURQUOI_UN_DEPOT), champ('Type', sorte), champ(`Place, ${lu.capaciteMaxM3.toLocaleString('fr-FR')} m³ au plus`, taille, 'm³'), detail,
    element('div', { class: 'consigne-champ' }, element('span', {}, 'Emplacement'), element('span', { class: 'consigne-saisie' }, projet.site === null ? 'À choisir' : 'Choisi', placer)), message, envoyer);
  taille.addEventListener('input', remplir);
  sorte.addEventListener('change', remplir);
  placer.addEventListener('click', () => surLaCarte({ sorte: choisie(), taille: taille.value, site: projet.site }));
  formulaire.addEventListener('submit', (e) => {
    e.preventDefault();
    const capaciteM3 = lireLaTaille(taille.value, lu.capaciteMaxM3);
    if (capaciteM3 === null) message.textContent = `Écrivez un nombre entier de 1 à ${lu.capaciteMaxM3.toLocaleString('fr-FR')}.`;
    else if (projet.site === null) message.textContent = 'Choisissez d’abord une place sur la carte.';
    else {
      envoyer.disabled = true;
      void commander({ type: 'construire_un_depot', sorte: choisie(), capaciteM3, site: projet.site }).then((refus) => {
        if (refus === null) formulaire.replaceChildren(aide(EN_ATTENTE));
        else message.textContent = refus;
        envoyer.disabled = false;
      });
    }
  });
  remplir();
  return formulaire;
}

function monDepot(lu: Depot, depot: MonDepot, commander: AccesAuDepot['commander']): HTMLElement[] {
  return [
    lignes(lignesDeMonDepot(depot)),
    camions(lu, commander),
    element('section', {}, element('h2', {}, 'Bois au dépôt'), ...(depot.bois.length === 0 ? [element('p', {}, DEPOT_VIDE)] : [aide(COMMENT_SE_VEND_LE_DEPOT), tableDeMonBois(depot.bois, 'depot', commander)])),
  ];
}

// La même consigne C4 que sur l'écran « Mes consignes ».
function camions(lu: Depot, commander: AccesAuDepot['commander']): HTMLElement {
  const etat = { enlevements: lu.enlevements, aUneScierie: lu.aUneScierie };
  const phrase = element('p', {});
  const message = element('p', { class: 'message', role: 'status' });
  const changer = element('button', { class: 'bouton-retour', type: 'button' });
  const remplir = () => {
    phrase.textContent = phraseDesCamions(etat);
    changer.textContent = etat.enlevements.destination === 'depot' ? 'Ne plus rien envoyer au dépôt' : 'Envoyer mon bois au dépôt';
  };
  changer.addEventListener('click', () => {
    const { priorite, destination } = etat.enlevements;
    const suivante = destination === 'depot' ? 'scierie' : 'depot';
    changer.disabled = true;
    void commander(reglageDesCamions(priorite, suivante)).then((refus) => {
      message.textContent = refus ?? 'Enregistré. Le changement compte dès le prochain jour de jeu.';
      changer.disabled = false;
      if (refus !== null) return;
      etat.enlevements = { priorite, destination: suivante };
      remplir();
    });
  });
  remplir();
  return element('section', {}, element('h2', {}, 'Mes camions'), phrase, changer, message);
}
