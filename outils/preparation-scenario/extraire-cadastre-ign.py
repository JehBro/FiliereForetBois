"""Tailles réelles des parcelles en forêt et des massifs (D-0229 C2, D-0281 point 3).

Pour chaque région : le département le plus boisé (part de sa surface en forêt fermée,
ouverte ou peupleraie dans la BD Forêt), puis
- les déciles des surfaces des parcelles cadastrales dont le point intérieur est en forêt ;
- les tailles des massifs du masque forestier, à la maille de 50 m du générateur.

Le plan cadastral ne dit pas à qui est une parcelle : les déciles couvrent donc toute la
forêt, publique et privée. Les parcelles publiques, grandes et rares, les déplacent peu.

Usage : python extraire-cadastre-ign.py <dossier de travail> <fichier de sortie>
Télécharge environ 3 Go depuis data.geopf.fr. Dépendances (outil hors ligne, licences
libres) : py7zr, pyogrio, shapely, numpy, rasterio, scipy.
Sources : IGN, BD Forêt V2, Parcellaire Express (PCI), Admin Express (Licence Ouverte).
"""

import json
import os
import re
import sys
import tempfile
import urllib.request

import numpy as np
import py7zr
import pyogrio
import shapely
from rasterio.features import rasterize
from rasterio.transform import from_origin
from scipy.ndimage import label

SITE = "https://data.geopf.fr"
DEPARTEMENTS = {
    "bourgogne_franche_comte": "21 25 39 58 70 71 89 90",
    "grand_est": "08 10 51 52 54 55 57 67 68 88",
    "nouvelle_aquitaine": "16 17 19 23 24 33 40 47 64 79 86 87",
    "auvergne_rhone_alpes": "01 03 07 15 26 38 42 43 63 69 73 74",
    "occitanie": "09 11 12 30 31 32 34 46 48 65 66 81 82",
    "centre_val_de_loire": "18 28 36 37 41 45",
}
PAS_M = 50
M2_PAR_HA = 10_000
MASSIF_MIN_HA = 0.5  # seuil de cartographie de la BD Forêt et surface minimale d'une unité
SEUILS_HA = [5, 25, 100, 1000, 10000]


def telecharger(dossier, ressource, prefixe, departement):
    chemin = os.path.join(dossier, f"{ressource}-{departement}.7z")
    if not os.path.exists(chemin):
        url = f"{SITE}/telechargement/resource/{ressource}?zone=D0{departement}&pagesize=50"
        page = urllib.request.urlopen(url).read().decode()
        titre = sorted(re.findall(rf"<title>({prefixe}[^<]*D0{departement}[^<]*)</title>", page))[-1]
        urllib.request.urlretrieve(f"{SITE}/telechargement/download/{ressource}/{titre}/{titre}.7z", chemin + ".tmp")
        os.rename(chemin + ".tmp", chemin)
    return chemin


def lire_couche(archive, couche, colonnes):
    with tempfile.TemporaryDirectory(dir=os.path.dirname(archive)) as dossier:
        with py7zr.SevenZipFile(archive) as z:
            noms = [n for n in z.getnames() if os.path.basename(n).upper().startswith(couche + ".")]
            z.extract(dossier, targets=noms)
        shp = next(n for n in noms if n.upper().endswith(".SHP"))
        _, _, geometries, valeurs = pyogrio.raw.read(os.path.join(dossier, shp), columns=colonnes)
    return shapely.from_wkb(geometries), valeurs


def foret(dossier, departement):
    """Polygones de forêt fermée (FF), ouverte (FO) et de peupleraie (FP), sans landes."""
    archive = telecharger(dossier, "BDFORET", "BDFORET_2-0", departement)
    polygones, (codes,) = lire_couche(archive, "FORMATION_VEGETALE", ["CODE_TFV"])
    return polygones[np.array([str(c)[:2] in ("FF", "FO", "FP") for c in codes])]


def surfaces_des_departements():
    url = (f"{SITE}/wfs/ows?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&TYPENAMES=ADMINEXPRESS-COG-CARTO.LATEST:departement"
           "&SRSNAME=EPSG:2154&OUTPUTFORMAT=application/json")
    entites = json.load(urllib.request.urlopen(url))["features"]
    return {e["properties"]["code_insee"]: float(shapely.area(shapely.from_geojson(json.dumps(e["geometry"])))) for e in entites}


def mesurer(dossier, departement):
    polygones = foret(dossier, departement)
    x0, _, x1, y1 = shapely.total_bounds(polygones)
    y0 = shapely.total_bounds(polygones)[1]
    forme = (int((y1 - y0) / PAS_M) + 1, int((x1 - x0) / PAS_M) + 1)
    masque = rasterize([(p, 1) for p in polygones], out_shape=forme, transform=from_origin(x0, y1, PAS_M, PAS_M), dtype="uint8")
    numeros, _ = label(masque)
    massifs = np.sort(np.bincount(numeros.ravel())[1:] * PAS_M * PAS_M / M2_PAR_HA)
    massifs = massifs[massifs >= MASSIF_MIN_HA]

    archive = telecharger(dossier, "PARCELLAIRE-EXPRESS", "PARCELLAIRE-EXPRESS", departement)
    parcelles, _ = lire_couche(archive, "PARCELLE", ["IDU"])
    points = shapely.point_on_surface(parcelles)
    arbre = shapely.STRtree(polygones)
    en_foret = np.unique(arbre.query(points, predicate="intersects")[0])
    surfaces = shapely.area(parcelles[en_foret]) / M2_PAR_HA
    return {
        "parcellesEnForet": len(surfaces),
        "decilesHa": [round(float(d), 4) for d in np.percentile(surfaces, range(10, 100, 10))],
        "moyenneHa": round(float(surfaces.mean()), 4),
        "massifs": {
            "nombrePour1000Ha": round(1000 * len(massifs) / float(massifs.sum()), 2),
            "partDeSurfaceSousHa": {str(s): round(float(massifs[massifs < s].sum() / massifs.sum()), 4) for s in SEUILS_HA},
        },
    }


def main():
    dossier, sortie = sys.argv[1:]
    surfaces = surfaces_des_departements()
    regions = {}
    for region, liste in DEPARTEMENTS.items():
        taux = {d: float(shapely.area(foret(dossier, d)).sum()) / surfaces[d] for d in liste.split()}
        departement = max(taux, key=taux.get)
        regions[region] = {"departement": departement, "tauxDeBoisement": round(taux[departement], 3), **mesurer(dossier, departement)}
        print(region, regions[region], flush=True)
    source = "IGN, BD Forêt V2, Parcellaire Express (PCI) et Admin Express, Licence Ouverte"
    with open(sortie, "w", encoding="utf-8") as f:
        json.dump({"source": source, "regions": regions}, f, ensure_ascii=False, indent=1)
        f.write("\n")


if __name__ == "__main__":
    main()
