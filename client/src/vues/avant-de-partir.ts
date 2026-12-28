// Ce que dit l'écran « Je pars » (V11, U-0095, D-0274 point 1), sans dessin.

import type { BoisExpose } from '../../../noyau/src/partie-assemblee/vue-de-l-absence';
import type { CodeConsigne } from '../../../noyau/src/supply/consignes';
import { dateEnClair } from './bassin';
import { consignesDuMetier, protectionsEnPlace, TEXTES, type ConsignesDuJoueur } from './consignes';
import { nomDeLaParcelle, nomDeLaScierie } from './evenements';
import { nomDeLEssence } from './fiche-de-parcelle';
import { phraseDuRetard, type Finances } from './finances';
import { montantExact } from './montants';
import type { VitessesDuTemps } from './temps';

export interface AvantDePartir {
  vitesses: VitessesDuTemps;
  bois: BoisExpose[];
  parcellesAvecDuBoisAuSol: number[];
  // Jours de travail que couvre le parc de chacune de ses scieries.
  scieries: { rang: number; joursDeSciage: number }[];
}

export interface Risque {
  titre: string;
  texte: string;
  // La consigne qui le réduit (D-0037), si elle existe.
  consigne: CodeConsigne | null;
}

const JOURS_A_VENIR = 60; // ce que le serveur annonce des paiements (D-0270)
const volume = (m3: number) => `${m3.toLocaleString('fr-FR', { maximumFractionDigits: 0 })} m³`;
const jours = (nombre: number) => `${nombre} jour${nombre > 1 ? 's' : ''}`;

export function risquesDeLAbsence({ bois, parcellesAvecDuBoisAuSol, scieries }: AvantDePartir, finances: Finances): Risque[] {
  return [...paiements(finances), ...parcellesAvecDuBoisAuSol.map(boisAuSol), ...bois.map(boisQuiAttend), ...scieries.map((s) => rupture(s, scieries.length === 1))];
}

function paiements({ aVenir, disponibleCentimes, emprunts }: Finances): Risque[] {
  const risques: Risque[] = [];
  if (emprunts.impayeCentimes > 0) risques.push({ titre: 'Emprunt en retard', texte: phraseDuRetard(emprunts), consigne: null });
  const sorties = aVenir.filter((a) => a.montantCentimes < 0);
  if (sorties.length > 0) {
    const total = -sorties.reduce((s, a) => s + a.montantCentimes, 0);
    const manque = total > disponibleCentimes ? ' Sans rentrée d’argent, votre caisse n’y suffira pas.' : '';
    risques.push({
      titre: 'Paiements à venir',
      texte: `${montantExact(total)} à payer dans les ${JOURS_A_VENIR} jours de jeu qui viennent, le premier le ${dateEnClair(sorties[0].jour)}. Vous avez ${montantExact(disponibleCentimes)} de libre en caisse.${manque}`,
      consigne: null,
    });
  }
  return risques;
}

const boisAuSol = (unite: number): Risque => ({ titre: `Arbres au sol, ${nomDeLaParcelle(unite)}`, texte: 'Ces arbres tombés ou morts perdent de leur valeur chaque mois, jusqu’à ne plus rien valoir. Vendez-les avant de partir.', consigne: null });

function boisQuiAttend({ essence, lieu, volumeM3, declasseM3, surPisteM3, joursAvantPerte }: BoisExpose): Risque {
  const ou = { parc: 'au parc de votre scierie', depot: 'à votre dépôt', bord_de_route: 'au bord de la route' }[lieu];
  const deja = declasseM3 > 0 ? ` ${volume(declasseM3)} ont déjà perdu de leur qualité.` : '';
  const delai = joursAvantPerte === null ? '' : joursAvantPerte === 0 ? ' Le plus ancien peut perdre de sa qualité dès maintenant.' : ` Le plus ancien peut perdre de sa qualité dans ${jours(joursAvantPerte)} de jeu.`;
  const piste = surPisteM3 > 0 ? ` ${volume(surPisteM3)} sont sur une piste : aucun camion n’y passe en période humide.` : '';
  return { titre: `${nomDeLEssence(essence)} ${ou}`, texte: `${volume(volumeM3)} attendent.${delai}${deja}${piste}${lieu === 'bord_de_route' ? ' Un vol est rare, mais possible.' : ''}`, consigne: lieu === 'bord_de_route' ? 'C4' : null };
}

function rupture({ rang, joursDeSciage }: AvantDePartir['scieries'][number], seule: boolean): Risque {
  const texte = joursDeSciage === 0 ? 'Le parc n’a pas de quoi tenir une journée de travail.' : `Le parc contient de quoi scier pendant ${jours(joursDeSciage)} de travail.`;
  return { titre: seule ? 'Bois de votre scierie' : `Bois de votre ${nomDeLaScierie(rang).toLowerCase()}`, texte: `${texte} Ensuite, la scierie s’arrête si rien n’arrive.`, consigne: 'C2' };
}

// Seulement celles que ses métiers lui donnent à régler ; sans actif, ce qui le protège déjà.
export function consignesReglables({ consignes, metiers }: ConsignesDuJoueur): Set<CodeConsigne> {
  return new Set(metiers.flatMap((metier) => consignesDuMetier(metier, consignes)).map((c) => c.code));
}

export function consignesActives(joueur: ConsignesDuJoueur): string[] {
  if (joueur.metiers.length === 0) return protectionsEnPlace(joueur.consignes, joueur.parDefaut);
  const reglables = consignesReglables(joueur);
  return joueur.consignes.filter((c) => c.active && reglables.has(c.code)).map((c) => TEXTES[c.code].titre);
}
