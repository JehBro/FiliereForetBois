// Dessin du calendrier de coupes (U-0150), dans l'écran Marché.

import type { CommandeDeForet } from '../../../noyau/src/partie-assemblee/commandes-de-foret';
import {
  aUnPrixMinimum, AUCUNE_FORET_A_COUPER, AUTOMATIQUE, AUTOMATIQUE_SANS_PLAN, CALENDRIER_VIDE, choixDeVente, COMMENT_LIRE_LES_MOIS, COMMENT_MARCHE_L_AUTOMATIQUE, COMMENT_MARCHE_LE_CALENDRIER, COMMENT_SONT_CHOISIES, demandeDeCoupe, ligneDuCalendrier, lignesDesMois, nomDeLaDemarche, phraseDeLaFile, PRIX_MINIMUM_ILLISIBLE, RIEN_A_PROPOSER, SANS_EXPERTISE, venteChoisie, volumeDeLaCoupe,
  type Calendrier, type CoupeAuCalendrier, type ForetDuCalendrier, type SorteDuCalendrier,
} from '../vues/calendrier-de-coupes';
import { nomDeLaParcelle } from '../vues/evenements';
import { nomDeLaCoupe } from '../vues/fiche-de-parcelle';
import { nomCourtDuMois, type Previsions } from '../vues/previsions';
import { aide, champDeMontant, EN_ATTENTE } from './champs';
import { choisirUneEclaircie, eclaircieDemandee, prixAuChamp } from './choix-d-eclaircie';
import { element } from './elements';
import { table } from './finances';

// Rend null si la demande est reçue, sinon la phrase à montrer.
export type CommanderUneCoupe = (commande: CommandeDeForet) => Promise<string | null>;

const SORTES: SorteDuCalendrier[] = ['entretien', 'finale'];

export function calendrierDeCoupes(previsions: Previsions, commander: CommanderUneCoupe, voir: (unite: number) => void): HTMLElement[] {
  const { calendrier } = previsions;
  return [
    element('section', {}, element('h2', {}, 'Les douze prochains mois'),
      element('p', {}, phraseDeLaFile(calendrier)),
      table(['Mois', 'Vos coupes', 'Chantiers en file', 'À livrer par contrat', 'À recevoir par contrat', 'Ventes du bassin'], lignesDesMois(previsions), 2),
      aide(COMMENT_LIRE_LES_MOIS)),
    element('section', {}, element('h2', {}, 'Vos coupes au calendrier'),
      ...(calendrier.coupes.length === 0 ? [element('p', {}, CALENDRIER_VIDE)] : [mesCoupes(calendrier.coupes, commander, voir)]),
      aide(COMMENT_MARCHE_LE_CALENDRIER), ...automatique(calendrier.automatique, commander)),
    element('section', {}, element('h2', {}, 'Ce que le jeu vous propose'),
      ...(calendrier.proposees.length === 0 ? [element('p', {}, RIEN_A_PROPOSER)] : [aide(COMMENT_SONT_CHOISIES), ...calendrier.proposees.map((c) => proposition(c, calendrier, commander, voir))])),
    element('section', {}, element('h2', {}, 'Ajouter une coupe'),
      ...(calendrier.forets.length === 0 ? [element('p', {}, AUCUNE_FORET_A_COUPER)] : ajouter(calendrier, commander))),
  ];
}

function lien(texte: string, action: () => void): HTMLElement {
  const bouton = element('button', { class: 'ventes-voir', type: 'button' }, texte);
  bouton.addEventListener('click', action);
  return bouton;
}

// D-0397 : désactivé au départ, le joueur l'active lui-même.
function automatique({ actif, unite }: Calendrier['automatique'], commander: CommanderUneCoupe): HTMLElement[] {
  if (unite === null) return [aide(AUTOMATIQUE_SANS_PLAN)];
  const coche = element('input', { type: 'checkbox' });
  coche.checked = actif;
  const reponse = element('p', { role: 'status' });
  coche.addEventListener('change', () => void commander({ type: 'automatiser_les_coupes', unite, active: coche.checked }).then((refus) => {
    reponse.textContent = refus ?? EN_ATTENTE;
    if (refus !== null) coche.checked = actif;
  }));
  return [element('label', { class: 'case-a-cocher' }, coche, element('strong', {}, AUTOMATIQUE)), aide(COMMENT_MARCHE_L_AUTOMATIQUE), reponse];
}

function mesCoupes(coupes: CoupeAuCalendrier[], commander: CommanderUneCoupe, voir: (unite: number) => void): HTMLElement {
  return table(['Parcelle', 'Coupe', 'Mois', 'Vente', 'Démarche', 'Volume', ''], coupes.map((c) => {
    const [parcelle, ...reste] = ligneDuCalendrier(c);
    const retirer = element('span', { role: 'status' });
    retirer.append(lien('Retirer', () => void commander({ type: 'deprogrammer_la_coupe', unite: c.unite }).then((refus) => { retirer.textContent = refus ?? EN_ATTENTE; })));
    return [lien(parcelle, () => voir(c.unite)), ...reste, retirer];
  }), 5);
}

const liste = (choix: [valeur: string, nom: string][], valeur?: string): HTMLSelectElement => {
  const select = element('select', {}, ...choix.map(([v, nom]) => element('option', { value: v }, nom)));
  if (valeur !== undefined) select.value = valeur;
  return select;
};
const champ = (intitule: string, controle: HTMLElement) => element('label', { class: 'consigne-champ' }, element('span', {}, intitule), element('span', { class: 'consigne-saisie' }, controle));

// Le mois, la vente et le prix d'une coupe, avec son bouton.
function reglages(calendrier: Calendrier, bouton: string, depart: { mois?: number; vente?: string; prix: number | null }, { foret: { unite, aMoi, eclaircies, seanceOuverte }, sorte }: { foret: ForetDuCalendrier; sorte: SorteDuCalendrier }, commander: CommanderUneCoupe) {
  const mois = liste(calendrier.moisPossibles.map(({ numero, le }) => [String(numero), nomCourtDuMois(le)]), depart.mois === undefined ? undefined : String(depart.mois));
  const vente = liste(choixDeVente(calendrier.scieries, aMoi, seanceOuverte[sorte]), depart.vente);
  const prix = champDeMontant('Prix minimum', depart.prix);
  const choix = sorte === 'entretien' && eclaircies.length > 0 ? choisirUneEclaircie(eclaircies) : null;
  choix?.suivre(({ estimation }) => { prix.saisie.value = prixAuChamp(estimation); });
  const montrerLePrix = () => { prix.bloc.hidden = !aUnPrixMinimum(vente.value); };
  vente.addEventListener('change', montrerLePrix);
  montrerLePrix();
  const reponse = element('p', { role: 'status' });
  const envoyer = element('button', { type: 'button', class: 'bouton' }, bouton);
  envoyer.addEventListener('click', () => {
    const demande = demandeDeCoupe(unite, sorte, Number(mois.value), vente.value, prix.saisie.value, eclaircieDemandee(choix));
    if (demande === null) reponse.textContent = PRIX_MINIMUM_ILLISIBLE;
    else void commander(demande).then((refus) => { reponse.textContent = refus ?? EN_ATTENTE; });
  });
  // Le bouton vient après tout ce qui se règle.
  const champs = [champ('Mois', mois), champ('Vente', vente), prix.bloc];
  return choix === null ? { champs: [...champs, envoyer], suite: [reponse] } : { champs, suite: [choix.bloc, envoyer, reponse] };
}

function proposition(c: CoupeAuCalendrier, calendrier: Calendrier, commander: CommanderUneCoupe, voir: (unite: number) => void): HTMLElement {
  const prix = 'scierie' in c.vente ? null : c.vente.prixMinimumCentimes;
  const foret = calendrier.forets.find((f) => f.unite === c.unite)!;
  const r = reglages(calendrier, 'Valider', { mois: c.mois.numero, vente: venteChoisie(c.vente), prix }, { foret, sorte: c.sorte as SorteDuCalendrier }, commander);
  return element('div', { class: 'coupe-proposee', role: 'group', 'aria-label': `${nomDeLaCoupe(c.sorte)}, ${nomDeLaParcelle(c.unite)}` },
    element('p', {}, lien(nomDeLaParcelle(c.unite), () => voir(c.unite)), ` : ${nomDeLaCoupe(c.sorte)}. Volume : ${volumeDeLaCoupe(c).toLowerCase()}. ${nomDeLaDemarche(c)}.`),
    ...(c.volumeM3 === null ? [aide(SANS_EXPERTISE)] : []),
    element('div', { class: 'consigne-reglages' }, ...r.champs), ...r.suite);
}

function ajouter(calendrier: Calendrier, commander: CommanderUneCoupe): HTMLElement[] {
  const foret = liste(calendrier.forets.map(({ unite }) => [String(unite), nomDeLaParcelle(unite)]));
  const sorte = liste(SORTES.map((s) => [s, nomDeLaCoupe(s)]));
  const reglage = element('div', { class: 'consigne-reglages' });
  const suite = element('div', {});
  const choisie = () => calendrier.forets.find((f) => f.unite === Number(foret.value))!;
  const montrer = () => {
    const laForet = choisie();
    const coupe = sorte.value as SorteDuCalendrier;
    const r = reglages(calendrier, 'Inscrire au calendrier', { prix: laForet.prixMinimumCentimes[coupe] }, { foret: laForet, sorte: coupe }, commander);
    reglage.replaceChildren(champ('Parcelle', foret), champ('Coupe', sorte), ...r.champs);
    suite.replaceChildren(...r.suite);
  };
  foret.addEventListener('change', montrer);
  sorte.addEventListener('change', montrer);
  montrer();
  return [reglage, suite];
}
