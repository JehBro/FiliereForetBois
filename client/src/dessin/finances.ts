// Dessin de V8 : trésorerie, patrimoine, emprunts et scores (D-0270).

import type { SimulationDePret } from '../../../noyau/src/partie-assemblee/vue-des-finances';
import { dateEnClair, nombreHa } from '../vues/bassin';
import { nomDeLaParcelle } from '../vues/evenements';
import { lireMontant } from '../vues/fiche-de-parcelle';
import { moisEnClair, nomDuPoste, phraseDesCreances, phraseDesReserves, phraseDuPlafond, phraseDuPret, repereDeLaCourbe, type Finances } from '../vues/finances';
import { ecart, montantExact } from '../vues/montants';
import { ouvrirEcran } from './ecran';
import { element } from './elements';
import { courbeDansLeTemps } from './graphiques';
import { onglets } from './onglets';

export interface AccesAuxFinances {
  lire(): Promise<Finances>;
  // Rend une phrase si la demande est impossible.
  simuler(montantCentimes: number, annees: number): Promise<SimulationDePret | string>;
}

export interface LiensDesFinances {
  voirLaParcelle(unite: number): void;
  voirLesForetsAVendre(): void;
}

export function ouvrirLesFinances(acces: AccesAuxFinances, liens: LiensDesFinances): Promise<void> {
  return ouvrirEcran('Finances et scores', 'Chargement de vos finances…', 'Vos finances n’ont pas pu être chargées.', acces.lire, (finances, fermer) => {
    const puis = <A extends unknown[]>(action: (...a: A) => void) => (...a: A) => {
      fermer();
      action(...a);
    };
    return onglets('Finances et scores', 'finances', [
      { nom: 'Trésorerie', contenu: () => tresorerie(finances, puis(liens.voirLaParcelle)) },
      { nom: 'Patrimoine', contenu: () => patrimoine(finances, puis(liens.voirLaParcelle), puis(liens.voirLesForetsAVendre)) },
      { nom: 'Emprunts', contenu: () => emprunts(finances, acces) },
      { nom: 'Scores', contenu: () => scores(finances) },
    ]);
  });
}

const grandNombre = (intitule: string, valeur: string, precision: string | null) =>
  element('p', { class: 'finances-grand' }, element('span', {}, intitule), element('strong', {}, valeur), ...(precision === null ? [] : [element('span', {}, precision)]));

function courbe(titre: string, finances: Finances, valeur: (point: Finances['courbe'][number]) => number): HTMLElement {
  return courbeDansLeTemps(titre, 'premier jour de chaque mois', finances.courbe.map((point, rang) => ({
    repere: repereDeLaCourbe(point.jour, rang === finances.courbe.length - 1),
    valeur: valeur(point),
    texte: montantExact(valeur(point)),
  })));
}

function table(entetes: string[], lignes: (string | HTMLElement)[][], chiffresDes: number): HTMLElement {
  const classe = (rang: number): Record<string, string> => (rang >= chiffresDes ? { class: 'chiffre' } : {});
  return element('table', { class: 'ventes' },
    element('thead', {}, element('tr', {}, ...entetes.map((t, rang) => element('th', { scope: 'col', ...classe(rang) }, t)))),
    element('tbody', {}, ...lignes.map((l) => element('tr', {}, ...l.map((c, rang) => element('td', classe(rang), c))))));
}

function lienVersLaParcelle(unite: number, voir: (unite: number) => void): HTMLElement {
  const bouton = element('button', { class: 'ventes-voir', type: 'button' }, nomDeLaParcelle(unite));
  bouton.addEventListener('click', () => voir(unite));
  return bouton;
}

function tresorerie(finances: Finances, voir: (unite: number) => void): HTMLElement[] {
  const mois = finances.mois.map(moisEnClair).map(({ titre, lignes, solde }) =>
    element('section', {}, element('h2', {}, titre), table(['Poste', 'Entrées', 'Sorties'], [...lignes.map((l) => [l.nom, l.entree, l.sortie]), [element('strong', {}, 'Solde du mois'), '', element('strong', {}, solde)]], 1)));
  const { aVenir } = finances;
  const lignesAVenir = aVenir.map((a) => [dateEnClair(a.jour), nomDuPoste(a.poste), a.unite === null ? '' : lienVersLaParcelle(a.unite, voir), ecart(a.montantCentimes)]);
  return [
    grandNombre('En caisse', montantExact(finances.tresorerieCentimes), phraseDesReserves(finances)),
    courbe('Trésorerie sur douze mois', finances, (point) => point.tresorerieCentimes),
    ...(mois.length === 0 ? [element('p', {}, 'Aucune entrée ni sortie d’argent ces deux derniers mois.')] : [element('div', { class: 'finances-mois' }, ...mois)]),
    element('section', {},
      element('h2', {}, 'À venir sur 60 jours'),
      ...(aVenir.length === 0 ? [element('p', {}, 'Aucun paiement prévu.')] : [table(['Date', 'Poste', 'Parcelle', 'Montant'], lignesAVenir, 3)]),
      element('p', { class: 'aide' }, phraseDesCreances(finances))),
  ];
}

function patrimoine({ patrimoine: biens }: Finances, voir: (unite: number) => void, acheter: () => void): HTMLElement[] {
  const versLesForets = element('button', { class: 'bouton', type: 'button' }, 'Acheter une forêt');
  versLesForets.addEventListener('click', acheter);
  if (biens.length === 0) return [element('p', {}, 'Vous ne possédez encore ni forêt ni usine.'), versLesForets];
  const lignes = biens.map((f) => [
    lienVersLaParcelle(f.unite, voir), nombreHa(f.surfaceHa), dateEnClair(f.acheteeLe), montantExact(f.prixDAchatCentimes), montantExact(f.valeurComptableCentimes), montantExact(f.valeurDeMarcheCentimes),
  ]);
  return [
    table(['Forêt', 'Surface', 'Achetée le', 'Prix d’achat', 'Valeur comptable', 'Valeur de marché'], lignes, 3),
    element('p', { class: 'aide' }, 'La valeur de marché suit le prix moyen à l’hectare des forêts comparables vendues ces dernières années : même type, même classe d’âge, même difficulté d’exploitation. Seule une expertise mesure le bois de votre parcelle.'),
    versLesForets,
  ];
}

function emprunts(finances: Finances, { simuler }: AccesAuxFinances): HTMLElement[] {
  const { dureeAnnees: [min, max] } = finances.emprunts;
  const montant = element('input', { type: 'text', inputmode: 'decimal', size: '9', required: '' });
  const duree = element('select', {}, ...Array.from({ length: max - min + 1 }, (_, i) => element('option', { value: String(min + i) }, `${min + i} ans`)));
  const reponse = element('p', { class: 'finances-pret', role: 'status' });
  const champ = (intitule: string, ...saisie: (Node | string)[]) => element('label', { class: 'consigne-champ' }, element('span', {}, intitule), element('span', { class: 'consigne-saisie' }, ...saisie));
  const formulaire = element('form', { class: 'consigne-reglages' }, champ('Montant du prêt', montant, '€'), champ('Durée', duree), element('button', { class: 'bouton', type: 'submit' }, 'Calculer la mensualité'));
  formulaire.addEventListener('submit', (e) => {
    e.preventDefault();
    const centimes = lireMontant(montant.value);
    if (centimes === null) {
      reponse.textContent = 'Écrivez un montant en euros, par exemple 50 000.';
      return;
    }
    void simuler(centimes, Number(duree.value)).then((pret) => (reponse.textContent = typeof pret === 'string' ? pret : phraseDuPret(pret)));
  });
  return [
    element('p', {}, 'Vous n’avez aucun emprunt en cours.'),
    element('p', {}, phraseDuPlafond(finances)),
    element('h2', {}, 'Simuler un prêt'),
    formulaire,
    reponse,
    element('p', { class: 'aide' }, 'Vous pouvez comparer des prêts, pas encore en signer un.'),
  ];
}

function scores(finances: Finances): HTMLElement[] {
  const forets = finances.patrimoine.reduce((s, f) => s + f.valeurDeMarcheCentimes, 0);
  return [
    grandNombre('Valeur nette', montantExact(finances.valeurNetteCentimes), `${montantExact(finances.tresorerieCentimes)} en caisse et ${montantExact(forets)} de forêts`),
    courbe('Valeur nette sur douze mois', finances, (point) => point.valeurNetteCentimes),
    element('p', { class: 'aide' }, 'Vos forêts comptent au prix moyen des forêts comparables vendues ces dernières années. Une vente de bois compte quand elle est payée.'),
  ];
}
