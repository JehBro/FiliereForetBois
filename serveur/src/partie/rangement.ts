// Range un état de partie dans le stockage d'un Durable Object (ARCHITECTURE §5.4 bis, point 1).
//
// Un bassin entier pèse 8 Mo en JSON, trop pour une seule valeur. Compressé il en fait
// environ 1,3, coupé en morceaux d'un mégaoctet au plus.

const OCTETS_PAR_MORCEAU = 1_000_000; // constante : loin sous la limite d'une valeur chez Cloudflare

export interface Casier {
  nom: string;
  morceaux: number;
}

type Stockage = Pick<DurableObjectStorage, 'get' | 'put' | 'delete'>;

const cles = ({ nom, morceaux }: Casier): string[] => Array.from({ length: morceaux }, (_, i) => `${nom}:${i}`);

async function compresser(valeur: unknown): Promise<Uint8Array> {
  const flux = new Blob([JSON.stringify(valeur)]).stream().pipeThrough(new CompressionStream('gzip'));
  return new Uint8Array(await new Response(flux).arrayBuffer());
}

export async function decompresser<T>(octets: ReadableStream<Uint8Array>): Promise<T> {
  return (await new Response(octets.pipeThrough(new DecompressionStream('gzip'))).json()) as T;
}

// Ce qu'il faut écrire pour ranger cette valeur ; rien n'est encore écrit. L'appelant écrit
// tout en une fois, pour qu'un arrêt brutal ne laisse jamais une partie à moitié rangée.
export async function preparer(nom: string, valeur: unknown): Promise<{ casier: Casier; valeurs: Record<string, Uint8Array> }> {
  const octets = await compresser(valeur);
  const casier = { nom, morceaux: Math.ceil(octets.length / OCTETS_PAR_MORCEAU) };
  const valeurs = Object.fromEntries(cles(casier).map((cle, i) => [cle, octets.slice(i * OCTETS_PAR_MORCEAU, (i + 1) * OCTETS_PAR_MORCEAU)]));
  return { casier, valeurs };
}

export async function lire<T>(stockage: Stockage, casier: Casier): Promise<T> {
  const noms = cles(casier);
  const trouves = await stockage.get<Uint8Array>(noms);
  if (trouves.size !== noms.length) throw new Error(`sauvegarde « ${casier.nom} » : ${trouves.size} morceaux sur ${noms.length}`);
  return decompresser<T>(new Blob(noms.map((nom) => trouves.get(nom)!)).stream());
}

export function clesARetirer(anciens: Casier[], gardes: Casier[]): string[] {
  const encoreUtiles = new Set(gardes.flatMap(cles));
  return anciens.flatMap(cles).filter((cle) => !encoreUtiles.has(cle));
}
