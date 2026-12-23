# Remontées ouvertes

Écarts trouvés en construisant (spécification muette, ambiguë ou contradictoire,
test qui paraît faux, contrainte intenable). Le fondateur les porte au projet de
spécification, où elles deviennent des questions du registre (CONSTRUCTION.md, règle 4).

## Ouvertes

### Remontée R-15 : valeurs manquantes pour générer le bassin commun
Où : D-0137, D-0190, D-0197 (C2, C4, C6), D-0229 C2, D-0249 P2, R02-03, R02-06 ; outil `preparation_scenario` (A-0002, A-0007 C1) ; lot T9 (partie assemblée).
Constat : le fichier de paramètres v2026-12-23.5 se dit complet, mais il manque de quoi générer le bassin commun. Le générateur peut être construit, mais sans ces valeurs il ne peut produire aucun bassin réel :
1. La taille du bassin : surface totale ou emprise. R02-03 et R02-06 en font un PARAMÈTRE, sans valeur. Elle fixe aussi le coût de calcul d'une journée.
2. Les parts du relief : plaine, colline, montagne (D-0197 C4, « parts PARAMÈTRES »).
3. La répartition du reste du territoire : villes, zones d'activité, eau, landes (D-0197 C2, « par PARAMÈTRES »).
4. La distribution des tailles de massifs (D-0197 C6, « PARAMÈTRE »).
5. Le cadastre de référence pour les déciles des surfaces (D-0229 C2, « cadastre réel des régions du bassin »). Le bassin commun est fictif et tiré de plusieurs zones (D-0039) : on ne sait pas quelles régions prendre.
6. Les zones et la fenêtre de campagnes IGN dont on tire les placettes du bassin commun (D-0039 : « plusieurs zones choisies pour couvrir les 6 types »).
7. Le nombre d'usines et d'acteurs du bassin : scieries des bots (D-0249 P2 dit « de la région », sans dire laquelle), papeteries, chaufferies, dépôts de départ, propriétaires bots, ETF, transporteurs.
8. Les cibles déjà décidées n'ont pas de nom dans le fichier : part de forêt 33,7 %, part agricole 48,5 %, propriété 9/16/18/57 %, desserte (D-0197 C1, C2, C3, C5), tolérances de B5 (D-0219 G1 à G5). Je peux les recopier depuis les décisions, mais la règle veut qu'elles vivent dans le fichier.
9. Deux cibles de B5 se contredisent avec les archétypes, mesuré sur le générateur (test « banc B5 sur un bassin d'essai ») :
   - PSG : D-0080 met 50 % de la forêt privée en A3 et A4 (25 ha et plus, 86 ha en moyenne selon D-0188 S3), et D-0198 K5 rend le PSG obligatoire dès 20 ha. Au moins 37,5 % de toute la forêt est donc sous PSG, contre 18 % visés par D-0197 C3. Le générateur obtient 49 à 52 % du privé sous PSG.
   - Petits propriétaires : D-0240 B8 vise 91 % ± 3 points de propriétaires privés sous 4 ha. Avec 15 % du privé en A1 (D-0080), il faudrait des A1 de 0,7 ha en moyenne, au bas de leur fourchette de 0,5 à 4 ha. Le générateur obtient 72 à 73 % avec un tirage uniforme dans la fourchette. La loi de tirage dans la fourchette n'est d'ailleurs pas décidée.
Ce qui est bloqué : le bassin commun, donc la partie assemblée (T9), le banc B2 complet, les parties réelles des bancs B3 et B4, et l'état de départ de toute partie publique. Le générateur lui-même avance avec des valeurs de test dans mes propres tests, jamais dans le jeu.
Options vues :
- a) Le registre fixe chacune de ces valeurs, au besoin « sans source ».
- b) Le registre choisit une région de référence pour les statistiques (pas pour la carte : D-0039 tient, le bassin n'imite aucun lieu) et en tire 2 à 5 et 7, sourcés d'un coup (relief, occupation du sol, cadastre, scieries Agreste). Il fixe à part la taille (1), les placettes (6) et nomme les cibles (8). Pour 9 : soit les 18 % de PSG comptent ce qui est réellement géré (et non les obligations), soit les parts des archétypes ou le seuil changent ; soit la cible de 91 % porte sur les propriétaires de tout le pays et B5 la remplace par celle que donnent les archétypes.
Recommandation du développeur, non décidée : b), parce qu'elle donne des valeurs sourcées et cohérentes entre elles en une seule décision. Pour 1, je propose de partir d'environ 20 000 ha de forêt (60 000 ha de territoire à 33,7 %), puis de mesurer le coût d'un jour de calcul au banc B2 avant de figer. Pour 6, je propose la même fenêtre que les analyses du registre (campagnes 2014 et suivantes, toute la France), déjà utilisée pour les lois de croissance. Pour 9, je recommande de garder les archétypes (ils pilotent le comportement des bots) et d'ajuster les deux cibles de B5 à ce qu'ils donnent, avec une loi de tirage des surfaces décroissante dans chaque fourchette, comme la réalité (beaucoup de très petites).

### Remontée R-16 : pas de courbe de production totale pour la peupleraie
Où : R03-05, D-0110, D-0095 (septième type), paramètre `courbe_production_totale` ; modules `croissance` et projection du volume (D-0265).
Constat : la croissance par âge fait avancer la production totale P(t) (R03-06). Le fichier de paramètres 2026-12-23.9 donne cette courbe pour cinq types ; pour la peupleraie, le CADRAGE dit « non calée (trop peu de placettes revisitées) ». Sans elle, une peupleraie ne peut ni pousser ni être projetée : le code refuse, avec un message, au lieu d'inventer une courbe.
Ce qui est bloqué : la croissance des peupleraies dans une partie, et la courbe de volume de leur panneau.
Options vues :
- a) Production totale égale à la courbe sur pied, comme pour le taillis (R03-05). Une peupleraie non éclaircie suit alors la courbe IGN jusqu'à la récolte ; une éclaircie serait une perte sèche.
- b) Une courbe de production propre au peuplier, tirée d'une source à trouver. Plus juste si on éclaircit, mais il faut la source.
Recommandation du développeur, non décidée : a), parce que l'itinéraire décidé est unique et sans éclaircie (plantation à grand écartement, entretien, récolte vers 20 à 25 ans, D-0095).

## Closes

### Remontée R-14 : quatre réglages du serveur absents du fichier de paramètres
Close le 2026-12-23 par D-0250 (session 30 jours, 5 liens par heure, blocage 1 h, effacement 7 jours ; part détruite sans préparation et facteur de la régénération naturelle nommés dans le fichier), construite.

### Remontée R-13 : valeurs et formes absentes pour l'incendie, le gibier, le vol et l'usure des actifs
Close le 2026-12-23 par D-0241 (R1 à R10, recommandation du développeur reprise ; clôture par paliers du barème S-0304 au lieu d'une baisse linéaire), construite : forêt 136/136, marché 173/173.

### Remontée R-12 : de combien la mémoire de relation fait-elle monter le prix d'un transporteur ?
Close le 2026-12-22 par D-0222 (urgence × 1 / (1 + annulations retenues × `effet_annulation`), 0,25), construite ; la même règle sert à la file des chantiers des ETF (D-0235 E3).

### Remontée R-11 : comment le caractère d'un bot est tiré dans sa plage
Close le 2026-12-22 par D-0208 N3 (uniforme sur le logarithme entre `caractere_min` et `caractere_max`), construite.

### Remontée R-10 : deux précisions sur la dégradation des bois stockés (D-0206)
Close le 2026-12-22 par D-0208 N1 (PARAMÈTRE `ecart_vitesse_degradation`, 0,25 sans source) et N2 (la pire des deux classes), construite.

### Remontée R-9 : indice des prix, plafond de dépense et cas limites du marché
Close le 2026-12-22 par D-0207 (indice pondéré par le volume, plafond dans l'ordre du catalogue, offre égale au prix de retrait refusée, bords comptés), construite.

### Remontée R-8 : dégradation des bois stockés
Close le 2026-12-22 par D-0206 (coloration et pourriture, cinq groupes, apparition au hasard, vitesse propre au lot, seuils, arrosage en amont du parc), construite ; deux précisions ouvrent R-10.

### Remontée R-7 : loi de tirage de deux aléas de la récolte
Close le 2026-12-22 par D-0205 (durée d'hiver uniforme, erreur d'estimation en cloche), construite.


### Remontée R-6 : calcul du diamètre moyen pour les éclaircies
Close le 2026-12-20 par D-0203 : le diamètre moyen ne sert plus de coupure ; chaque type vise un rapport Ve/V, construit.

### Remontée R-2 : forme du facteur de densité
Close le 2026-12-20 par D-0199 (droites entre les points), construite.

### Remontée R-3 : loi de tirage de l'effet année
Close le 2026-12-20 par D-0200 (somme de 12 tirages uniformes, bornée à 6 écarts-types), construite.

### Remontée R-4 : croissance mensuelle de la futaie irrégulière
Close le 2026-12-20 par D-0201 (chaque mois, classe de capital relue, gains composés), construite.

### Remontée R-5 : éclaircie par le haut
Close le 2026-12-20 par D-0202 (quatre types d'éclaircie). Le calcul du diamètre moyen dont dépendent trois d'entre eux ouvre R-6.


### Remontée R-1 : architecture et tests absents du registre
Ouverte et close le 2026-12-20. Les dossiers `architecture/` et `tests/` du
registre n'avaient pas été poussés ; le fondateur les a poussés le jour même.
