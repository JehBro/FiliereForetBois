// Format commun de bassin [PROPOSITION ARCHITECTURE §8.8, lève O13 ; D-0196, D-0136].
//
// Le générateur et l'extraction d'un territoire réel écrivent le même paquet, que le
// noyau lit sans savoir d'où il vient. Coordonnées (Lambert-93), surfaces et longueurs
// sont en entiers : les calculs géométriques se font hors ligne, et aucun nombre à
// virgule n'entre dans le noyau.
//
// Seuls les fichiers que le noyau lit déjà sont exigés ; voisinage et occupation
// viendront avec les règles qui s'en servent.

export interface ManifesteDeBassin {
  versionDuFormat: string;
  origine: 'generee' | 'extraite';
  graine?: number;
  sources?: { couche: string; millesime: number }[];
  emprise: { xMin: number; yMin: number; xMax: number; yMax: number };
}

// État d'une unité au premier jour (D-0042, D-0188), en entiers : volumes en
// dix-millièmes de m³/ha par classe de diamètre, parts d'essence en dix-millièmes du volume.
export interface EtatDeDepart {
  traitement: 'regulier' | 'taillis' | 'irregulier';
  ageJours: number | null; // âge total ; un irrégulier n'en a pas (R03-09)
  volumeParClasse: number[];
  essences: { essence: string; dixMilliemes: number }[];
  // Hauteur rapportée à la hauteur médiane du type au même âge, en millièmes (D-0176).
  // multiplicateurDeCroissance en fait le multiplicateur de croissance (D-0284 P2).
  indiceDeHauteurMilliemes: number;
  // Relevés IGN bruts (D-0230, D-0079) ; null = pas de trace d'engorgement. Les seuils
  // sont dans geographie/station.ts (D-0284 P3 et P4).
  sol: { profondeurDm: number; gleyDm: number | null; pseudogleyDm: number | null };
  // penteMinPct : bas de la classe de pente de débusquage (0, 15, 30, 45, 60 ou 100 %).
  // expositionDegres : côté vers lequel descend la pente (0 au nord, 270 à l'ouest) ; null
  // sur un terrain sans pente (D-0291).
  // itineraire : débardage à moins de 200 m, 0 route, 1 piste, 2 à créer, 3 impossible.
  terrain: { portance: number; asperite: number; itineraire?: number; penteMinPct?: number; expositionDegres?: number | null };
}

export interface PaquetDeBassin {
  manifeste: ManifesteDeBassin;
  // expositionsDeg : par maille, comme expositionDegres ; null sur une maille plate.
  relief: { pasM: number; altitudesM: number[][]; expositionsDeg: (number | null)[][] };
  // D-0296, D-0301 : cours d'eau de l'amont vers l'aval, et plans d'eau raccordés au réseau.
  hydrographie: {
    coursDEau: { id: string; points: [number, number][]; longueurM: number }[];
    plansDEau: { id: string; polygone: [number, number][]; coursDEauRaccordes: string[] }[];
  };
  zonage: { type: string; polygone: [number, number][] }[];
  reseau: {
    noeuds: { id: string; x: number; y: number }[];
    troncons: { de: string; a: string; type: string; longueurM: number; tonnageMax: number | null; barriereDeDegel: boolean }[];
    placesDeDepot: string[];
    // Nœuds où s'installent les usines du bassin (scieries d'abord, D-0281 points 6 et 7).
    usines?: string[];
    // Nœuds où un joueur peut poser un dépôt : au bord d'une route publique, en zone
    // d'activité ou agricole (D-0330 P2, U-0170). Le terrain n'y a pas le même prix (D-0333).
    sitesDeDepot?: { noeud: string; terrain: 'agricole' | 'zone_activite' }[];
  };
  cadastre: { id: string; section: string; surfaceM2: number; polygone: [number, number][]; propriete: string }[];
  unites: {
    id: string;
    parcelles: { parcelle: string; surfaceM2: number }[];
    type: string;
    propriete?: string;
    placeDeDepot?: string;
    distanceDebardageM?: number; // de l'unité à sa place de dépôt
    distanceRouteM?: number; // de l'unité à la route la plus proche, chemins et pistes exclus (D-0332)
    relief?: 'plaine' | 'colline' | 'montagne';
    massif?: number; // ensemble de forêts d'un seul tenant (D-0291)
    distanceAuBatiM?: number; // de sa place de dépôt à la zone habitée la plus proche (D-0241 R8)
    voisines?: number[]; // rangs des unités qui la touchent (droits de priorité, D-0163 J1)
    // Pour le feu (D-0232) : ce qui la sépare de chaque voisine, dans le même ordre, si elle
    // borde une route, et son milieu en mètres.
    separations?: ('route' | 'piste' | null)[];
    bordeUneRoute?: boolean;
    centre?: { x: number; y: number };
    depart?: EtatDeDepart;
  }[];
  // archetype : A1 à A4 en forêt privée (D-0080) ; statut : seulement en forêt publique.
  acteurs: { id: string; nom: string; archetype?: string; statut?: 'domaniale' | 'communale' }[];
}

const NOM_DU_MANIFESTE = 'bassin.json (manifeste)';
const FICHIERS: (keyof PaquetDeBassin)[] = ['manifeste', 'relief', 'hydrographie', 'zonage', 'reseau', 'cadastre', 'unites', 'acteurs'];

type Objet = Record<string, unknown>;

function estObjet(valeur: unknown): valeur is Objet {
  return typeof valeur === 'object' && valeur !== null && !Array.isArray(valeur);
}

function nomDuFichier(fichier: keyof PaquetDeBassin): string {
  return fichier === 'manifeste' ? NOM_DU_MANIFESTE : fichier;
}

function sontEntiers(valeurs: unknown[]): boolean {
  return valeurs.every((v) => Number.isSafeInteger(v));
}

function polygoneEnEntiers(polygone: unknown): boolean {
  return Array.isArray(polygone) && polygone.every((point) => Array.isArray(point) && sontEntiers(point));
}

function liste(valeur: unknown): Objet[] | null {
  return Array.isArray(valeur) && valeur.every(estObjet) ? valeur : null;
}

function defautsDuManifeste(m: unknown): string[] {
  if (!estObjet(m)) return [`${NOM_DU_MANIFESTE} : illisible`];
  const defauts: string[] = [];
  if (typeof m.versionDuFormat !== 'string' || m.versionDuFormat === '') defauts.push(`${NOM_DU_MANIFESTE} : version du format absente`);
  if (m.origine === 'generee' && !Number.isSafeInteger(m.graine)) defauts.push(`${NOM_DU_MANIFESTE} : bassin généré sans graine`);
  if (m.origine === 'extraite' && !Array.isArray(m.sources)) defauts.push(`${NOM_DU_MANIFESTE} : bassin extrait sans sources ni millésimes`);
  if (m.origine !== 'generee' && m.origine !== 'extraite') defauts.push(`${NOM_DU_MANIFESTE} : origine inconnue`);
  const e = m.emprise;
  if (!estObjet(e) || !sontEntiers([e.xMin, e.yMin, e.xMax, e.yMax])) defauts.push(`${NOM_DU_MANIFESTE} : emprise absente ou à virgule`);
  return defauts;
}

function defautsDuRelief(r: unknown): string[] {
  if (!estObjet(r) || !Number.isSafeInteger(r.pasM) || !Array.isArray(r.altitudesM)) return ['relief : pas de grille ou altitudes absents'];
  const { expositionsDeg } = r;
  const enDegresEntiers = Array.isArray(expositionsDeg) && expositionsDeg.every((ligne) => Array.isArray(ligne) && sontEntiers(ligne.filter((d) => d !== null)));
  return enDegresEntiers ? [] : ['relief : expositions absentes ou à virgule'];
}

function defautsDeLHydrographie(h: unknown): string[] {
  const coursDEau = estObjet(h) ? liste(h.coursDEau) : null;
  const plansDEau = estObjet(h) ? liste(h.plansDEau) : null;
  if (coursDEau === null || plansDEau === null) return ["hydrographie : cours d'eau ou plans d'eau absents"];
  const defauts: string[] = [];
  if (coursDEau.some((c) => !Number.isSafeInteger(c.longueurM))) defauts.push("hydrographie : longueur de cours d'eau à virgule");
  if (coursDEau.some((c) => !polygoneEnEntiers(c.points)) || plansDEau.some((e) => !polygoneEnEntiers(e.polygone))) defauts.push('hydrographie : coordonnées à virgule');
  const connus = new Set(coursDEau.map((c) => c.id));
  const raccorde = (e: Objet) => Array.isArray(e.coursDEauRaccordes) && e.coursDEauRaccordes.length > 0 && e.coursDEauRaccordes.every((id) => connus.has(id));
  if (!plansDEau.every(raccorde)) defauts.push("hydrographie : plan d'eau sans cours d'eau connu");
  return defauts;
}

function defautsDuZonage(z: unknown): string[] {
  const zones = liste(z);
  if (zones === null) return ['zonage : illisible'];
  return zones.some((zone) => !polygoneEnEntiers(zone.polygone)) ? ['zonage : coordonnées à virgule'] : [];
}

function defautsDuReseau(r: unknown): string[] {
  if (!estObjet(r)) return ['reseau : illisible'];
  const noeuds = liste(r.noeuds);
  const troncons = liste(r.troncons);
  if (noeuds === null || troncons === null || !Array.isArray(r.placesDeDepot)) return ['reseau : nœuds, tronçons ou places de dépôt absents'];
  const defauts: string[] = [];
  if (noeuds.some((n) => !sontEntiers([n.x, n.y]))) defauts.push('reseau : coordonnées de nœud à virgule');
  if (troncons.some((t) => !Number.isSafeInteger(t.longueurM))) defauts.push('reseau : longueur de tronçon à virgule');
  return defauts;
}

function defautsDuCadastre(c: unknown): string[] {
  const parcelles = liste(c);
  if (parcelles === null) return ['cadastre : illisible'];
  const defauts: string[] = [];
  if (parcelles.some((p) => !Number.isSafeInteger(p.surfaceM2))) defauts.push('cadastre : surface à virgule');
  if (parcelles.some((p) => !polygoneEnEntiers(p.polygone))) defauts.push('cadastre : coordonnées à virgule');
  return defauts;
}

function defautsDesUnites(u: unknown): string[] {
  const unites = liste(u);
  if (unites === null) return ['unites : illisible'];
  const couverturesEntieres = unites.every((unite) => {
    const parcelles = liste(unite.parcelles);
    return parcelles !== null && parcelles.every((p) => Number.isSafeInteger(p.surfaceM2));
  });
  const defauts = couverturesEntieres ? [] : ['unites : couverture de parcelle à virgule'];
  if (unites.some((unite) => unite.depart !== undefined && !departEnEntiers(unite.depart))) defauts.push('unites : état de départ illisible ou à virgule');
  return defauts;
}

const TOUT_LE_VOLUME = 10_000; // constante : parts d'essence en dix-millièmes

function departEnEntiers(depart: unknown): boolean {
  if (!estObjet(depart) || !Array.isArray(depart.volumeParClasse) || !sontEntiers(depart.volumeParClasse)) return false;
  if (depart.ageJours !== null && !Number.isSafeInteger(depart.ageJours)) return false;
  if ((depart.traitement === 'irregulier') !== (depart.ageJours === null)) return false;
  const parts = liste(depart.essences)?.map((e) => e.dixMilliemes);
  return parts !== undefined && sontEntiers(parts) && (parts as number[]).reduce((total, part) => total + part, 0) === TOUT_LE_VOLUME;
}

function defautsDesActeurs(a: unknown): string[] {
  return liste(a) === null ? ['acteurs : illisible'] : [];
}

const VERIFICATIONS: Record<keyof PaquetDeBassin, (contenu: unknown) => string[]> = {
  manifeste: defautsDuManifeste,
  relief: defautsDuRelief,
  hydrographie: defautsDeLHydrographie,
  zonage: defautsDuZonage,
  reseau: defautsDuReseau,
  cadastre: defautsDuCadastre,
  unites: defautsDesUnites,
  acteurs: defautsDesActeurs,
};

// Liste des défauts d'un paquet, chacun nommant son fichier ; vide si le paquet est lisible.
export function defauts(paquet: unknown): string[] {
  if (!estObjet(paquet)) return ['paquet de bassin illisible'];
  return FICHIERS.flatMap((fichier) =>
    paquet[fichier] === undefined ? [`${nomDuFichier(fichier)} : fichier manquant`] : VERIFICATIONS[fichier](paquet[fichier]),
  );
}
