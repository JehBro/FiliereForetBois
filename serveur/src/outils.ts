// Ce que le serveur prend à la plateforme : l'heure et l'aléa cryptographique.
//
// Le noyau n'en a pas le droit (D-0136) ; le serveur, si, mais seulement par
// cet objet, pour que les tests fixent l'heure et les jetons.

export interface Outils {
  maintenantMs(): number;
  // Jeton secret, imprévisible (lien de connexion, session).
  jetonAleatoire(): string;
  // Empreinte SHA-256 en hexadécimal : on ne stocke jamais un jeton en clair.
  empreinte(texte: string): Promise<string>;
}

const OCTETS_PAR_JETON = 32; // constante : 256 bits d'aléa par jeton

export function outilsDeLaPlateforme(): Outils {
  return {
    maintenantMs: () => Date.now(),
    jetonAleatoire: () => enHexadecimal(crypto.getRandomValues(new Uint8Array(OCTETS_PAR_JETON))),
    empreinte: async (texte) =>
      enHexadecimal(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texte)))),
  };
}

function enHexadecimal(octets: Uint8Array): string {
  return Array.from(octets, (octet) => octet.toString(16).padStart(2, '0')).join(''); // constante : base 16 sur 2 chiffres
}
