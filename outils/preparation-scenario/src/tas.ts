// File de priorité ; à priorité égale, le plus petit numéro d'abord (D-0136).

export class Tas {
  private readonly priorites: number[] = [];
  private readonly numeros: number[] = [];

  ajouter(priorite: number, numero: number): void {
    const { priorites, numeros } = this;
    let k = priorites.length;
    priorites.push(priorite);
    numeros.push(numero);
    while (k > 0) {
      const parent = (k - 1) >> 1;
      if (!avant(priorite, numero, priorites[parent], numeros[parent])) break;
      priorites[k] = priorites[parent];
      numeros[k] = numeros[parent];
      k = parent;
    }
    priorites[k] = priorite;
    numeros[k] = numero;
  }

  // Retire l'élément de plus petite priorité.
  retirer(): number | null {
    const { priorites, numeros } = this;
    if (numeros.length === 0) return null;
    const premier = numeros[0];
    // Le dernier élément redescend depuis le sommet jusqu'à sa place.
    const priorite = priorites.pop()!;
    const numero = numeros.pop()!;
    const taille = numeros.length;
    if (taille === 0) return premier;
    let k = 0;
    for (let fils = 1; fils < taille; fils = 2 * k + 1) {
      if (fils + 1 < taille && avant(priorites[fils + 1], numeros[fils + 1], priorites[fils], numeros[fils])) fils++;
      if (!avant(priorites[fils], numeros[fils], priorite, numero)) break;
      priorites[k] = priorites[fils];
      numeros[k] = numeros[fils];
      k = fils;
    }
    priorites[k] = priorite;
    numeros[k] = numero;
    return premier;
  }
}

function avant(priorite1: number, numero1: number, priorite2: number, numero2: number): boolean {
  return priorite1 < priorite2 || (priorite1 === priorite2 && numero1 < numero2);
}
