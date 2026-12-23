// Découpe d'une surface en morceaux de taille donnée, îlot par îlot, au cordeau.
//
// Un morceau prend d'abord des îlots entiers : ses limites sont alors des chemins. Dans le
// dernier îlot, il s'arrête sur une ligne droite, d'équerre avec l'îlot.

import { voisines } from './grille';

export class Decoupe {
  private readonly libre: Uint8Array;

  constructor(
    private readonly g: { largeur: number; hauteur: number },
    private readonly ilotDe: (cellule: number) => number,
    private readonly angleDe: (ilot: number) => number,
    // Deux cellules que rien ne doit réunir dans un même morceau.
    private readonly separees: (i: number, v: number) => boolean = () => false,
  ) {
    this.libre = new Uint8Array(g.largeur * g.hauteur);
  }

  liberer(cellules: number[]): void {
    for (const i of cellules) this.libre[i] = 1;
  }

  estLibre(cellule: number): boolean {
    return this.libre[cellule] === 1;
  }

  // Prend un morceau d'un seul tenant autour d'une cellule libre, d'au plus `taille` cellules.
  prendre(depart: number, taille: number): number[] {
    const region: number[] = [];
    // Cellules libres qui touchent le morceau, par îlot.
    const contacts = new Map<number, number[]>([[this.ilotDe(depart), [depart]]]);
    while (region.length < taille) {
      const ilot = this.ilotLePlusProche(contacts);
      if (ilot === null) break;
      const [premier] = contacts.get(ilot)!;
      const libres = this.dUnSeulTenant(premier, (i) => this.libre[i] === 1 && this.ilotDe(i) === ilot);
      const reste = taille - region.length;
      const ajout = libres.length <= reste ? libres : this.tailler(libres, reste, contacts.get(ilot)!, this.angleDe(ilot));
      for (const i of ajout) {
        this.libre[i] = 0;
        region.push(i);
      }
      if (ajout.length < libres.length) break;
      for (const i of ajout) {
        for (const v of voisines(this.g, i)) {
          if (this.libre[v] === 0 || this.separees(i, v)) continue;
          const autre = this.ilotDe(v);
          const liste = contacts.get(autre);
          if (liste === undefined) contacts.set(autre, [v]);
          else liste.push(v);
        }
      }
    }
    return region;
  }

  // L'îlot qui partage la plus longue limite ; à égalité, le plus petit numéro.
  private ilotLePlusProche(contacts: Map<number, number[]>): number | null {
    let [meilleur, record]: [number | null, number] = [null, 0];
    for (const [ilot, cellules] of contacts) {
      const restantes = cellules.filter((i) => this.libre[i] === 1);
      if (restantes.length === 0) {
        contacts.delete(ilot);
        continue;
      }
      contacts.set(ilot, restantes);
      if (restantes.length > record || (restantes.length === record && ilot < meilleur!)) [meilleur, record] = [ilot, restantes.length];
    }
    return meilleur;
  }

  private dUnSeulTenant(depart: number, dedans: (i: number) => boolean): number[] {
    const morceau = [depart];
    const vues = new Set(morceau);
    for (let t = 0; t < morceau.length; t++) {
      for (const v of voisines(this.g, morceau[t])) {
        if (vues.has(v) || !dedans(v) || this.separees(morceau[t], v)) continue;
        vues.add(v);
        morceau.push(v);
      }
    }
    return morceau;
  }

  // Coupe en deux tant que la place est plus de deux fois trop grande, puis à la taille
  // voulue, toujours en travers du plus long côté et du côté des cellules touchées.
  tailler(cellules: number[], taille: number, touchees: number[], angle: number): number[] {
    let place = cellules;
    while (place.length > taille) {
      const dansLaPlace = new Set(place);
      const appuis = touchees.filter((i) => dansLaPlace.has(i));
      const garder = place.length > 2 * taille ? Math.ceil(place.length / 2) : taille;
      place = this.garderUnCote(place, garder, appuis, angle);
    }
    const dansLaPlace = new Set(place);
    const appui = touchees.find((i) => dansLaPlace.has(i)) ?? place[0];
    const tenant = this.dUnSeulTenant(appui, (i) => dansLaPlace.has(i));
    if (2 * tenant.length >= place.length) return tenant;
    // L'appui est sur un petit bout : on garde le gros morceau.
    const autres = place.filter((i) => !tenant.includes(i));
    return this.dUnSeulTenant(autres[0], (i) => dansLaPlace.has(i));
  }

  private garderUnCote(place: number[], garder: number, appuis: number[], angle: number): number[] {
    const { largeur } = this.g;
    const projeter = (a: number) => {
      const [cx, cy] = [Math.cos(a), Math.sin(a)];
      return (i: number) => (i % largeur) * cx + Math.floor(i / largeur) * cy;
    };
    const etendue = (rang: (i: number) => number) => {
      let [bas, haut] = [Infinity, -Infinity];
      for (const i of place) {
        const r = rang(i);
        if (r < bas) bas = r;
        if (r > haut) haut = r;
      }
      return { rang, longueur: haut - bas, milieu: (bas + haut) / 2 };
    };
    const [long, large] = [etendue(projeter(angle)), etendue(projeter(angle + Math.PI / 2))];
    const cote = long.longueur >= large.longueur ? long : large;
    const appui = appuis.length === 0 ? -Infinity : appuis.reduce((s, i) => s + cote.rang(i), 0) / appuis.length;
    const sens = appui <= cote.milieu ? 1 : -1;
    return place
      .map((i): [number, number] => [sens * cote.rang(i), i])
      .sort((a, b) => a[0] - b[0] || a[1] - b[1])
      .slice(0, garder)
      .map(([, i]) => i);
  }
}
