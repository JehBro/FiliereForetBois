// Choisir à qui vendre, et chez qui acheter (D-0184, I-0061 §4).
//
// D-0181 : le vendeur choisit qui il sert, jamais de prorata. Il sert les contrats
// d'abord, puis par intérêt décroissant tant qu'il a du stock. Une demande qu'il ne
// peut servir qu'en partie reçoit une contre-proposition sur ce qui reste.
// Égalité parfaite : la relation la plus ancienne, puis un tirage déterministe (D-0136).

export interface Demande {
  acheteur: number;
  volumeM3: number;
  prixUnitaire: number;
  coutDuDelaiDePaiement: number;
  risqueAcheteur: number;
  bonusRelation: number;
  sousContrat: boolean;
  ancienneteRelationJours: number;
}

export interface Service {
  servies: { acheteur: number; volumeM3: number }[];
  contrePropositions: { acheteur: number; volumeM3: number }[];
  nonServies: number[];
}

export interface OffreRecue {
  vendeur: number;
  prixUnitaire: number;
  transportM3: number;
  risque: number;
  bonusRelation: number;
}

export interface Tirage {
  uniforme(): number;
}

export function interet(demande: Demande): number {
  return demande.prixUnitaire - demande.coutDuDelaiDePaiement - demande.risqueAcheteur + demande.bonusRelation;
}

export function servir(stockM3: number, demandes: Demande[], tirage: Tirage): Service {
  const service: Service = { servies: [], contrePropositions: [], nonServies: [] };
  let reste = stockM3;
  for (const demande of classerDemandes(demandes, tirage)) {
    if (reste <= 0) {
      service.nonServies.push(demande.acheteur);
    } else if (demande.volumeM3 <= reste) {
      service.servies.push({ acheteur: demande.acheteur, volumeM3: demande.volumeM3 });
      reste -= demande.volumeM3;
    } else {
      // Le reste est proposé à cet acheteur : il n'est plus disponible pour les suivants.
      service.contrePropositions.push({ acheteur: demande.acheteur, volumeM3: reste });
      reste = 0;
    }
  }
  return service;
}

function cleDeClassement(a: Demande, b: Demande): number {
  return (
    Number(b.sousContrat) - Number(a.sousContrat) ||
    interet(b) - interet(a) ||
    b.ancienneteRelationJours - a.ancienneteRelationJours
  );
}

// Tri stable par clé, puis chaque groupe d'ex aequo est mélangé par le tirage.
// Les demandes sont d'abord rangées par acheteur : l'ordre reçu ne compte pas.
function classerDemandes(demandes: Demande[], tirage: Tirage): Demande[] {
  const triees = [...demandes].sort((a, b) => a.acheteur - b.acheteur).sort(cleDeClassement);
  const resultat: Demande[] = [];
  let debut = 0;
  while (debut < triees.length) {
    let fin = debut + 1;
    while (fin < triees.length && cleDeClassement(triees[debut], triees[fin]) === 0) fin++;
    resultat.push(...melanger(triees.slice(debut, fin), tirage));
    debut = fin;
  }
  return resultat;
}

function melanger<T>(liste: T[], tirage: Tirage): T[] {
  if (liste.length <= 1) return liste;
  const copie = [...liste];
  for (let i = copie.length - 1; i > 0; i--) {
    const j = Math.floor(tirage.uniforme() * (i + 1));
    [copie[i], copie[j]] = [copie[j], copie[i]];
  }
  return copie;
}

// L'acheteur classe les offres par coût rendu chez lui ; à égalité, le plus petit identifiant.
export function classerOffres(offres: OffreRecue[]): number[] {
  const coutRendu = (o: OffreRecue) => o.prixUnitaire + o.transportM3 + o.risque - o.bonusRelation;
  return [...offres].sort((a, b) => coutRendu(a) - coutRendu(b) || a.vendeur - b.vendeur).map((o) => o.vendeur);
}
