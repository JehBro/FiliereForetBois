// Dessin de V19 (D-0272) : mes camions et leur semaine, la vente de voyages, le bilan, l'achat.

import type { CommandeDeCamion } from '../../../noyau/src/partie-assemblee/flotte-du-joueur';
import { lireMontant } from '../vues/fiche-de-parcelle';
import {
  AUCUN_CAMION, AUCUN_CLIENT, caseDuCalendrier, COMMENT_ON_VOUS_CHOISIT, joursDeLaSemaine, ligneDuCamion, ligneDuClient, lignesDuBilan, lignesDuCamionNeuf, lirePart, nomDuCamion, phraseDeLOffre, phraseDuBilan, phraseDuPretDeCamion, phraseDuTarif,
  reglageDeLOffre, titreDeLaSemaine, titreDuBilan, type Flotte,
} from '../vues/flotte';
import { aide, bloc, champDeMontant, choixDeLaDuree, EN_ATTENTE, lignes } from './champs';
import { ouvrirEcran } from './ecran';
import { element } from './elements';
import { table } from './finances';
import { onglets } from './onglets';
import { previsionsDesTransports, type LirePrevisions } from './previsions';

type Commande = CommandeDeCamion | ReturnType<typeof reglageDeLOffre>;

export interface AccesALaFlotte {
  lire(): Promise<Flotte>;
  previsions: LirePrevisions;
  // Rend null si la demande est reçue, sinon la phrase à montrer.
  commander(commande: Commande): Promise<string | null>;
}

export function ouvrirLaFlotte(acces: AccesALaFlotte): Promise<void> {
  return ouvrirEcran('Flotte', 'Chargement de vos camions…', 'Vos camions n’ont pas pu être chargés.', acces.lire, (lue) =>
    onglets('Flotte', 'flotte', [
      { nom: 'Mes camions', contenu: () => mesCamions(lue, acces.commander) },
      { nom: 'Vendre des voyages', contenu: () => vendre(lue, acces.commander) },
      { nom: 'Bilan des voyages', contenu: () => bilan(lue) },
      { nom: 'Acheter un camion', contenu: () => [acheter(lue, acces.commander)] },
      { nom: 'Prévisions', contenu: () => previsionsDesTransports(acces.previsions) },
    ], { rang: lue.camions.length === 0 ? 3 : 0 }));
}

function mesCamions({ jour, camions, semaines, demandeEnAttente }: Flotte, commander: AccesALaFlotte['commander']): HTMLElement[] {
  if (camions.length === 0) return [element('p', {}, AUCUN_CAMION)];
  const calendrier = (semaine: Flotte['semaines'][number], enCours: boolean) => element('section', {},
    element('h2', {}, titreDeLaSemaine(semaine, enCours)),
    table(['', ...joursDeLaSemaine(semaine)], camions.map(({ id }) => [nomDuCamion(id), ...semaine.jours.map((j) => caseDuCalendrier(j, id))]), 8));
  const [passee, enCours] = semaines;
  const reponse = element('p', { class: 'message', role: 'status' });
  // D-0326 P5 : l'acheteur d'occasion.
  const revendre = (camion: number) => {
    if (demandeEnAttente) return '';
    const b = element('button', { class: 'bouton-retour', type: 'button' }, 'Revendre');
    b.addEventListener('click', () => {
      b.disabled = true;
      void commander({ type: 'revendre_un_camion', camion }).then((refus) => {
        reponse.textContent = refus ?? EN_ATTENTE;
        b.disabled = refus === null;
      });
    });
    return b;
  };
  return [
    table(['Camion', 'Âge', 'Prix d’achat', 'Valeur comptable', 'Entretien', 'Prix d’occasion', ''], camions.map((c) => [...ligneDuCamion(c, jour), revendre(c.id)]), 2),
    reponse,
    calendrier(enCours, true),
    calendrier(passee, false),
  ];
}

function vendre(lue: Flotte, commander: AccesALaFlotte['commander']): HTMLElement[] {
  const offreEnClair = element('p', {}, phraseDeLOffre(lue));
  const page = element('div', { class: 'flotte-offre' }, offreEnClair);
  if (lue.camions.length > 0) page.append(reglage(lue, commander, () => offreEnClair.replaceChildren(phraseDeLOffre(lue))));
  page.append(aide(phraseDuTarif(lue)), aide(COMMENT_ON_VOUS_CHOISIT));
  const clients = element('section', {}, element('h2', {}, `Mes clients des ${lue.memoireSemaines} dernières semaines`),
    lue.clients.length === 0 ? element('p', {}, AUCUN_CLIENT) : table(['Client', 'Voyages', 'Recette', 'Dernier voyage'], lue.clients.map(ligneDuClient), 1));
  return [page, clients];
}

function reglage(flotte: Flotte, commander: AccesALaFlotte['commander'], relire: () => void): HTMLElement {
  const { offre } = flotte;
  const part = element('input', { type: 'text', inputmode: 'numeric', size: '4', value: String(offre.partPourCent) });
  const service = element('select', {}, element('option', { value: 'oui' }, 'louer des camions'), element('option', { value: 'non' }, 'attendre les miens'));
  service.value = offre.serviceSiManque ? 'oui' : 'non';
  const message = element('p', { class: 'message', role: 'status' });
  const envoyer = element('button', { class: 'bouton', type: 'submit' }, 'Enregistrer');
  const champ = (intitule: string, ...saisie: (HTMLElement | string)[]) => element('label', { class: 'consigne-champ' }, element('span', {}, intitule), element('span', { class: 'consigne-saisie' }, ...saisie));
  const formulaire = element('form', { class: 'flotte-reglage', novalidate: '' },
    element('div', { class: 'consigne-reglages' }, champ('Part proposée aux autres', part, '%'), champ('Si mon bois manque de camions', service)), envoyer, message);
  formulaire.addEventListener('submit', (e) => {
    e.preventDefault();
    const lue = lirePart(part.value);
    if (lue === null) {
      message.textContent = 'Écrivez un nombre entier de 0 à 100.';
      return;
    }
    envoyer.disabled = true;
    void commander(reglageDeLOffre(lue, service.value === 'oui')).then((refus) => {
      message.textContent = refus ?? 'Enregistré. Le changement compte dès le prochain jour de jeu.';
      envoyer.disabled = false;
      if (refus !== null) return;
      flotte.offre = { partPourCent: lue, serviceSiManque: service.value === 'oui' };
      relire();
    });
  });
  return formulaire;
}

function bilan(lue: Flotte): HTMLElement[] {
  if (lue.camions.length === 0) return [element('p', {}, AUCUN_CAMION)];
  return lue.bilans.map((mois) => element('section', { class: 'flotte-bilan' }, element('h2', {}, titreDuBilan(mois)),
    ...(mois.voyagesVendus === 0 ? [] : [table(['Voyages vendus', 'Total du mois', 'Par voyage'], lignesDuBilan(mois), 1)]), aide(phraseDuBilan(mois, lue))));
}

function acheter(lue: Flotte, commander: AccesALaFlotte['commander']): HTMLElement {
  if (lue.demandeEnAttente) return aide(EN_ATTENTE);
  const [min, max] = lue.dureeDuPretAnnees;
  const { pretMaximumCentimes } = lue.neuf;
  const montant = champDeMontant('Prêt de la banque', pretMaximumCentimes);
  const duree = choixDeLaDuree(min, max);
  duree.value = String(max);
  const pret = element('div', { class: 'consigne-reglages' }, montant.bloc, element('label', { class: 'consigne-champ' }, element('span', {}, 'Durée du prêt'), element('span', { class: 'consigne-saisie' }, duree)));
  const page = element('div', { class: 'assistant' });
  page.append(lignes(lignesDuCamionNeuf(lue)), aide(phraseDuPretDeCamion(lue)), bloc<CommandeDeCamion>(null, pretMaximumCentimes === 0 ? [] : [pret], 'Acheter ce camion', async (commande) => {
    const refus = await commander(commande);
    if (refus === null) page.replaceChildren(aide(EN_ATTENTE));
    return refus;
  }, () => {
    if (pretMaximumCentimes === 0 || montant.saisie.value.trim() === '') return { type: 'acheter_un_camion', pret: null };
    const emprunte = lireMontant(montant.saisie.value);
    return emprunte === null ? null : { type: 'acheter_un_camion', pret: { montant: emprunte, dureeAnnees: Number(duree.value) } };
  }));
  return page;
}
