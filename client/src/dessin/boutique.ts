// Dessin de la boutique (D-0312) : on choisit, on voit le prix, on choisit comment payer, et on
// apprend que le jeu est gratuit. Aucun champ ne se remplit au clavier.

import type { Formule, Moyen, Passage } from '../../../noyau/src/economie/boutique';
import {
  descriptionDuProduit, fenetreDeRemerciement, FORMULES, formulesDuProduit, MOYENS, moyensDePaiement, nomDuProduit, texteDuPrix, offresDeLaBoutique, type Boutique, type Produit,
} from '../vues/boutique';
import { aide, lignes } from './champs';
import { ouvrirEcran } from './ecran';
import { element } from './elements';
import { lireLeRangement, ranger } from './rangement';

export interface AccesALaBoutique {
  lire(): Promise<Boutique>;
  // Une étape atteinte, pour les statistiques sans nom.
  compter(passage: Passage): void;
}

export const ouvrirLaBoutique = (acces: AccesALaBoutique): Promise<void> => ouvrirEcran('Boutique', 'Chargement de la boutique…', 'La boutique n’a pas pu être chargée.', acces.lire, (boutique) => parcoursDAchat(boutique, acces));

function parcoursDAchat(boutique: Boutique, acces: AccesALaBoutique): HTMLElement[] {
  const page = element('div', { class: 'boutique' });
  choisirUnProduit();
  return [page];

  function montrer(passage: Passage, titre: string, ...contenu: HTMLElement[]): void {
    compterUneFois(passage, acces);
    const h2 = element('h2', { tabindex: '-1' }, titre);
    const premiere = page.childElementCount === 0;
    page.replaceChildren(h2, ...contenu);
    if (!premiere) h2.focus();
  }

  function choisirUnProduit(): void {
    montrer({ etape: 'boutique' }, 'Ce que vous pourriez acheter', element('ul', { class: 'boutique-produits' }, ...offresDeLaBoutique(boutique.offre).map((produit) =>
      element('li', {}, element('h3', {}, nomDuProduit(produit)), aide(descriptionDuProduit(produit)), bouton('Choisir', 'bouton', () => choisirLaFormule(produit))))));
  }

  function choisirLaFormule(produit: Produit): void {
    montrer({ etape: 'formule' }, nomDuProduit(produit), aide('Comment voulez-vous l’acheter ?'),
      element('div', { class: 'actions' }, ...formulesDuProduit(produit).map((formule) => bouton(`${FORMULES[formule]} : ${texteDuPrix(boutique, produit, formule)}`, 'bouton', () => recapituler(produit, formule)))),
      bouton('Retour à la boutique', 'bouton-retour', choisirUnProduit));
  }

  function recapituler(produit: Produit, formule: Formule): void {
    montrer({ etape: 'recapitulatif', formule }, 'Récapitulatif', lignes([['Votre choix', nomDuProduit(produit)], ['Formule', FORMULES[formule]], ['Prix', texteDuPrix(boutique, produit, formule)]]),
      element('div', { class: 'actions' }, bouton('Continuer', 'bouton', () => choisirLeMoyen(produit, formule)), bouton('Changer de formule', 'bouton-retour', () => choisirLaFormule(produit))));
  }

  function choisirLeMoyen(produit: Produit, formule: Formule): void {
    montrer({ etape: 'moyen_de_paiement' }, 'Moyen de paiement', element('div', { class: 'actions' }, ...moyensDePaiement().map((moyen) => bouton(MOYENS[moyen], 'bouton', () => remercier(moyen)))),
      bouton('Retour au récapitulatif', 'bouton-retour', () => recapituler(produit, formule)));
  }

  function remercier(moyen: Moyen): void {
    const { texte, lien } = fenetreDeRemerciement(boutique.lienSoutien);
    montrer({ etape: 'remerciement', moyen }, 'Merci', element('p', { class: 'chapeau' }, texte, ...(lien === null ? [] : [' ', element('a', { href: lien, target: '_blank', rel: 'noopener noreferrer' }, lien), '.'])),
      aide('Rien ne vous a été demandé et rien ne sera débité.'), bouton('Retour à la boutique', 'bouton-retour', choisirUnProduit));
  }
}

function bouton(texte: string, classe: string, action: () => void): HTMLElement {
  const b = element('button', { class: classe, type: 'button' }, texte);
  b.addEventListener('click', action);
  return b;
}

// D-0312 point 4 : un joueur compte une fois par étape. C'est son navigateur qui s'en souvient :
// le serveur ne reçoit que des nombres, sans savoir de qui (D-0120).
const CLE = 'boutique_comptee';
function compterUneFois(passage: Passage, { compter }: AccesALaBoutique): void {
  const deja = new Set((lireLeRangement(CLE) ?? '').split(' '));
  const cle = Object.values(passage).join(':');
  if (deja.has(cle)) return;
  ranger(CLE, [...deja, cle].join(' '));
  compter(passage);
}
