// Dessin de V9 : le journal du joueur (D-0268 points 3 à 5).

import argent from 'lucide-static/icons/euro.svg';
import foret from 'lucide-static/icons/trees.svg';
import supply from 'lucide-static/icons/truck.svg';
import marche from 'lucide-static/icons/gavel.svg';
import etat from 'lucide-static/icons/landmark.svg';
import compte from 'lucide-static/icons/user.svg';
import urgent from 'lucide-static/icons/triangle-alert.svg';
import aSurveiller from 'lucide-static/icons/eye.svg';
import information from 'lucide-static/icons/info.svg';
import { dateEnClair } from '../vues/bassin';
import { indicationDAlerte, type NiveauDAlerte } from '../vues/charte';
import { bienConcerne, categorieDe, niveauDe, nomDeLaParcelle, NOMS_DES_CATEGORIES, phraseDeLEvenement, type Categorie, type Evenement } from '../vues/evenements';
import { choixPossibles, filtrer, phraseDuBilan, SANS_FILTRE, type FiltreDuJournal, type Journal } from '../vues/journal';
import { ouvrirEcran } from './ecran';
import { dessin, element } from './elements';

const ICONES: Record<Categorie, string> = { argent, foret, supply, marche, etat_et_aleas: etat, compte };
const ICONES_DES_NIVEAUX: Record<NiveauDAlerte, string> = { urgent, a_surveiller: aSurveiller, information };
const LIGNES_PAR_PAGE = 50;

export function niveauDAlerte(niveau: NiveauDAlerte): HTMLElement {
  const { couleur, libelle } = indicationDAlerte(niveau);
  const icone = dessin(ICONES_DES_NIVEAUX[niveau], 'icone');
  icone.style.color = couleur;
  return element('span', { class: 'journal-niveau' }, icone, libelle);
}

export function ouvrirLeJournal(lire: () => Promise<Journal>, choisir: (unite: number) => void, depuisLAbsence = false): Promise<void> {
  return ouvrirEcran('Journal', 'Chargement de votre journal…', 'Votre journal n’a pas pu être chargé.', lire, (journal, fermer) =>
    contenuDuJournal(journal, depuisLAbsence, (unite) => {
      fermer();
      choisir(unite);
    }));
}

function contenuDuJournal(journal: Journal, depuisLAbsence: boolean, choisir: (unite: number) => void): HTMLElement[] {
  const bilans = journal.bilans.length === 0 ? [] : [element('h2', { class: 'journal-bilans' }, 'Années plus anciennes'), element('ul', {}, ...journal.bilans.map((b) => element('li', {}, phraseDuBilan(b))))];
  if (journal.evenements.length === 0 && bilans.length === 0) return [element('p', {}, 'Rien encore. Vos achats, vos ventes et vos expertises s’inscriront ici.')];

  const { categories, unites, annees } = choixPossibles(journal);
  const filtre: FiltreDuJournal = { ...SANS_FILTRE, periode: depuisLAbsence && journal.absence !== null ? 'absence' : null };
  let visibles = LIGNES_PAR_PAGE;
  const nombre = element('p', { class: 'aide', role: 'status' });
  const corps = element('tbody', {});
  const suite = element('button', { class: 'bouton-retour', type: 'button' }, 'Voir la suite');
  suite.addEventListener('click', () => {
    visibles += LIGNES_PAR_PAGE;
    remplir();
  });
  const table = element('table', { class: 'ventes' }, element('thead', {}, element('tr', {}, ...['Date', 'Catégorie', 'Bien', 'Événement', 'Niveau'].map((t) => element('th', { scope: 'col' }, t)))), corps);

  const periodes: [string, string][] = [['', 'Toutes'], ...(journal.absence === null ? [] : [['absence', 'Depuis ma dernière visite'] as [string, string]]), ...annees.map((a): [string, string] => [String(a), `Année ${a}`])];
  const filtres = element('div', { class: 'consigne-reglages ventes-filtres' },
    champ('Période', periodes, filtre.periode === 'absence' ? 'absence' : '', (v) => (filtre.periode = v === '' ? null : v === 'absence' ? v : Number(v))),
    champ('Catégorie', [['', 'Toutes'], ...categories.map((c): [string, string] => [c, NOMS_DES_CATEGORIES[c]])], '', (v) => (filtre.categorie = v === '' ? null : (v as Categorie))),
    champ('Parcelle', [['', 'Toutes'], ...unites.map((u): [string, string] => [String(u), nomDeLaParcelle(u)])], '', (v) => (filtre.unite = v === '' ? null : Number(v))),
  );
  remplir();
  return [filtres, nombre, table, suite, ...bilans];

  function remplir(): void {
    const gardes = filtrer(journal, filtre);
    const depuis = filtre.periode === 'absence' ? ` depuis le ${dateEnClair(journal.absence!.depuis)}` : '';
    nombre.textContent = gardes.length === 0 ? `Aucun événement${depuis}.` : `${gardes.length} événement${gardes.length > 1 ? 's' : ''}${depuis}.`;
    corps.replaceChildren(...gardes.slice(0, visibles).map(ligne));
    table.hidden = gardes.length === 0;
    suite.hidden = gardes.length <= visibles;
  }

  function lienVersLaParcelle(unite: number): HTMLElement {
    const voir = element('button', { class: 'ventes-voir', type: 'button' }, nomDeLaParcelle(unite));
    voir.addEventListener('click', () => choisir(unite));
    return voir;
  }

  function ligne({ jour, unite, scierie, equipe, nom, montant }: Evenement): HTMLElement {
    const categorie = categorieDe(nom);
    const phrase = phraseDeLEvenement(nom, montant);
    return element('tr', {},
      element('td', { class: 'journal-date' }, dateEnClair(jour)),
      element('td', {}, element('span', { class: 'journal-niveau' }, dessin(ICONES[categorie], 'icone'), NOMS_DES_CATEGORIES[categorie])),
      element('td', { class: 'journal-date' }, unite === null ? (bienConcerne({ unite, scierie, equipe }) ?? '') : lienVersLaParcelle(unite)),
      element('td', {}, phrase.charAt(0).toUpperCase() + phrase.slice(1)),
      element('td', {}, niveauDAlerte(niveauDe(nom))));
  }

  function champ(intitule: string, choix: [string, string][], choisi: string, retenir: (valeur: string) => void): HTMLElement {
    const select = element('select', {}, ...choix.map(([valeur, nom]) => element('option', { value: valeur, ...(valeur === choisi ? { selected: '' } : {}) }, nom)));
    select.addEventListener('change', () => {
      retenir(select.value);
      visibles = LIGNES_PAR_PAGE;
      remplir();
    });
    return element('label', { class: 'consigne-champ' }, element('span', {}, intitule), element('span', { class: 'consigne-saisie' }, select));
  }
}
