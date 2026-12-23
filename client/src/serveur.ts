// Appels au serveur, qui fait seul foi (D-0051).

export class RefusDuServeur extends Error {
  constructor(
    readonly statut: number,
    readonly code: string,
  ) {
    super(code);
  }
}

export async function appeler<T>(methode: 'GET' | 'POST', route: string, contenu?: unknown): Promise<T> {
  const reponse = await fetch(route, {
    method: methode,
    headers: contenu === undefined ? {} : { 'content-type': 'application/json' },
    body: contenu === undefined ? undefined : JSON.stringify(contenu),
  });
  const corps: unknown = await reponse.json();
  if (!reponse.ok) throw new RefusDuServeur(reponse.status, (corps as { erreur?: string }).erreur ?? 'refuse');
  return corps as T;
}
