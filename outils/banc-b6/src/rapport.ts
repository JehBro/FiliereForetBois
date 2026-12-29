// Un rapport par lancement (D-0294 P4) : paramètres classés, alertes, médianes et
// dispersions par profil.

import { alerteCapaciteDeSciage, alerteFermeturesDeScieries, classerParEffet, partDuBoisDIndustrieDansLaRecolte, repereDesPrixDeForets, resumeDUnProfil, seuilDAlerte } from '../../../noyau/src/bancs/banc-b6';
import type { TailleDeLigne } from '../../../noyau/src/partie-assemblee/valeurs';
import type { PartieJouee } from './serie';
import type { MesureDesScieries } from './releves';

// D-0324 P7 : une dérive se corrige dans le mécanisme, ou s'explique ; celui qui lit le rapport tranche.
const A_DIRE = 'à dire';

export interface Effet {
  nom: string;
  effet: number;
  repere: string;
  valeur: number;
  // Plus grand que le seuil d'alerte du repère (D-0305 P9).
  alerte: boolean;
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

// Les repères que le banc B2 suit aussi, calés sur les mesures de l'IGN (D-0305 P9).
const REPERES_DE_B2 = ['récolte de l’année (m³)', 'bois sur pied (m³/ha)'];

// L'effet d'un paramètre : le plus grand écart moyen sur un repère, face à la partie témoin de
// même graine. Le signe dit si le repère monte ou descend.
export function effetsDesParametres(parties: PartieJouee[], toleranceB2: number): Effet[] {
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
        return { nom, effet, repere, valeur, alerte: Math.abs(effet) > seuilDAlerte(REPERES_DE_B2.includes(repere) ? toleranceB2 : null, bruit(temoins, repere)) };
      }));
    // Un effet net sur un repère calme compte avant un grand écart sur un repère agité.
    const nets = candidats.filter((c) => c.alerte);
    return (nets.length > 0 ? nets : candidats).reduce((a, b) => (Math.abs(b.effet) > Math.abs(a.effet) ? b : a));
  });
  const parNom = new Map(effets.map((e) => [e.nom, e]));
  return classerParEffet(effets).map(({ nom }) => parNom.get(nom)!);
}

const nombre = (v: number) => v.toLocaleString('fr-FR', { maximumFractionDigits: Math.abs(v) < 10 ? 2 : 0 });
const pourCent = (v: number) => `${v > 0 ? '+' : ''}${(v * 100).toLocaleString('fr-FR', { maximumFractionDigits: 0 })} %`;
const euros = (centimes: number) => nombre(centimes / 100);
const tableau = (titres: string[], lignes: string[][]) => [titres, titres.map(() => '---'), ...lignes].map((l) => `| ${l.join(' | ')} |`).join('\n');

const PART_EXIGEE = 0.9;

// D-0313 P2 : les prix se jugent sur leur répartition ; hors de la fourchette, ce sont les
// volumes ou les prix du bois à revoir.
function prixDesForets({ seuils: { fourchetteDesPrixHa } }: Lancement, temoins: PartieJouee[]): string {
  const prix = temoins.flatMap((t) => t.prixDesForetsVenduesHa ?? []).sort((a, b) => a - b);
  if (prix.length === 0) return 'Pas mesuré.';
  const { partDansLaFourchette, respecte } = repereDesPrixDeForets(prix, fourchetteDesPrixHa, PART_EXIGEE);
  const [min, max] = fourchetteDesPrixHa;
  return `${respecte ? 'Repère tenu' : '**Alerte**'} : ${nombre(partDansLaFourchette * 100)} % des ${prix.length} ventes entre ${nombre(min)} et ${nombre(max)} €/ha (au moins ${nombre(PART_EXIGEE * 100)} % attendus) ; prix médian ${nombre(prix[Math.floor(prix.length / 2)])} €/ha.`;
}

// D-0316 P4 : hors du repère, le banc prévient et ne règle rien.
function fermetures({ seuils: { fermeturesDeScieries: repere } }: Lancement, temoins: PartieJouee[]): string {
  const mesures = temoins.flatMap((t) => t.fermetures ?? []);
  if (mesures.length === 0) return 'Pas mesuré.';
  const parAn = moyenne(mesures.map((m) => m.parAn));
  const { parc } = mesures[0];
  const [min, max] = repere;
  return `${alerteFermeturesDeScieries(parAn, parc, repere) ? '**Alerte**' : 'Repère tenu'} : ${nombre((parAn / parc) * 100)} % des ${parc} scieries ferment par an, en moyenne sur la durée des parties témoins (${nombre(min * 100)} à ${nombre(max * 100)} % attendus).`;
}

const REPERE_DE_LA_LIGNE: Record<TailleDeLigne, keyof Seuils['caParM3Scie']> = { grande_canter: 'semi_industrielle', moyenne: 'petite_moyenne', petite_ruban: 'tres_petite' };
const NOM_DE_LA_LIGNE: Record<TailleDeLigne, string> = { grande_canter: 'grande', moyenne: 'moyenne', petite_ruban: 'petite' };

// Récolte commercialisée, Agreste 2022 (D-0359 P4). Celle du jeu compte aussi le bois de chauffage et
// les rebuts, que ces chiffres rangent à part.
const PART_DU_BOIS_D_INDUSTRIE_AGRESTE_2022: Record<string, number> = { nouvelle_aquitaine: 0.41, grand_est: 0.3, centre_val_de_loire: 0.31, occitanie: 0.27, bourgogne_franche_comte: 0.21, auvergne_rhone_alpes: 0.1 };

function boisDIndustrie({ region }: Lancement, mesures: MesureDesScieries[]): string {
  const total = (lire: (m: MesureDesScieries) => number) => mesures.reduce((s, m) => s + lire(m), 0);
  const { part, repere } = partDuBoisDIndustrieDansLaRecolte(total((m) => m.boisDIndustrieM3), total((m) => m.recolteM3), region, PART_DU_BOIS_D_INDUSTRIE_AGRESTE_2022);
  return `Bois d'industrie, chauffage compris, dans la récolte : ${nombre(part * 100)} %, contre ${nombre(repere * 100)} % de bois d'industrie seul dans la région (Agreste 2022, montré, pas jugé).`;
}

// D-0318 P3 : la capacité est jugée. D-0319 P4 : le chiffre d'affaires par m³ est montré, pas jugé.
function capaciteEtChiffreDAffaires(lancement: Lancement, temoins: PartieJouee[]): string {
  const { capaciteDeSciage: [min, max], caParM3Scie } = lancement.seuils;
  const mesures = temoins.flatMap((t) => t.scieries ?? []);
  if (mesures.length === 0) return 'Pas mesuré.';
  const { capaciteM3, productionRapporteeM3 } = mesures[0];
  const verdict = alerteCapaciteDeSciage(capaciteM3, productionRapporteeM3, [min, max]) ? '**Alerte**' : 'Repère tenu';
  const lignes = (Object.keys(NOM_DE_LA_LIGNE) as TailleDeLigne[]).flatMap((ligne) => {
    const mesurees = mesures.flatMap((m) => m.chiffreDAffairesParM3[ligne] ?? []);
    return mesurees.length === 0 ? [] : [[NOM_DE_LA_LIGNE[ligne], nombre(moyenne(mesurees)), nombre(caParM3Scie[REPERE_DE_LA_LIGNE[ligne]])]];
  });
  return `${verdict} : les scieries peuvent scier ${nombre(capaciteM3)} m³ de sciages par an, ${nombre(capaciteM3 / productionRapporteeM3)} fois la production de la région rapportée au bassin (${nombre(min)} à ${nombre(max)} attendus). Sciages importés sur toute la partie : ${nombre(moyenne(mesures.map((m) => m.importesM3)))} m³ en moyenne ; vendus hors du bassin : ${nombre(moyenne(mesures.map((m) => m.exportesM3)))} m³.

Bois scié venu de l'extérieur : ${nombre(moyenne(mesures.map((m) => m.partVenueDeLExterieur)) * 100)} % (D-0321 P6, montré, pas jugé).

${boisDIndustrie(lancement, mesures)}

Chiffre d'affaires par m³ de sciages la dernière année jugée, en euros (repère montré, pas jugé) :

${tableau(['Ligne', 'Mesuré', 'Repère'], lignes)}`;
}

export interface Seuils {
  toleranceB2: number;
  fourchetteDesPrixHa: [min: number, max: number];
  fermeturesDeScieries: [min: number, max: number];
  capaciteDeSciage: [min: number, max: number];
  caParM3Scie: { semi_industrielle: number; petite_moyenne: number; tres_petite: number };
}

export interface Lancement {
  region: string;
  surfaceHa: number;
  annees: number;
  graines: number[];
  version: string;
  jamaisLus: string[];
  nonScalaires: string[];
  seuils: Seuils;
}

export function rapport(l: Lancement, parties: PartieJouee[]): string {
  const temoins = temoinsDe(parties);
  const effets = effetsDesParametres(parties, l.seuils.toleranceB2);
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

## Prix moyen des forêts

${prixDesForets(l, temoins)}

## Scieries fermées

${fermetures(l, temoins)}

## Capacité de sciage et chiffre d'affaires

${capaciteEtChiffreDAffaires(l, temoins)}

## Paramètres classés par effet

L'effet est le plus grand écart moyen avec la partie témoin de même graine. « Alerte » : il dépasse le seuil du repère, ${pourCent(l.seuils.toleranceB2)} pour la récolte et le bois sur pied, deux fois l'écart entre deux graines pour les autres. Pour une table, la valeur essayée est un facteur.

${tableau(['Paramètre', 'Valeur essayée', 'Repère le plus touché', 'Effet', '', 'Mécanisme faux ou équilibre'], effets.map((e) => [`\`${e.nom}\``, nombre(e.valeur), e.repere, pourCent(e.effet), e.alerte ? 'alerte' : '', e.alerte ? A_DIRE : '']))}

${l.jamaisLus.length} paramètres à régler ne sont jamais lus par la partie d'aujourd'hui, donc pas essayés : ${l.jamaisLus.map((n) => `\`${n}\``).join(', ') || 'aucun'}.

${l.nonScalaires.length} sont des listes ou des tables à étages, pas essayées : ${l.nonScalaires.map((n) => `\`${n}\``).join(', ') || 'aucune'}.

## Joueurs scriptés

Valeur nette finale : trésorerie et forêts, en euros.

${profils.length === 0 ? 'Aucun.' : tableau(['Profil', 'Médiane', 'Écart interquartile', 'Plus bas', 'Plus haut'], profils.flatMap((profil) => {
    const siennes = reussies(parties).filter((p) => p.profil === profil);
    return siennes.length === 0 ? [] : [ligneDeResume(profil, siennes.map((p) => p.valeurNetteDuJoueur), euros)];
  }))}

## Alertes

${alertes.length === 0 ? 'Aucun argent ni aucun bois créé ou perdu sans transaction, à aucun relevé.' : tableau(['Partie', 'Famille', 'Jour', 'Graine', 'Valeurs', 'Mécanisme faux ou équilibre'], alertes.map((a) => [a.partie, a.famille, String(a.jour), String(a.graine), JSON.stringify(a.valeurs), 'mécanisme faux']))}

## Parties impossibles

${echecs.length === 0 ? 'Aucune.' : tableau(['Partie', 'Erreur'], echecs.map((p) => [`\`${p.id}\``, p.echec!]))}
`;
}
