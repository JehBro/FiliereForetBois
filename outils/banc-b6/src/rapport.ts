// Un rapport par lancement (D-0294 P4) : paramètres classés, alertes, médianes et
// dispersions par profil.

import { classerParEffet, resumeDUnProfil } from '../../../noyau/src/bancs/banc-b6';
import type { PartieJouee } from './serie';

export interface Effet {
  nom: string;
  effet: number;
  repere: string;
  valeur: number;
  // Plus grand que l'écart entre deux parties qui ne diffèrent que par la graine.
  auDessusDuHasard: boolean;
}

// Un repère nul n'a pas d'écart relatif : il ne compte pas.
const ecartsRelatifs = (valeur: number, reference: number) => (reference === 0 ? [] : [(valeur - reference) / Math.abs(reference)]);
const moyenne = (valeurs: number[]) => valeurs.reduce((s, v) => s + v, 0) / valeurs.length;

const reussies = (parties: PartieJouee[]) => parties.filter((p) => p.echec === null);
const temoinsDe = (parties: PartieJouee[]) => reussies(parties).filter((p) => p.variante === null && p.profil === null);

// Ce que la graine seule fait bouger, repère par repère.
function bruit(temoins: PartieJouee[], repere: string): number {
  const ecarts = temoins.flatMap((a, i) => temoins.slice(i + 1).flatMap((b) => ecartsRelatifs(b.reperes[repere], a.reperes[repere]).map(Math.abs)));
  return ecarts.length === 0 ? 0 : moyenne(ecarts);
}

// L'effet d'un paramètre : le plus grand écart moyen sur un repère, face à la partie témoin de
// même graine. Le signe dit si le repère monte ou descend.
export function effetsDesParametres(parties: PartieJouee[]): Effet[] {
  const temoins = temoinsDe(parties);
  const variantes = reussies(parties).filter((p) => p.variante !== null);
  const effets = [...new Set(variantes.map((p) => p.variante!.nom))].map((nom): Effet => {
    const siennes = variantes.filter((p) => p.variante!.nom === nom);
    const candidats = [...new Set(siennes.map((p) => p.variante!.valeur))].flatMap((valeur) =>
      Object.keys(siennes[0].reperes).map((repere): Effet => {
        const ecarts = siennes.filter((p) => p.variante!.valeur === valeur).flatMap((p) => {
          const temoin = temoins.find((t) => t.graine === p.graine);
          return temoin === undefined ? [] : ecartsRelatifs(p.reperes[repere], temoin.reperes[repere]);
        });
        const effet = ecarts.length === 0 ? 0 : moyenne(ecarts);
        return { nom, effet, repere, valeur, auDessusDuHasard: Math.abs(effet) > bruit(temoins, repere) };
      }));
    // Un effet net sur un repère calme compte avant un grand écart sur un repère agité.
    const nets = candidats.filter((c) => c.auDessusDuHasard);
    return (nets.length > 0 ? nets : candidats).reduce((a, b) => (Math.abs(b.effet) > Math.abs(a.effet) ? b : a));
  });
  const parNom = new Map(effets.map((e) => [e.nom, e]));
  return classerParEffet(effets).map(({ nom }) => parNom.get(nom)!);
}

const nombre = (v: number) => v.toLocaleString('fr-FR', { maximumFractionDigits: Math.abs(v) < 10 ? 2 : 0 });
const pourCent = (v: number) => `${v > 0 ? '+' : ''}${(v * 100).toLocaleString('fr-FR', { maximumFractionDigits: 0 })} %`;
const euros = (centimes: number) => nombre(centimes / 100);
const tableau = (titres: string[], lignes: string[][]) => [titres, titres.map(() => '---'), ...lignes].map((l) => `| ${l.join(' | ')} |`).join('\n');

export interface Lancement {
  region: string;
  surfaceHa: number;
  annees: number;
  graines: number[];
  version: string;
  jamaisLus: string[];
  nonScalaires: string[];
}

export function rapport(l: Lancement, parties: PartieJouee[]): string {
  const temoins = temoinsDe(parties);
  const effets = effetsDesParametres(parties);
  const echecs = parties.filter((p) => p.echec !== null);
  const alertes = parties.flatMap((p) => p.alertes.map((a) => ({ ...a, partie: p.id })));
  const profils = [...new Set(parties.flatMap((p) => (p.profil === null ? [] : [p.profil])))];
  const reperes = Object.keys(temoins[0]?.reperes ?? {});
  const ligneDeResume = (nom: string, valeurs: number[], ecrire: (v: number) => string) => {
    const r = resumeDUnProfil(valeurs);
    return [nom, ecrire(r.mediane), ecrire(r.ecartInterquartile), ecrire(r.plusBas), ecrire(r.plusHaut)];
  };
  return `# Banc B6 : ${l.region}, ${nombre(l.surfaceHa)} ha, ${l.annees} ans

${parties.length} parties, graines ${l.graines.join(', ')}, paramètres ${l.version}. Le bassin est le même partout : seules les règles de la partie varient.

## Parties témoins

${tableau(['Repère', 'Médiane', 'Écart interquartile', 'Plus bas', 'Plus haut'], reperes.map((r) => ligneDeResume(r, temoins.map((t) => t.reperes[r]), nombre)))}

## Paramètres classés par effet

L'effet est le plus grand écart moyen avec la partie témoin de même graine. « Hasard » : l'écart ne dépasse pas celui de deux graines différentes.

${tableau(['Paramètre', 'Valeur essayée', 'Repère le plus touché', 'Effet', ''], effets.map((e) => [`\`${e.nom}\``, nombre(e.valeur), e.repere, pourCent(e.effet), e.auDessusDuHasard ? '' : 'hasard']))}

${l.jamaisLus.length} paramètres à régler ne sont jamais lus par la partie d'aujourd'hui, donc pas essayés : ${l.jamaisLus.map((n) => `\`${n}\``).join(', ') || 'aucun'}.

${l.nonScalaires.length} sont des tables ou des listes, pas encore essayées : ${l.nonScalaires.map((n) => `\`${n}\``).join(', ') || 'aucune'}.

## Joueurs scriptés

Valeur nette finale : trésorerie et forêts, en euros.

${profils.length === 0 ? 'Aucun.' : tableau(['Profil', 'Médiane', 'Écart interquartile', 'Plus bas', 'Plus haut'], profils.flatMap((profil) => {
    const siennes = reussies(parties).filter((p) => p.profil === profil);
    return siennes.length === 0 ? [] : [ligneDeResume(profil, siennes.map((p) => p.valeurNetteDuJoueur), euros)];
  }))}

## Alertes

${alertes.length === 0 ? 'Aucun argent ni aucun bois créé ou perdu sans transaction, à aucun relevé.' : tableau(['Partie', 'Famille', 'Jour', 'Graine', 'Valeurs'], alertes.map((a) => [a.partie, a.famille, String(a.jour), String(a.graine), JSON.stringify(a.valeurs)]))}

## Parties impossibles

${echecs.length === 0 ? 'Aucune.' : tableau(['Partie', 'Erreur'], echecs.map((p) => [`\`${p.id}\``, p.echec!]))}
`;
}
