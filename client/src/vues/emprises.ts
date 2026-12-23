// Emprise des routes et chemins : aucun arbre n'y est dessiné, on voit donc le passage.

// Largeur sans arbres de part et d'autre du tracé, en mètres. Affichage seulement.
const DEMI_LARGEUR_M: Record<string, number> = { grande_route: 16, route_publique: 11, route_forestiere: 10, piste: 7, chemin: 5, riviere: 14, ruisseau: 5 };
const CARREAU_M = 100;

export class Emprises {
  // Segments [x1, y1, x2, y2, demi-largeur] qui passent près de chaque carreau.
  private readonly parCarreau = new Map<string, number[][]>();

  constructor(routes: Record<string, number[]>) {
    for (const [sorte, segments] of Object.entries(routes)) {
      const marge = DEMI_LARGEUR_M[sorte] ?? 0;
      for (let k = 0; k < segments.length; k += 4) this.ranger([...segments.slice(k, k + 4), marge]);
    }
  }

  couvre(x: number, y: number): boolean {
    const proches = this.parCarreau.get(`${Math.floor(x / CARREAU_M)},${Math.floor(y / CARREAU_M)}`) ?? [];
    return proches.some(([x1, y1, x2, y2, marge]) => {
      const [dx, dy] = [x2 - x1, y2 - y1];
      const t = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy || 1)));
      return Math.hypot(x - x1 - t * dx, y - y1 - t * dy) < marge;
    });
  }

  private ranger(segment: number[]): void {
    const [x1, y1, x2, y2, marge] = segment;
    // De proche en proche le long du segment : un long trait ne remplit pas tout son rectangle.
    const pas = Math.ceil(Math.hypot(x2 - x1, y2 - y1) / CARREAU_M) + 1;
    const cles = new Set<string>();
    for (let k = 0; k <= pas; k++) {
      const [x, y] = [x1 + ((x2 - x1) * k) / pas, y1 + ((y2 - y1) * k) / pas];
      const rayon = CARREAU_M / 2 + marge;
      for (const dx of [-rayon, 0, rayon]) for (const dy of [-rayon, 0, rayon]) cles.add(`${Math.floor((x + dx) / CARREAU_M)},${Math.floor((y + dy) / CARREAU_M)}`);
    }
    for (const cle of cles) this.parCarreau.set(cle, [...(this.parCarreau.get(cle) ?? []), segment]);
  }
}
