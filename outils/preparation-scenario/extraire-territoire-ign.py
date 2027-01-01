"""Extrait un vrai territoire pour un scénario (U-0165, D-0196, D-0229, D-0291 point 7).

Le territoire est fait de communes entières, prises de la plus proche à la plus lointaine
autour de la commune de l'événement, jusqu'à la surface de forêt voulue. Le script écrit ce
que l'IGN dit du terrain : relief, forêt, occupation du sol, cours d'eau, routes et limites
des parcelles. Propriétaires, peuplements et usines sont fictifs : src/territoire-reel.ts
les ajoute. Aucun nom ni numéro de parcelle ne sort d'ici.

Usage : python extraire-territoire-ign.py <territoire> <dossier de travail> <fichier de sortie .json.gz>
Télécharge environ 700 Mo depuis data.geopf.fr. Dépendances (outil hors ligne, licences
libres) : numpy, scipy, shapely, rasterio.
Sources : IGN, RGE ALTI, BD Forêt V2, BD TOPO, BD CARTO, Parcellaire Express (PCI), Admin
Express ; ONF, Forêts publiques (Licence Ouverte).

Le pas des grilles doit rester celui des bassins générés (src/bassin-d-essai.ts).
"""

import gzip
import json
import os
import re
import sys
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor

import numpy as np
import shapely
from rasterio.features import rasterize
from rasterio.transform import from_origin
from scipy.ndimage import distance_transform_edt, label
from shapely.geometry import shape

SITE = "https://data.geopf.fr"
WFS = f"{SITE}/wfs/ows?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&SRSNAME=EPSG:2154"
WMS = f"{SITE}/wms-r/wms?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=ELEVATION.ELEVATIONGRIDCOVERAGE.HIGHRES&STYLES=&CRS=EPSG:2154&FORMAT=image/x-bil;bits=32"
ENTITES_PAR_PAGE = 5000
TELECHARGEMENTS_A_LA_FOIS = 6
ESSAIS = 5
# Le catalogue de l'IGN refuse l'en-tête par défaut de Python : l'outil dit son nom.
EN_TETES = {"User-Agent": "preparation-scenario/1.0"}

# Sabres est au milieu des cantons les plus touchés par Klaus (S-0279). Saulcy-sur-Meurthe est au milieu
# des plus grandes forêts d'épicéa et de sapin des Vosges (D-0379). Le feu du 5 août 2025 est parti de Ribaute.
TERRITOIRES = {
    "landes": {"commune": "40246", "foretHa": 100_000},
    "vosges": {"commune": "88445", "foretHa": 100_000},
    "corbieres": {"commune": "11311", "foretHa": 100_000},
}
RAYON_DE_RECHERCHE_M = 60_000

PAS_M = 36
PAS_CADASTRE_M = 9
FINESSE = PAS_M // PAS_CADASTRE_M
MULTIPLE_DE_LA_FENETRE = 8  # comme src/forme.ts
PAS_DU_DECOR_CELLULES = 4  # comme src/territoire.ts
MARGE_DU_DECOR = 0.3
ALTITUDE_MIN_M = -100  # plus bas, le relevé n'a pas de valeur
PART_MAX_DE_TROUS = 0.001
M2_PAR_HA = 10_000
BOSQUET_MIN_HA = 0.5  # D-0188 S2 : plus petit, un bois ne ferait pas une unité de gestion
ECART_DU_TRACE_M = 4  # un tracé simplifié ne s'écarte pas plus de la route relevée

OCCUPATIONS = ["hors_bassin", "agricole", "lande", "urbain", "activite", "foret", "eau"]
AGRICOLE, LANDE, URBAIN, ACTIVITE, FORET, EAU = range(1, 7)
# BD CARTO ; la forêt vient de la BD Forêt et l'eau de la BD TOPO, plus précises.
OCCUPATION_DE_LA_BD_CARTO = {
    "Bâti": URBAIN, "Zone d'activités": ACTIVITE, "Carrière, décharge": ACTIVITE, "Broussailles": LANDE,
    "Rocher, éboulis": LANDE, "Sable, gravier": LANDE, "Marais, tourbière": LANDE, "Marais salant": LANDE, "Prairie": AGRICOLE,
    "Vigne, verger": AGRICOLE, "Forêt": AGRICOLE, "Eau libre": AGRICOLE, "Glacier, névé": LANDE,
}

ROUTES_REVETUES = {"Type autoroutier", "Route à 2 chaussées", "Route à 1 chaussée", "Rond-point", "Bretelle"}
IMPORTANCE_DES_GRANDES_ROUTES = 3
COUCHES = {
    "communes": ("ADMINEXPRESS-COG-CARTO.LATEST:commune", "code_insee"),
    "foret": ("LANDCOVER.FORESTINVENTORY.V2:formation_vegetale", "id"),
    "occupation": ("BDCARTO_V5:occupation_du_sol", "cleabs"),
    "surfaces_d_eau": ("BDTOPO_V3:surface_hydrographique", "cleabs"),
    "cours_d_eau": ("BDTOPO_V3:troncon_hydrographique", "cleabs"),
    "routes": ("BDTOPO_V3:troncon_de_route", "cleabs"),
    "forets_publiques": ("ONF.FORETS_PUBLIQUES:ONF_FORETS_PUBLIQUES", "iidtn_frt"),
    "parcelles": ("CADASTRALPARCELS.PARCELLAIRE_EXPRESS:parcelle", "gid"),
}


def lire(url):
    for essai in range(ESSAIS):
        try:
            return urllib.request.urlopen(urllib.request.Request(url, headers=EN_TETES), timeout=120).read()
        except OSError:
            if essai == ESSAIS - 1:
                raise
            time.sleep(2**essai)


def en_parallele(travail, liste):
    with ThreadPoolExecutor(TELECHARGEMENTS_A_LA_FOIS) as equipe:
        return list(equipe.map(travail, liste))


class Atelier:
    """Dossier de travail : une couche déjà téléchargée pour la même emprise est relue."""

    def __init__(self, dossier):
        self.dossier = dossier
        os.makedirs(dossier, exist_ok=True)

    def couche(self, nom, emprise):
        type_, cle = COUCHES[nom]
        emprise = [round(c) for c in emprise]
        chemin = os.path.join(self.dossier, f"{nom}-{'-'.join(map(str, emprise))}.json")
        if not os.path.exists(chemin):
            requete = f"{WFS}&TYPENAMES={type_}&BBOX={','.join(map(str, emprise))},EPSG:2154"
            nombre = int(re.search(rb'numberMatched="(\d+)"', lire(requete + "&RESULTTYPE=hits")).group(1))
            page = f"{requete}&OUTPUTFORMAT=application/json&SORTBY={cle}&COUNT={ENTITES_PAR_PAGE}&STARTINDEX="
            pages = en_parallele(lambda debut: json.loads(lire(page + str(debut)))["features"], range(0, nombre, ENTITES_PAR_PAGE))
            entites = [e for p in pages for e in p]
            if len({e["properties"][cle] for e in entites}) != nombre:
                raise RuntimeError(f"{nom} : {len(entites)} entités reçues sur {nombre}")
            with open(chemin + ".tmp", "w", encoding="utf-8") as f:
                json.dump(entites, f)
            os.rename(chemin + ".tmp", chemin)
        with open(chemin, encoding="utf-8") as f:
            entites = [e for e in json.load(f) if e["geometry"] is not None]
        return np.array([shape(e["geometry"]) for e in entites]), [e["properties"] for e in entites]


def millesime(ressource):
    """Année de la dernière édition publiée d'une base de l'IGN. Le catalogue tient sur plusieurs pages."""
    adresse = f"{SITE}/telechargement/resource/{ressource}?zone=D040&page="
    premiere = lire(adresse + "1").decode()
    nombre = int(re.search(r'pagecount="(\d+)"', premiere).group(1))
    pages = [premiere]
    for page in range(2, nombre + 1):
        time.sleep(1)  # une requête par seconde au plus
        pages.append(lire(adresse + str(page)).decode())
    return max(int(annee) for page in pages for annee in re.findall(r"_(20\d\d)-\d\d-\d\d", page))


def altitudes(x0, y1, pas, largeur, hauteur):
    """RGE ALTI au centre de chaque maille, tuile par tuile, et les mailles de mer, où il ne dit rien."""
    cote = 1024
    resultat = np.zeros((hauteur, largeur), dtype="float32")

    def tuile(coin):
        i, j = coin
        l, h = min(cote, largeur - i), min(cote, hauteur - j)
        gauche, haut = x0 + i * pas, y1 - j * pas
        contenu = lire(f"{WMS}&BBOX={gauche},{haut - h * pas},{gauche + l * pas},{haut}&WIDTH={l}&HEIGHT={h}")
        resultat[j : j + h, i : i + l] = np.frombuffer(contenu, "<f4").reshape(h, l)

    en_parallele(tuile, [(i, j) for j in range(0, hauteur, cote) for i in range(0, largeur, cote)])
    absentes = resultat < ALTITUDE_MIN_M
    # La mer touche le bord de la carte. Ailleurs, c'est un trou du relevé : il prend l'altitude voisine.
    zones, _ = label(absentes)
    bords = np.concatenate([zones[0], zones[-1], zones[:, 0], zones[:, -1]])
    mer = absentes & np.isin(zones, bords)
    trous = absentes & ~mer
    if trous.mean() > PART_MAX_DE_TROUS:
        raise RuntimeError("altitude absente d'une partie du territoire")
    lignes, colonnes = distance_transform_edt(absentes, return_distances=False, return_indices=True)
    resultat = np.where(trous, resultat[lignes, colonnes], resultat)
    return np.rint(np.where(mer, 0, resultat)).astype(int), mer


def est_en_foret(code):
    """Forêt fermée (coupes et chablis compris), ouverte et peupleraie, comme extraire-cadastre-ign.py."""
    return code[:2] in ("FF", "FO", "FP")


def peindre(couches, transformation, forme):
    """Occupation du sol : la dernière couche peinte l'emporte."""
    grille = np.full(forme, AGRICOLE, dtype="uint8")
    for polygones, valeurs in couches:
        if len(polygones) > 0:
            rasterize(zip(polygones, valeurs), out=grille, transform=transformation)
    return grille


def choisir_les_communes(polygones, proprietes, foret_ha, centre, cible_ha):
    depart = next(k for k, p in enumerate(proprietes) if p["code_insee"] == centre)
    ordre = np.argsort([g.centroid.distance(polygones[depart].centroid) for g in polygones])
    cumul = np.cumsum(foret_ha[ordre])
    return ordre[: int(np.argmin(np.abs(cumul - cible_ha))) + 1]


def en_plages(grille):
    """Suite de paires valeur, longueur : la même écriture que enPlages (src/fond-de-carte.ts)."""
    v = grille.ravel()
    debuts = np.concatenate(([0], np.flatnonzero(v[1:] != v[:-1]) + 1))
    longueurs = np.diff(np.concatenate((debuts, [v.size])))
    return np.stack((v[debuts].astype(int), longueurs), axis=1).ravel().tolist()


class Repere:
    """Mètres entiers depuis le coin nord-ouest de la fenêtre, y vers le sud, comme un bassin généré."""

    def __init__(self, x0, y1):
        self.x0, self.y1 = x0, y1

    def points(self, ligne):
        return [[round(x - self.x0), round(self.y1 - y)] for x, y in shapely.get_coordinates(shapely.simplify(ligne, ECART_DU_TRACE_M))]


def enchainer(lignes, classes):
    """Réunit bout à bout les tronçons de même classe qui ne se touchent qu'à deux."""
    bouts = [tuple(tuple(c) for c in np.round(shapely.get_coordinates(l)[[0, -1]], 1)) for l in lignes]
    au_noeud = {}
    for k, (a, b) in enumerate(bouts):
        au_noeud.setdefault(a, []).append(k)
        au_noeud.setdefault(b, []).append(k)
    carrefour = {n for n, l in au_noeud.items() if len(l) != 2 or classes[l[0]] != classes[l[1]]}
    faites, chaines = set(), []

    def suivre(depart, k):
        coordonnees, noeud = [], depart
        while k not in faites:
            faites.add(k)
            c = shapely.get_coordinates(lignes[k])
            if bouts[k][0] != noeud:
                c = c[::-1]
            noeud = bouts[k][1] if bouts[k][0] == noeud else bouts[k][0]
            coordonnees.append(c if not coordonnees else c[1:])
            if noeud in carrefour:
                break
            k = next((v for v in au_noeud[noeud] if v not in faites), k)
        return shapely.LineString(np.concatenate(coordonnees))

    for noeud in sorted(carrefour):
        for k in au_noeud[noeud]:
            if k not in faites:
                chaines.append((suivre(noeud, k), classes[k]))
    for k in range(len(lignes)):  # boucles sans carrefour
        if k not in faites:
            chaines.append((suivre(bouts[k][0], k), classes[k]))
    return chaines


def classe_de_route(p):
    """0 route revêtue, 1 route empierrée, 2 chemin ; None pour ce qu'un camion ou un engin ne prend pas."""
    if p["fictif"] or p["etat_de_l_objet"] != "En service":
        return None
    if p["nature"] in ROUTES_REVETUES:
        return 0
    return {"Route empierrée": 1, "Chemin": 2}.get(p["nature"])


def parcelles_en_foret(polygones, foret, transformation, forme):
    """Numéro de parcelle de chaque cellule boisée. L'emprise des chemins, qui n'est pas
    cadastrée, va à la parcelle la plus proche : une limite passe au milieu du chemin."""
    numeros = rasterize(((g, k + 1) for k, g in enumerate(polygones)), out_shape=forme, transform=transformation, dtype="int32")
    proches = distance_transform_edt(numeros == 0, return_distances=False, return_indices=True)
    numeros = numeros[proches[0], proches[1]]
    numeros[~np.repeat(np.repeat(foret, FINESSE, axis=0), FINESSE, axis=1)] = 0
    _, renumerotes = np.unique(numeros, return_inverse=True)  # 0 reste 0
    return renumerotes.reshape(forme)


def sans_bosquets(occupation):
    numeros, _ = label(occupation == FORET)
    tailles = np.bincount(numeros.ravel()) * PAS_M * PAS_M / M2_PAR_HA
    occupation[(tailles[numeros] < BOSQUET_MIN_HA) & (numeros > 0)] = AGRICOLE


def main():
    nom, dossier, sortie = sys.argv[1:]
    territoire, atelier = TERRITOIRES[nom], Atelier(dossier)
    code = territoire["commune"]
    ou = f"{WFS}&TYPENAMES={COUCHES['communes'][0]}&OUTPUTFORMAT=application/json&CQL_FILTER=code_insee='{code}'"
    milieu = shape(json.loads(lire(ou))["features"][0]["geometry"]).centroid
    r = RAYON_DE_RECHERCHE_M
    alentours = (milieu.x - r, milieu.y - r, milieu.x + r, milieu.y + r)
    communes, proprietes = atelier.couche("communes", alentours)
    bois, codes = atelier.couche("foret", alentours)
    landes = bois[[p["code_tfv"].startswith("LA") for p in codes]]
    bois = bois[[est_en_foret(p["code_tfv"]) for p in codes]]

    # Communes retenues, sur une grille provisoire.
    cote = 2 * r // PAS_M
    t = from_origin(milieu.x - r, milieu.y + r, PAS_M, PAS_M)
    est_bois = rasterize(((g, 1) for g in bois), out_shape=(cote, cote), transform=t, dtype="uint8")
    commune = rasterize(((g, k + 1) for k, g in enumerate(communes)), out_shape=(cote, cote), transform=t, dtype="int32")
    foret_ha = np.bincount(commune.ravel(), weights=est_bois.ravel(), minlength=len(communes) + 1)[1:] * PAS_M * PAS_M / M2_PAR_HA
    choisies = choisir_les_communes(communes, proprietes, foret_ha, code, territoire["foretHa"])
    contour = shapely.union_all(communes[choisies])
    if contour.geom_type != "Polygon":
        raise RuntimeError("les communes retenues ne se touchent pas toutes")
    print("communes :", ", ".join(proprietes[k]["nom_officiel"] for k in choisies))

    # Fenêtre carrée autour du territoire, puis marge du décor.
    xmin, ymin, xmax, ymax = contour.bounds
    multiple = MULTIPLE_DE_LA_FENETRE * PAS_M
    cellules = int(np.ceil(max(xmax - xmin, ymax - ymin) / multiple) + 1) * MULTIPLE_DE_LA_FENETRE
    x0 = round((xmin + xmax - cellules * PAS_M) / 2)
    y1 = round((ymin + ymax + cellules * PAS_M) / 2)
    marge = int(np.ceil(cellules * MARGE_DU_DECOR / MULTIPLE_DE_LA_FENETRE)) * MULTIPLE_DE_LA_FENETRE
    if max(abs(x0 - milieu.x), abs(y1 - milieu.y)) + marge * PAS_M > r:
        raise RuntimeError("le décor sort de la zone de recherche")
    fenetre = (x0, y1 - cellules * PAS_M, x0 + cellules * PAS_M, y1)
    m = marge * PAS_M
    avec_marge = (fenetre[0] - m, fenetre[1] - m, fenetre[2] + m, fenetre[3] + m)

    sols, natures = atelier.couche("occupation", avec_marge)
    eaux, proprietes_des_eaux = atelier.couche("surfaces_d_eau", avec_marge)
    eaux = eaux[[p["persistance"] == "Permanent" for p in proprietes_des_eaux]]
    couches = [
        (sols, [OCCUPATION_DE_LA_BD_CARTO[p["nature"]] for p in natures]),
        (landes, [LANDE] * len(landes)),
        (bois, [FORET] * len(bois)),
        (eaux, [EAU] * len(eaux)),
    ]
    # Bâti et zones d'activité par-dessus les landes, jamais par-dessus la forêt.
    en_dur = [k for k, p in enumerate(natures) if OCCUPATION_DE_LA_BD_CARTO[p["nature"]] in (URBAIN, ACTIVITE)]
    couches.insert(2, (sols[en_dur], [OCCUPATION_DE_LA_BD_CARTO[natures[k]["nature"]] for k in en_dur]))

    transformation = from_origin(x0, y1, PAS_M, PAS_M)
    occupation = peindre(couches, transformation, (cellules, cellules))
    dedans = rasterize([(contour, 1)], out_shape=(cellules, cellules), transform=transformation, dtype="uint8") == 1
    occupation[~dedans] = 0
    sans_bosquets(occupation)
    pas_decor = PAS_M * PAS_DU_DECOR_CELLULES
    cote_decor = (cellules + 2 * marge) // PAS_DU_DECOR_CELLULES
    decor = peindre(couches, from_origin(x0 - m, y1 + m, pas_decor, pas_decor), (cote_decor, cote_decor))
    relief, mer = altitudes(x0, y1, PAS_M, cellules, cellules)
    if (mer & dedans).any():
        raise RuntimeError("la mer entre dans le territoire")
    relief_du_decor, mer_du_decor = altitudes(x0 - m, y1 + m, pas_decor, cote_decor, cote_decor)
    decor[mer_du_decor] = EAU

    repere = Repere(x0, y1)
    shapely.prepare(contour)
    lignes_d_eau, p_eau = atelier.couche("cours_d_eau", fenetre)
    gardes = [k for k, p in enumerate(p_eau) if p["persistance"] == "Permanent" and p["etat_de_l_objet"] == "En service" and contour.contains(lignes_d_eau[k].interpolate(0.5, normalized=True))]
    biefs = enchainer(lignes_d_eau[gardes], [int(p_eau[k]["numero_d_ordre"] or 1) for k in gardes])

    routes, p_routes = atelier.couche("routes", fenetre)
    gardees = [k for k, p in enumerate(p_routes) if classe_de_route(p) is not None and contour.contains(routes[k].interpolate(0.5, normalized=True))]
    grande = lambda p: classe_de_route(p) == 0 and int(p["importance"]) <= IMPORTANCE_DES_GRANDES_ROUTES
    traces = enchainer(routes[gardees], [(classe_de_route(p_routes[k]), grande(p_routes[k])) for k in gardees])

    parcelles, _ = atelier.couche("parcelles", fenetre)
    parcelles = parcelles[shapely.intersects(contour, parcelles)]
    fines = cellules * FINESSE
    cadastre = parcelles_en_foret(parcelles, occupation == FORET, from_origin(x0, y1, PAS_CADASTRE_M, PAS_CADASTRE_M), (fines, fines))

    # D-0371 P5 : la part de la forêt publique est celle du territoire.
    publiques, p_publiques = atelier.couche("forets_publiques", fenetre)
    statuts = rasterize([(g, 1 if p["cdom_frt"] == "OUI" else 2) for g, p in zip(publiques, p_publiques)], out_shape=(cellules, cellules), transform=transformation, dtype="uint8")
    en_foret = occupation == FORET
    parts_publiques = {statut: round(float((statuts[en_foret] == k).mean()), 4) for k, statut in ((1, "domaniale"), (2, "communale"))}

    annee_topo = millesime("BDTOPO")
    resultat = {
        "nom": nom,
        "source": "IGN, RGE ALTI, BD Forêt V2, BD TOPO, BD CARTO, Parcellaire Express (PCI) et Admin Express, ONF, Forêts publiques, Licence Ouverte",
        "sources": [
            {"couche": "RGE ALTI", "millesime": time.gmtime().tm_year},
            {"couche": "BD Forêt V2", "millesime": millesime("BDFORET")},
            {"couche": "BD TOPO", "millesime": annee_topo},
            {"couche": "BD CARTO", "millesime": annee_topo},
            {"couche": "Parcellaire Express (PCI)", "millesime": millesime("PARCELLAIRE-EXPRESS")},
            {"couche": "Forêts publiques (ONF)", "millesime": time.gmtime().tm_year},
        ],
        "communes": sorted(proprietes[k]["nom_officiel"] for k in choisies),
        "coinNordOuestLambert93": [x0, y1],
        "pasM": PAS_M,
        "pasCadastreM": PAS_CADASTRE_M,
        "cellules": cellules,
        "partsPubliques": parts_publiques,
        "margeCellules": marge,
        "pasDuDecorCellules": PAS_DU_DECOR_CELLULES,
        "occupations": OCCUPATIONS,
        "altitudesM": relief.ravel().tolist(),
        "altitudesDuDecorM": relief_du_decor.ravel().tolist(),
        "occupation": en_plages(occupation),
        "occupationDuDecor": en_plages(decor),
        "parcelles": en_plages(cadastre),
        "coursDEau": [{"ordre": ordre, "points": repere.points(l)} for l, ordre in biefs],
        "routes": [{"classe": classe, "grande": grande, "longueurM": max(1, round(l.length)), "points": repere.points(l)} for l, (classe, grande) in traces],
    }
    with gzip.open(sortie, "wt", encoding="utf-8") as f:
        json.dump(resultat, f, ensure_ascii=False, separators=(",", ":"))
    foret = (occupation == FORET).sum() * PAS_M * PAS_M / M2_PAR_HA
    print(f"{foret:.0f} ha de forêt sur {dedans.sum() * PAS_M * PAS_M / M2_PAR_HA:.0f} ha, {cadastre.max()} parcelles en forêt, {len(traces)} routes et chemins, {len(biefs)} biefs, forêt publique {parts_publiques}")


if __name__ == "__main__":
    main()
