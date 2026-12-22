// Réservation de trésorerie par les propositions d'achat (ARCHITECTURE §6, [PROPOSITION]).
//
// Une proposition d'achat réserve sa trésorerie : aucune acceptation ne peut
// dépasser ce que l'acteur a. Les propositions sont examinées par identifiant
// croissant (tri de §6, pour la répétabilité) ; une proposition que le reste de
// la trésorerie ne couvre plus n'est pas retenue, les suivantes peuvent l'être.

export interface PropositionDAchat {
  id: number;
  montantCentimes: number;
}

export function deposerPropositions(
  tresorerieDisponible: number,
  propositions: PropositionDAchat[],
): { retenues: number[]; reserve: number } {
  const retenues: number[] = [];
  let reserve = 0;
  for (const proposition of [...propositions].sort((a, b) => a.id - b.id)) {
    if (reserve + proposition.montantCentimes > tresorerieDisponible) continue;
    retenues.push(proposition.id);
    reserve += proposition.montantCentimes;
  }
  return { retenues, reserve };
}
