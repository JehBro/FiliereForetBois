// Écriture des sommes d'argent.

const arrondi = (centimes: number) => Math.round(centimes / 100);
const enTexte = (euros: number) => euros.toLocaleString('fr-FR', { maximumFractionDigits: 0 });

// Un prix ou une somme due : à l'euro près.
export function montantExact(centimes: number): string {
  return `${enTexte(arrondi(centimes))} €`;
}

// Un petit prix au mètre cube : les centimes ne s'écrivent que s'il y en a.
export function prixUnitaire(centimes: number): string {
  return `${(centimes / 100).toLocaleString('fr-FR', { minimumFractionDigits: centimes % 100 === 0 ? 0 : 2, maximumFractionDigits: 2 })} €`;
}

// Un gain ou une perte : le signe est toujours écrit.
export function ecart(centimes: number): string {
  const euros = arrondi(centimes);
  if (euros === 0) return '0 €';
  return `${euros > 0 ? '+' : '−'}${enTexte(Math.abs(euros))} €`;
}

export function ecartEnPourCent(avant: number, maintenant: number): string | null {
  if (avant <= 0) return null;
  const part = ((maintenant - avant) / avant) * 100;
  const texte = Math.abs(part).toLocaleString('fr-FR', { maximumFractionDigits: 1 });
  return texte === '0' ? '0 %' : `${part > 0 ? '+' : '−'}${texte} %`;
}
