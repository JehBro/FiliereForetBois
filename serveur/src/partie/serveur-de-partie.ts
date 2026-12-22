// Serveur d'une partie (D-0051, D-0119, D-0138, D-0134 R1), sans dépendre de Cloudflare.
//
// Le serveur fait seul foi : il reçoit les commandes, calcule les jours manqués et
// ne renvoie au navigateur que la vue de l'acteur. Il ne connaît du noyau que trois
// fonctions, ce qui permet de le vérifier avec un noyau minuscule.

export interface Commande {
  id: number;
  acteur: string;
  // Jour de jeu auquel elle s'applique.
  jour: number;
  contenu: unknown;
}

export interface Noyau<Etat, Vue> {
  avancerUnJour(etat: Etat, jour: number, commandesDuJour: Commande[]): Etat;
  vue(acteur: string, etat: Etat): Vue;
  empreinte(etat: Etat): string;
}

export interface Photo<Etat> {
  jour: number;
  etat: Etat;
}

export interface Partie<Etat> {
  etat: Etat;
  jourCalcule: number;
  // D-0138 : toutes les commandes datées ; avec la dernière photo, elles redonnent l'état.
  journal: Commande[];
  photos: Photo<Etat>[];
  // Monde d'essai (D-0139) ou monde public.
  essai: boolean;
}

// D-0119 : chaque jour manqué est calculé, au plus budgetJours par appel ; on
// s'arrête entre deux jours et l'appel suivant reprend là. Une photo tous les
// intervallePhoto jours (D-0138).
export function rattraper<E, V>(partie: Partie<E>, jourCible: number, budgetJours: number, noyau: Noyau<E, V>, intervallePhoto: number): Partie<E> {
  if (!Number.isSafeInteger(budgetJours) || budgetJours < 1) throw new RangeError(`budget refusé : ${budgetJours}`);
  if (!Number.isSafeInteger(intervallePhoto) || intervallePhoto < 1) throw new RangeError(`intervalle de photo refusé : ${intervallePhoto}`);
  const fin = Math.min(jourCible, partie.jourCalcule + budgetJours);
  let { etat } = partie;
  const photos = [...partie.photos];
  for (let jour = partie.jourCalcule + 1; jour <= fin; jour++) {
    etat = noyau.avancerUnJour(etat, jour, commandesDuJour(partie.journal, jour));
    if (jour % intervallePhoto === 0) photos.push({ jour, etat });
  }
  return { ...partie, etat, jourCalcule: Math.max(partie.jourCalcule, fin), photos };
}

// Une commande s'applique le jour qu'elle porte ; un jour déjà calculé ne se
// recalcule pas (D-0140), donc une commande pour le passé est refusée.
export function recevoirCommande<E>(partie: Partie<E>, commande: Commande): Partie<E> {
  if (commande.jour <= partie.jourCalcule) {
    throw new Error(`commande ${commande.id} refusée : le jour ${commande.jour} est déjà calculé`);
  }
  if (partie.journal.some((c) => c.id === commande.id)) throw new Error(`commande ${commande.id} déjà reçue`);
  return { ...partie, journal: [...partie.journal, commande] };
}

// D-0138 : dernière photo, puis les commandes du journal rejouées jusqu'au jour calculé.
export function recharger<E, V>(partie: Partie<E>, noyau: Noyau<E, V>): Partie<E> {
  const photo = partie.photos.filter((p) => p.jour <= partie.jourCalcule).reduce((a, b) => (b.jour > a.jour ? b : a));
  let { etat } = photo;
  for (let jour = photo.jour + 1; jour <= partie.jourCalcule; jour++) {
    etat = noyau.avancerUnJour(etat, jour, commandesDuJour(partie.journal, jour));
  }
  return { ...partie, etat };
}

// D-0134 R1 : le navigateur reçoit la vue de son acteur, jamais l'état brut.
export function reponseAuNavigateur<E, V>(partie: Partie<E>, acteur: string, noyau: Noyau<E, V>): { jour: number; vue: V } {
  return { jour: partie.jourCalcule, vue: noyau.vue(acteur, partie.etat) };
}

// Dans l'ordre de réception.
function commandesDuJour(journal: Commande[], jour: number): Commande[] {
  return journal.filter((c) => c.jour === jour);
}
