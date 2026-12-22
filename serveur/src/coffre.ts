// Stockage clé-valeur du serveur.
//
// Le stockage d'un Durable Object (D-0057) offre get, put et delete ; le reste
// du serveur ne connaît que cette interface, ce qui permet de le tester sans Cloudflare.

export interface Coffre {
  get<T>(cle: string): Promise<T | undefined>;
  put<T>(cle: string, valeur: T): Promise<void>;
  delete(cle: string): Promise<boolean>;
}

// Coffre en mémoire, pour les tests et le développement local.
export function coffreEnMemoire(): Coffre {
  const valeurs = new Map<string, unknown>();
  return {
    async get<T>(cle: string) {
      const valeur = valeurs.get(cle);
      // Copie : un appelant ne peut pas modifier le contenu stocké par mégarde.
      return valeur === undefined ? undefined : (structuredClone(valeur) as T);
    },
    async put<T>(cle: string, valeur: T) {
      valeurs.set(cle, structuredClone(valeur));
    },
    async delete(cle: string) {
      return valeurs.delete(cle);
    },
  };
}
