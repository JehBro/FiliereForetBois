# Remontées ouvertes

Écarts trouvés en construisant (spécification muette, ambiguë ou contradictoire,
test qui paraît faux, contrainte intenable). Le fondateur les porte au projet de
spécification, où elles deviennent des questions du registre (CONSTRUCTION.md, règle 4).

## Ouvertes

### Remontée R-20 : trop d'arbres meurent par rapport au repère national
Où : D-0227 F4, D-0284 P1, `taux_mortalite_fond` ; repères M03-3 et M03-4 de D-0240 ; `noyau/src/foret/module-croissance.ts`.
Constat : la forêt d'un bassin entier tourne maintenant dans l'ordonnanceur. Mesure sur la première année, sans aucune coupe, bassins de 20 000 ha de forêt, moyenne de 8 graines, en m³/ha/an :

| Région | Volume sur pied | Production | Mortalité de fond | Morts au plafond | Mortalité / production |
|---|---|---|---|---|---|
| Bourgogne-Franche-Comté | 232 | 4,53 | 1,87 | 0,69 | 56 % |
| Grand Est | 216 | 4,71 | 1,69 | 0,61 | 49 % |
| Nouvelle-Aquitaine | 176 | 5,48 | 1,13 | 1,21 | 43 % |
| Auvergne-Rhône-Alpes | 240 | 4,51 | 1,84 | 1,03 | 64 % |
| Occitanie | 158 | 2,75 | 1,26 | 0,78 | 74 % |
| Centre-Val de Loire | 192 | 4,05 | 1,33 | 0,69 | 50 % |

   La production moyenne des six (4,3) tient dans la borne de M03-3 (5,26 ±25 %) ; l'Occitanie seule en sort. La mortalité dépasse partout la borne de M03-4 (14 à 24 % de la production, repère national 19 %, soit 1,0 m³/ha/an). Trois causes, mesurées :
   1. la mortalité de fond et celle du plafond s'ajoutent. Les morts au plafond tombent à 0,05 à 0,20 après dix ans ;
   2. l'effet de sécheresse ne joue que dans un sens (D-0227 F4 : une bonne année ne baisse pas la mortalité), ce qui relève la moyenne de 15 à 25 % au-dessus des taux du fichier ;
   3. même sans ces deux effets, les taux du fichier appliqués à ces forêts donnent 0,98 à 1,59 m³/ha/an, soit 18 à 37 % de la production.
Ce qui est bloqué : rien dans la construction. Le repère M03-4 du banc B2 échouerait, donc la version (D-0240 B5), sauf inscription au journal des écarts.
Options vues :
- a) Compter la mort au plafond dans la mortalité de fond de l'année (la plus forte des deux, pas la somme), et recentrer l'effet de sécheresse pour que sa moyenne vaille 1. Le jeu perd moins de bois, les années sèches restent visibles.
- b) Garder les règles et baisser `taux_mortalite_fond` jusqu'à retrouver 19 %. Simple, mais les taux ne sont plus ceux mesurés par l'IGN.
- c) Garder tout et juger M03-4 seulement quand les coupes tournent : une forêt exploitée a moins de peuplements au plafond. L'écart de la cause 3 restera sans doute.
Recommandation du développeur, non décidée : a), puis mesurer de nouveau quand les coupes tournent avant de toucher aux taux.

## Closes

### Remontée R-19 : valeurs qui manquent pour faire tourner une année complète (T9)
Close par D-0285 (2026-12-23, fichier v2026-12-23.16) : exposants mesurés, densité lue sur le plafond du type, effet année par région administrative, tableau des bots dans le fichier, stocks et trésoreries de départ, scieries par taille.

### Remontée R-18 : ce qui manque pour lancer une partie sur l'état de départ réel
Close le 2026-12-23 par D-0284 (plafond propre à l'unité, exposant de fertilité, seuils de sol, exploitabilité par points), construite dans `foret/croissance.ts` et `geographie/station.ts`. Les exposants mesurés sont transmis dans R-19.

### Remontée R-17 : dernières valeurs du bassin par région
Close le 2026-12-23 par D-0283 (une ville pour 25 000 ha, villes et zones d'activité séparées, desserte par relief), construite dans le générateur.

### Remontée R-16 : pas de courbe de production totale pour la peupleraie
Close le 2026-12-23 par D-0282 (production totale égale à la courbe sur pied, option a), prise en compte : le fichier de paramètres porte la courbe.

### Remontée R-15 : valeurs manquantes pour générer le bassin commun
Close le 2026-12-23 par D-0278 à D-0281 (un bassin par région, six régions, 100 000 ha de forêt, relief et occupation par région, cibles de propriété privée abandonnées, loi décroissante des surfaces), construite dans le générateur ; trois valeurs encore absentes ouvrent R-17.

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
