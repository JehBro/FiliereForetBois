// Dessin de V3 : la liste des forêts à vendre (D-0273 point 1). Un clic mène à la carte et à
// la fiche, où se fait l'offre.

import { nombreHa, type Bassin } from '../vues/bassin';
import { classeEnClair, lireMontant, montantEstime, nomDeLEssence } from '../vues/fiche-de-parcelle';
import { montantExact } from '../vues/montants';
import { filtrerEtTrier, lignesDesForets, SANS_FILTRE, type Filtre, type ForetAVendre, type LigneDeForet, type Tri } from '../vues/forets-a-vendre';
import { ouvrirEcran } from './ecran';
import { element } from './elements';

const TRIS: [Tri, string][] = [['prix', 'Prix'], ['prixHa', 'Prix à l’hectare'], ['surface', 'Surface, les grandes d’abord'], ['distance', 'Distance de mes forêts']];
const LIGNES_AFFICHEES_MAX = 100;

export function ouvrirLesForetsAVendre(lire: () => Promise<ForetAVendre[]>, bassin: Bassin, choisir: (unite: number) => void): Promise<void> {
  return ouvrirEcran('Forêts à vendre', 'Chargement des forêts à vendre…', 'La liste n’a pas pu être chargée.', lire, (lues, fermer) =>
    listeDesForetsAVendre(lues, bassin, (unite) => {
      fermer();
      choisir(unite);
    }));
}

export const listeDesForetsAVendre = (lues: ForetAVendre[], bassin: Bassin, choisir: (unite: number) => void) =>
  liste(lignesDesForets(lues, (unite) => bassin.distanceDeMesParcellesKm(unite)), bassin, choisir);

function liste(forets: LigneDeForet[], bassin: Bassin, choisir: (unite: number) => void): HTMLElement[] {
  if (forets.length === 0) return [element('p', {}, 'Aucune forêt n’est à vendre en ce moment. De nouvelles arrivent chaque mois.')];
  const filtre: Filtre = { ...SANS_FILTRE };
  let tri: Tri = 'prix';
  const possede = bassin.miennes.size > 0;

  const nombre = element('p', { class: 'aide', role: 'status' });
  const corps = element('tbody', {});
  const table = element('table', { class: 'ventes' },
    element('thead', {}, element('tr', {}, ...['Forêt', 'Surface', 'Essence principale', 'Âge ou bois sur pied', 'Prix demandé', 'Par hectare', ...(possede ? ['Distance'] : [])].map((t) => element('th', { scope: 'col' }, t)))),
    corps);

  const types = [...new Set(forets.map((f) => f.type))].sort();
  const choixDuType = champListe('Type de forêt', [['', 'Tous'], ...types.map((t): [string, string] => [t, bassin.nomDuType(t)])], (v) => (filtre.type = v === '' ? null : v));
  const choixDuTri = champListe('Trier par', TRIS.filter(([t]) => possede || t !== 'distance'), (v) => (tri = v as Tri));
  const enNombre = (texte: string) => (lireMontant(texte) ?? 0) / 100 || null;
  const filtres = element('div', { class: 'consigne-reglages ventes-filtres' },
    choixDuType,
    champTexte('Surface minimum', 'ha', (v) => (filtre.surfaceMinHa = enNombre(v))),
    champTexte('Prix maximum', '€', (v) => (filtre.prixMaxCentimes = lireMontant(v))),
    champTexte('Prix maximum par hectare', '€', (v) => (filtre.prixHaMaxCentimes = lireMontant(v))),
    ...(possede ? [champTexte('Distance maximum', 'km', (v) => (filtre.distanceMaxKm = enNombre(v)))] : []),
    choixDuTri,
  );
  remplir();
  return [filtres, nombre, table];

  function remplir(): void {
    const gardees = filtrerEtTrier(forets, filtre, tri);
    const visibles = gardees.slice(0, LIGNES_AFFICHEES_MAX);
    nombre.textContent = `${gardees.length} forêt${gardees.length > 1 ? 's' : ''}${visibles.length < gardees.length ? `, les ${visibles.length} premières affichées` : ''}.`;
    corps.replaceChildren(...visibles.map(ligne));
  }

  function ligne(f: LigneDeForet): HTMLElement {
    const voir = element('button', { class: 'ventes-voir', type: 'button' }, `Parcelle ${f.unite + 1}`);
    voir.addEventListener('click', () => choisir(f.unite));
    const cellules = [nombreHa(f.surfaceHa), nomDeLEssence(f.essencePrincipale), classeEnClair(f.classe)[1], montantExact(f.prixDemandeCentimes), montantEstime(f.prixHaCentimes)];
    if (f.distanceKm !== null) cellules.push(`${Math.round(f.distanceKm)} km`);
    return element('tr', {}, element('td', {}, voir), ...cellules.map((texte) => element('td', {}, texte)));
  }

  function champListe(intitule: string, choix: [string, string][], retenir: (valeur: string) => void): HTMLElement {
    const select = element('select', {}, ...choix.map(([valeur, nom]) => element('option', { value: valeur }, nom)));
    select.addEventListener('change', () => {
      retenir(select.value);
      remplir();
    });
    return element('label', { class: 'consigne-champ' }, element('span', {}, intitule), element('span', { class: 'consigne-saisie' }, select));
  }

  function champTexte(intitule: string, unite: string, retenir: (valeur: string) => void): HTMLElement {
    const saisie = element('input', { type: 'text', inputmode: 'decimal', size: '7' });
    saisie.addEventListener('input', () => {
      retenir(saisie.value);
      remplir();
    });
    return element('label', { class: 'consigne-champ' }, element('span', {}, intitule), element('span', { class: 'consigne-saisie' }, saisie, unite));
  }
}
