// Tirages du générateur, tous issus du hasard à graine du noyau (D-0136, D-0137) :
// la même graine redonne exactement le même bassin, sur n'importe quel poste.

import { creerHasard, tirerEntier, type EtatHasard } from '../../../noyau/src/hasard/hasard';

const RESOLUTION = 1 << 30; // un tirage uniforme a 2^30 valeurs possibles

export class Tireur {
  private etat: EtatHasard;

  constructor(graine: number) {
    this.etat = creerHasard(graine);
  }

  entier(min: number, max: number): number {
    const t = tirerEntier(this.etat, min, max);
    this.etat = t.etat;
    return t.valeur;
  }

  // Un nombre de [0, 1[.
  uniforme(): number {
    return this.entier(0, RESOLUTION - 1) / RESOLUTION;
  }

  // Un élément tiré avec la même chance pour chacun.
  choisir<T>(liste: readonly T[]): T {
    if (liste.length === 0) throw new RangeError('choix dans une liste vide');
    return liste[this.entier(0, liste.length - 1)];
  }

  // Une clé tirée selon des poids positifs (ordre des clés fixé par l'appelant).
  selonLesPoids<K extends string>(poids: [K, number][]): K {
    const total = poids.reduce((s, [, p]) => s + p, 0);
    if (!(total > 0)) throw new RangeError('poids tous nuls');
    let reste = this.uniforme() * total;
    for (const [cle, p] of poids) {
      if (reste < p) return cle;
      reste -= p;
    }
    return poids[poids.length - 1][0];
  }
}
