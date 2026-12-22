// Le bassin : propriétés, parcelles cadastrales et unités de gestion (D-0191, D-0198).
//
// D-0191 : on achète et on vend des parcelles cadastrales ; on gère des unités de gestion.
// D-0198 K2 : les limites cadastrales sont indépendantes des peuplements ; une unité de
// gestion couvre une ou plusieurs parcelles cadastrales, entières ou en partie, d'une
// seule propriété.
// D-0198 K3 : une vente qui coupe une unité de gestion crée chez l'acheteur une unité de
// même type et de même état à l'hectare, sur la surface achetée ; le vendeur garde le reste.
// D-0188 : l'état d'une unité est un état à l'hectare, tiré pour son type.
//
// Le format est le même que le bassin soit généré ou extrait d'un territoire réel (D-0196) ;
// les surfaces sont en mètres carrés entiers (ARCHITECTURE §3 règle 6).

export type IdActeur = number;
export type MetresCarres = number;

export const M2_PAR_HA = 10_000; // constante : définition de l'hectare

export interface Propriete {
  id: number;
  proprietaire: IdActeur;
}

export interface ParcelleCadastrale {
  id: number;
  propriete: number;
  surface: MetresCarres;
}

// La part d'une parcelle cadastrale couverte par une unité de gestion.
export interface Couverture {
  parcelle: number;
  surface: MetresCarres;
}

export interface UniteDeGestion<Etat> {
  id: number;
  propriete: number;
  typeDePeuplement: string;
  couvertures: Couverture[];
  etatParHectare: Etat;
}

export interface Bassin<Etat> {
  proprietes: Propriete[];
  parcelles: ParcelleCadastrale[];
  unites: UniteDeGestion<Etat>[];
  // Identifiants attribués par compteur, dans un ordre fixe (ARCHITECTURE §8.2).
  prochaineUnite: number;
}

export function surfaceDeLUnite<E>(unite: UniteDeGestion<E>): MetresCarres {
  return unite.couvertures.reduce((total, c) => total + c.surface, 0);
}

export function surfaceDeLaPropriete<E>(bassin: Bassin<E>, propriete: number): MetresCarres {
  return bassin.parcelles.filter((p) => p.propriete === propriete).reduce((total, p) => total + p.surface, 0);
}

// D-0198 K5 : un PSG est obligatoire à partir de seuil_psg_ha (20 ha depuis la loi du
// 10 juillet 2023, S-0250), quel que soit l'archétype du propriétaire.
export function doitAvoirUnPsg<E>(bassin: Bassin<E>, propriete: number, seuilPsgHa: number): boolean {
  return surfaceDeLaPropriete(bassin, propriete) >= seuilPsgHa * M2_PAR_HA;
}

// Les règles que tout bassin respecte, généré, extrait ou modifié par une vente.
// Rend la liste des écarts ; vide si le bassin est cohérent.
export function ecartsDuBassin<E>(bassin: Bassin<E>): string[] {
  const ecarts: string[] = [];
  const parcelles = new Map(bassin.parcelles.map((p) => [p.id, p]));
  const proprietes = new Set(bassin.proprietes.map((p) => p.id));
  for (const parcelle of bassin.parcelles) {
    if (!proprietes.has(parcelle.propriete)) ecarts.push(`parcelle ${parcelle.id} : propriété ${parcelle.propriete} inconnue`);
    if (!(Number.isSafeInteger(parcelle.surface) && parcelle.surface > 0)) ecarts.push(`parcelle ${parcelle.id} : surface invalide`);
  }
  const couvert = new Map<number, number>();
  for (const unite of bassin.unites) {
    if (unite.couvertures.length === 0) ecarts.push(`unité ${unite.id} : ne couvre aucune parcelle`);
    for (const c of unite.couvertures) {
      const parcelle = parcelles.get(c.parcelle);
      if (parcelle === undefined) {
        ecarts.push(`unité ${unite.id} : parcelle ${c.parcelle} inconnue`);
        continue;
      }
      if (parcelle.propriete !== unite.propriete) ecarts.push(`unité ${unite.id} : parcelle ${c.parcelle} d'une autre propriété`);
      if (!(Number.isSafeInteger(c.surface) && c.surface > 0)) ecarts.push(`unité ${unite.id} : surface couverte invalide`);
      couvert.set(c.parcelle, (couvert.get(c.parcelle) ?? 0) + c.surface);
    }
  }
  for (const [id, surface] of couvert) {
    const parcelle = parcelles.get(id);
    if (parcelle !== undefined && surface > parcelle.surface) ecarts.push(`parcelle ${id} : couverte au-delà de sa surface`);
  }
  return ecarts;
}

// D-0198 K3 : les parcelles vendues passent à la propriété de l'acheteur. Chaque unité du
// vendeur qui en couvre une partie est coupée : la part vendue devient une unité de
// l'acheteur, de même type et de même état à l'hectare ; le vendeur garde le reste.
// Une unité entièrement vendue change simplement de propriété.
export function vendreDesParcelles<E>(bassin: Bassin<E>, parcellesVendues: number[], proprieteAcheteuse: number): Bassin<E> {
  const vendues = new Set(parcellesVendues);
  const vendeuses = new Set(bassin.parcelles.filter((p) => vendues.has(p.id)).map((p) => p.propriete));
  if (vendeuses.size !== 1 || vendues.size !== parcellesVendues.length) {
    throw new Error('vente refusée : les parcelles vendues doivent exister, sans doublon, et venir d\'une seule propriété');
  }
  if (vendeuses.has(proprieteAcheteuse)) throw new Error('vente refusée : la propriété acheteuse est celle du vendeur');
  if (!bassin.proprietes.some((p) => p.id === proprieteAcheteuse)) throw new Error(`propriété acheteuse ${proprieteAcheteuse} inconnue`);

  let prochaineUnite = bassin.prochaineUnite;
  const unites: UniteDeGestion<E>[] = [];
  for (const unite of bassin.unites) {
    const partVendue = unite.couvertures.filter((c) => vendues.has(c.parcelle));
    const partGardee = unite.couvertures.filter((c) => !vendues.has(c.parcelle));
    if (partVendue.length === 0) {
      unites.push(unite);
    } else if (partGardee.length === 0) {
      unites.push({ ...unite, propriete: proprieteAcheteuse });
    } else {
      unites.push({ ...unite, couvertures: partGardee });
      unites.push({ ...unite, id: prochaineUnite++, propriete: proprieteAcheteuse, couvertures: partVendue });
    }
  }
  const parcelles = bassin.parcelles.map((p) => (vendues.has(p.id) ? { ...p, propriete: proprieteAcheteuse } : p));
  return { ...bassin, parcelles, unites, prochaineUnite };
}
