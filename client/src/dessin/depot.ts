// Dessin de V5 (D-0330, D-0333) : mes dépôts et leur bois, en construire un, renforcer une desserte.

import type { SorteDeDepot } from '../../../noyau/src/partie-assemblee/depot-du-joueur';
import type { CommandeDeDepot } from '../../../noyau/src/partie-assemblee/depots-de-la-partie';
import type { CommandeDeVoyage } from '../../../noyau/src/partie-assemblee/voyages-reserves';
import type { OrdreDePlan } from '../../../noyau/src/partie-assemblee/plans-du-joueur';
import type { CommandeDeVente } from '../../../noyau/src/partie-assemblee/ventes-au-bord-de-la-route';
import {
  ANNULER_A_TEMPS, AUCUN_BOIS_A_TRANSPORTER, AUCUN_DEPOT, COMMENT_SE_VEND_LE_DEPOT, coutDuProjet, DEPOT_VIDE, DESSERTE_BONNE, EN_RESERVE, ligneDeLaDesserte, lignesDeMonDepot, lignesDuProjet, lireLaSurface, NOM_DE_LA_SORTE, NOM_DU_TERRAIN, nomDuDepot, OU_LE_POSER,
  ligneDeLaReservation, nomDuJour, nomDuTransport, phraseDeLAutorisation, phraseDeLaSorte, phraseDesAnnulations, phraseDesCamions, phraseDuBoisSurPiste, phraseDuPretDeDepot, POURQUOI_RENFORCER, POURQUOI_RESERVER, prixDeLaReservation, POURQUOI_UN_DEPOT, reglageDesCamions, SORTES, type Depot, type MonDepot, type ProjetChiffre,
} from '../vues/depot';
import { nomDeLaParcelle } from '../vues/evenements';
import { lireMontant } from '../vues/fiche-de-parcelle';
import { montantExact } from '../vues/montants';
import { MESSAGES_DE_REFUS } from '../vues/premier-lancement';
import { aide, champDeMontant, choixDeLaDuree, EN_ATTENTE, lignes } from './champs';
import { ouvrirEcran } from './ecran';
import { element } from './elements';
import { table } from './finances';
import { tableDeMonBois } from './marche';
import { onglets } from './onglets';
import { planDesCamions } from './plans-du-joueur';

type Commander = (commande: CommandeDeDepot | CommandeDeVente | CommandeDeVoyage | OrdreDePlan | ReturnType<typeof reglageDesCamions>) => Promise<string | null>;

export interface AccesAuDepot {
  lire(): Promise<Depot>;
  // Rend null si la demande est reçue, sinon la phrase à montrer.
  commander: Commander;
}

// Ce que le joueur a déjà choisi, gardé pendant qu'il cherche une place sur la carte.
export interface Projet {
  enForet: boolean;
  sorte: SorteDeDepot;
  surface: string;
  terrain: string;
  // Rang de l'emplacement dans le bassin.
  site: number | null;
}

export type ChoisirSurLaCarte = (emplacements: { x: number; y: number }[], choisi: (rang: number | null) => void) => void;

const PREMIER_PROJET: Projet = { enForet: false, sorte: 'sec', surface: '500', terrain: '500', site: null };
const ONGLET_CONSTRUIRE = 1;

export function ouvrirLeDepot(acces: AccesAuDepot, choisirSurLaCarte: ChoisirSurLaCarte, projet: Projet | null = null): Promise<void> {
  return ouvrirEcran('Dépôt', 'Chargement de vos dépôts…', 'Vos dépôts n’ont pas pu être chargés.', acces.lire, (lu, fermer) => {
    const surLaCarte = (suivant: Projet) => {
      fermer();
      choisirSurLaCarte(lu.terrains, (rang) => void ouvrirLeDepot(acces, choisirSurLaCarte, { ...suivant, site: rang === null ? suivant.site : lu.terrains[rang].site }));
    };
    const enCours = projet ?? { ...PREMIER_PROJET, enForet: lu.parcelles.length > 0 };
    return onglets('Dépôt', 'depot', [
      { nom: 'Mes dépôts', contenu: () => mesDepots(lu, acces.commander) },
      { nom: 'Construire', contenu: () => [lu.demandeEnAttente ? aide(EN_ATTENTE) : construire(lu, enCours, surLaCarte, acces.commander)] },
      { nom: 'Réserver des camions', contenu: () => reserver(lu, acces.commander) },
      { nom: 'Desserte', contenu: () => desserte(lu, acces.commander) },
    ], { rang: projet !== null || lu.depots.length === 0 ? ONGLET_CONSTRUIRE : 0 });
  });
}

const champ = (intitule: string, ...saisie: (HTMLElement | string)[]) => element('label', { class: 'consigne-champ' }, element('span', {}, intitule), element('span', { class: 'consigne-saisie' }, ...saisie));
const surface = (valeur: string) => element('input', { type: 'text', inputmode: 'numeric', size: '8', value: valeur });

function liste<V extends string>(choix: [V, string][], choisi: V): HTMLSelectElement {
  const select = element('select', {}, ...choix.map(([valeur, nom]) => element('option', { value: valeur }, nom)));
  select.value = choisi;
  return select;
}

// Envoie une demande depuis un formulaire ; reçue, elle prend sa place.
function envoyerDepuis(formulaire: HTMLFormElement, bouton: HTMLButtonElement, message: HTMLElement, preparer: () => CommandeDeDepot | CommandeDeVoyage | string, commander: Commander): void {
  formulaire.addEventListener('submit', (e) => {
    e.preventDefault();
    const commande = preparer();
    if (typeof commande === 'string') {
      message.textContent = commande;
      return;
    }
    bouton.disabled = true;
    void commander(commande).then((refus) => {
      if (refus === null) formulaire.replaceChildren(aide(EN_ATTENTE));
      else message.textContent = refus;
      bouton.disabled = false;
    });
  });
}

function construire(lu: Depot, projet: Projet, surLaCarte: (projet: Projet) => void, commander: Commander): HTMLElement {
  const ou = liste([['foret', 'Dans une de mes parcelles'], ['hors_foret', 'Hors forêt, sur un terrain à acheter']], projet.enForet ? 'foret' : 'hors_foret');
  const parcelle = liste(lu.parcelles.map(({ unite }): [string, string] => [String(unite), nomDeLaParcelle(unite)]), String(lu.parcelles[0]?.unite ?? ''));
  const sorte = liste(SORTES.map((s): [SorteDeDepot, string] => [s, NOM_DE_LA_SORTE[s]]), projet.sorte);
  const aEmpierrer = surface(projet.surface);
  const aAcheter = surface(projet.terrain);
  const pret = champDeMontant('Prêt de la banque', null);
  const [min, max] = lu.dureeDuPretAnnees;
  const duree = choixDeLaDuree(min, max);
  duree.value = String(max);
  const choisi = lu.terrains.find((t) => t.site === projet.site) ?? null;
  const placer = element('button', { class: 'bouton-retour', type: 'button' }, choisi === null ? 'Choisir sur la carte' : 'Changer de place');
  const detail = element('div', {});
  const message = element('p', { class: 'message', role: 'alert' });
  const envoyer = element('button', { class: 'bouton', type: 'submit' }, 'Construire');
  const enForet = () => ou.value === 'foret';
  const lireSurface = (saisie: HTMLInputElement) => lireLaSurface(saisie.value, lu.surfaceMaxM2);
  const chiffre = (): ProjetChiffre => ({ sorte: sorte.value as SorteDeDepot, terrain: enForet() ? 'parcelle_du_joueur' : (choisi?.terrain ?? null), surfaceM2: lireSurface(aEmpierrer), terrainM2: lireSurface(aAcheter) });

  const enForetSeulement = element('div', {}, lu.parcelles.length === 0 ? aide('Aucune de vos parcelles libres ne borde une route empierrée.') : champ('Parcelle', parcelle));
  const horsForetSeulement = element('div', {}, element('div', { class: 'consigne-champ' }, element('span', {}, 'Emplacement'), element('span', { class: 'consigne-saisie' }, choisi === null ? 'À choisir' : NOM_DU_TERRAIN[choisi.terrain], placer)), champ('Terrain à acheter', aAcheter, 'm²'), aide(EN_RESERVE));
  const remplir = () => {
    enForetSeulement.hidden = !enForet();
    horsForetSeulement.hidden = enForet();
    const projetLu = chiffre();
    detail.replaceChildren(
      aide(OU_LE_POSER[ou.value as keyof typeof OU_LE_POSER]), aide(phraseDeLaSorte(projetLu.sorte, lu)),
      lignes([...lignesDuProjet(projetLu, lu), ['En caisse', montantExact(lu.disponibleCentimes)]]),
      aide(phraseDeLAutorisation(lu.autorisation, projetLu.surfaceM2 === null ? null : projetLu.surfaceM2 * lu.prix.m3ParM2)),
    );
  };
  const formulaire = element('form', { class: 'fiche-action depot-projet', novalidate: '' },
    element('p', {}, POURQUOI_UN_DEPOT), champ('Où', ou), enForetSeulement, horsForetSeulement, champ('Type', sorte), champ('Surface à empierrer', aEmpierrer, 'm²'), detail,
    element('div', { class: 'consigne-reglages' }, pret.bloc, champ('Durée du prêt', duree)), aide(phraseDuPretDeDepot(lu)), message, envoyer);
  for (const saisie of [aEmpierrer, aAcheter]) saisie.addEventListener('input', remplir);
  for (const choix of [ou, sorte]) choix.addEventListener('change', remplir);
  placer.addEventListener('click', () => surLaCarte({ enForet: enForet(), sorte: sorte.value as SorteDeDepot, surface: aEmpierrer.value, terrain: aAcheter.value, site: projet.site }));

  envoyerDepuis(formulaire, envoyer, message, () => {
    const { surfaceM2, terrainM2, terrain } = chiffre();
    const illisible = `Écrivez une surface entière, de 1 à ${lu.surfaceMaxM2.toLocaleString('fr-FR')} m².`;
    if (surfaceM2 === null) return illisible;
    const montant = lirePret(pret.saisie.value, Number(duree.value));
    if (montant === undefined) return 'Écrivez le montant du prêt en euros, ou laissez vide.';
    if (enForet()) return lu.parcelles.length === 0 ? MESSAGES_DE_REFUS.emplacement_impossible : { type: 'construire_un_depot', sorte: sorte.value as SorteDeDepot, lieu: { unite: Number(parcelle.value) }, surfaceM2, terrainM2: surfaceM2, pret: montant };
    if (terrain === null) return 'Choisissez d’abord une place sur la carte.';
    if (terrainM2 === null) return illisible;
    if (terrainM2 < surfaceM2) return 'Le terrain doit être au moins aussi grand que la surface à empierrer.';
    return { type: 'construire_un_depot', sorte: sorte.value as SorteDeDepot, lieu: { site: projet.site! }, surfaceM2, terrainM2, pret: montant };
  }, commander);
  remplir();
  return formulaire;
}

// undefined : illisible ; null : pas de prêt.
function lirePret(texte: string, dureeAnnees: number): { montant: number; dureeAnnees: number } | null | undefined {
  if (texte.trim() === '') return null;
  const montant = lireMontant(texte);
  return montant === null ? undefined : { montant, dureeAnnees };
}

function mesDepots(lu: Depot, commander: Commander): HTMLElement[] {
  if (lu.depots.length === 0 && lu.bois.length === 0) return [element('p', {}, AUCUN_DEPOT)];
  return [
    ...lu.depots.map((depot) => unDepot(lu, depot, commander)),
    camions(lu, commander),
    element('section', {}, element('h2', {}, 'Bois en dépôt'), ...(lu.bois.length === 0 ? [element('p', {}, DEPOT_VIDE)] : [aide(COMMENT_SE_VEND_LE_DEPOT), tableDeMonBois(lu.bois, 'depot', commander)])),
  ];
}

function unDepot(lu: Depot, depot: MonDepot, commander: Commander): HTMLElement {
  const actions = lu.demandeEnAttente ? [aide(EN_ATTENTE)] : [...(depot.reserveM2 === 0 ? [] : [agrandir(lu, depot, commander)]), ...(depot.unite !== null ? [] : [revendre(depot, commander)])];
  return element('section', { class: 'depot-fiche' }, element('h2', {}, nomDuDepot(depot)), lignes(lignesDeMonDepot(depot)), ...actions);
}

function agrandir(lu: Depot, { id, sorte, reserveM2 }: MonDepot, commander: Commander): HTMLElement {
  const saisie = surface('');
  const cout = element('span', { class: 'aide' });
  const message = element('p', { class: 'message', role: 'alert' });
  const envoyer = element('button', { class: 'bouton-retour', type: 'submit' }, 'Agrandir');
  const formulaire = element('form', { class: 'fiche-action', novalidate: '' }, champ('Surface à empierrer en plus', saisie, 'm²', cout), message, envoyer);
  saisie.addEventListener('input', () => {
    const surfaceM2 = lireLaSurface(saisie.value, reserveM2);
    const c = coutDuProjet({ sorte, terrain: 'parcelle_du_joueur', surfaceM2, terrainM2: null }, lu);
    cout.textContent = c === null ? '' : montantExact(c.empierrement + c.arrosage);
  });
  envoyerDepuis(formulaire, envoyer, message, () => {
    const surfaceM2 = lireLaSurface(saisie.value, reserveM2);
    return surfaceM2 === null ? `Écrivez une surface entière, de 1 à ${reserveM2.toLocaleString('fr-FR')} m².` : { type: 'agrandir_un_depot', depot: id, surfaceM2, pret: null };
  }, commander);
  return formulaire;
}

function revendre({ id, refusDeRevente }: MonDepot, commander: Commander): HTMLElement {
  if (refusDeRevente !== null) return aide(MESSAGES_DE_REFUS[refusDeRevente]);
  const message = element('p', { class: 'message', role: 'alert' });
  const envoyer = element('button', { class: 'bouton-retour', type: 'submit' }, 'Revendre ce dépôt');
  const formulaire = element('form', { class: 'fiche-action', novalidate: '' }, message, envoyer);
  envoyerDepuis(formulaire, envoyer, message, () => ({ type: 'revendre_un_depot', depot: id }), commander);
  return formulaire;
}

// D-0332 point 2 : le bois bloqué, et la piste qu'on peut changer en route.
function desserte(lu: Depot, commander: Commander): HTMLElement[] {
  const surPiste = phraseDuBoisSurPiste(lu);
  const reponse = element('p', { class: 'message', role: 'status' });
  const renforcer = (unite: number) => {
    if (lu.demandeEnAttente) return '';
    const b = element('button', { class: 'bouton-retour', type: 'button' }, 'Renforcer');
    b.addEventListener('click', () => {
      b.disabled = true;
      void commander({ type: 'renforcer_la_desserte', unite }).then((refus) => {
        reponse.textContent = refus ?? EN_ATTENTE;
        b.disabled = refus === null;
      });
    });
    return b;
  };
  return [
    ...(surPiste === null ? [] : [element('p', { class: 'message' }, surPiste)]),
    aide(POURQUOI_RENFORCER),
    ...(lu.dessertes.length === 0 ? [element('p', {}, DESSERTE_BONNE)] : [table(['Parcelle', 'Piste à changer en route', 'Prix', 'Entretien par an', ''], lu.dessertes.map((d) => [...ligneDeLaDesserte(d), renforcer(d.unite)]), 1)]),
    reponse,
  ];
}

// D-0326 point 6 : des camions du transporteur, pour un jour et une parcelle.
function reserver({ voyages, voyageEnAttente }: Depot, commander: Commander): HTMLElement[] {
  const annulations = phraseDesAnnulations(voyages);
  return [
    element('p', {}, POURQUOI_RESERVER), aide(ANNULER_A_TEMPS), ...(annulations === null ? [] : [element('p', { class: 'message' }, annulations)]),
    voyageEnAttente ? aide(EN_ATTENTE) : voyages.parcelles.length === 0 ? element('p', {}, AUCUN_BOIS_A_TRANSPORTER) : nouvelleReservation(voyages, commander),
    ...(voyages.reservations.length === 0 ? [] : [mesReservations(voyages, voyageEnAttente, commander)]),
    ...(voyageEnAttente ? [] : planDesCamions(voyages, commander)),
  ];
}

function nouvelleReservation({ parcelles, jours }: Depot['voyages'], commander: Commander): HTMLElement {
  const parcelle = liste(parcelles.map((x): [string, string] => [String(x.unite), nomDuTransport(x)]), String(parcelles[0].unite));
  const jour = liste(jours.map((x): [string, string] => [String(x.numero), nomDuJour(x)]), String(jours[0]?.numero ?? ''));
  const nombre = surface('');
  const prix = aide('');
  const message = element('p', { class: 'message', role: 'alert' });
  const envoyer = element('button', { class: 'bouton', type: 'submit' }, 'Réserver');
  const choisie = () => parcelles.find((x) => String(x.unite) === parcelle.value)!;
  const placesDuJour = () => jours.find((x) => String(x.numero) === jour.value)?.places ?? 0;
  const lireLeNombre = () => lireLaSurface(nombre.value, placesDuJour());
  const chiffrer = () => {
    prix.textContent = prixDeLaReservation(choisie().tarifCentimes, lireLeNombre());
  };
  const proposer = () => {
    nombre.value = String(Math.min(choisie().voyages, placesDuJour()));
    chiffrer();
  };
  for (const choix of [parcelle, jour]) choix.addEventListener('change', proposer);
  nombre.addEventListener('input', chiffrer);
  proposer();
  const formulaire = element('form', { class: 'fiche-action', novalidate: '' }, champ('Bois à prendre', parcelle), champ('Jour', jour), champ('Camions', nombre), prix, message, envoyer);
  envoyerDepuis(formulaire, envoyer, message, () => {
    const demandes = lireLeNombre();
    return demandes === null ? MESSAGES_DE_REFUS.camions_pas_assez : { type: 'reserver_des_voyages', unite: choisie().unite, jour: Number(jour.value), voyages: demandes };
  }, commander);
  return formulaire;
}

function mesReservations({ reservations }: Depot['voyages'], enAttente: boolean, commander: Commander): HTMLElement {
  const reponse = element('p', { class: 'message', role: 'status' });
  const annuler = ({ id, annulable }: Depot['voyages']['reservations'][number]) => {
    if (!annulable || enAttente) return '';
    const b = element('button', { class: 'bouton-retour', type: 'button' }, 'Annuler');
    b.addEventListener('click', () => {
      b.disabled = true;
      void commander({ type: 'annuler_une_reservation', reservation: id }).then((refus) => {
        reponse.textContent = refus ?? EN_ATTENTE;
        b.disabled = refus === null;
      });
    });
    return b;
  };
  return element('section', {}, element('h2', {}, 'Mes réservations'), table(['Jour', 'Parcelle', 'Camions', 'Prix', ''], reservations.map((r) => [...ligneDeLaReservation(r), annuler(r)]), 1), reponse);
}

// La même consigne C4 que sur l'écran « Mes consignes ».
function camions(lu: Depot, commander: Commander): HTMLElement {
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
