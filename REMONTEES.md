# Remontées ouvertes

Écarts trouvés en construisant (spécification muette, ambiguë ou contradictoire,
test qui paraît faux, contrainte intenable). Le fondateur les porte au projet de
spécification, où elles deviennent des questions du registre (CONSTRUCTION.md, règle 4).

## Ouvertes

### Remontée R-17 : dernières valeurs du bassin par région
Où : D-0197 C5, C8, D-0280, D-0281 ; `outils/preparation-scenario/src/region.ts` (`ReglagesProposes`) ; lot T9.
Constat : le générateur tourne pour les six régions à 100 000 ha de forêt avec les valeurs du fichier v2026-12-23.13. Trois valeurs manquent encore :
1. Le nombre de villes par bassin, et le partage des 70 % « villes et zones d'activité » entre les deux (D-0281 point 2 les donne ensemble). Le nombre de villes fixe aussi le nombre de forêts communales, donc la taille de chacune, et la distance aux clients.
2. Les routes forestières en colline : D-0197 C5 donne la plaine (10 à 15 m/ha) et la montagne (30 à 40 m/ha), rien entre les deux.
3. Les pistes en colline et en montagne : D-0197 C5 ne donne que la plaine (10 m/ha).
Ce qui est bloqué : le bassin définitif de chaque région, donc la partie assemblée (T9). Le reste de l'outil avance avec des valeurs de mesure, jamais livrées dans un bassin du jeu.
Options vues :
- a) Valeurs simples, « sans source » : une ville pour 25 000 ha de territoire (10 à 14 villes par bassin), 70 % de villes et 30 % de zones d'activité ; 20 à 30 m/ha de routes en colline, entre la plaine et la montagne ; 10 m/ha de pistes partout.
- b) Chercher une source : communes et surfaces bâties de l'INSEE ou de l'IGN pour 1, l'inventaire forestier pour 2 et 3 (distance de débardage par placette). Plus juste, mais plus long.
Recommandation du développeur, non décidée : a) pour démarrer T9, puis b) si les bassins paraissent peu crédibles à la carte.

### Remontée R-18 : ce qui manque pour lancer une partie sur l'état de départ réel
Où : D-0042, D-0124, D-0176 (I-0036 §3), D-0188, D-0230 T3, D-0079 (I-0015) ; `outils/preparation-scenario/src/etat-de-depart.ts` ; lot T9.
Constat : l'état de départ de chaque unité se tire maintenant dans les lois IGN de son type et de sa région (âge, volume, diamètres, essences, hauteur, sol, terrain). Quatre points bloquent son usage dans une partie :
1. **Le plafond du volume sur pied tue une partie de la forêt le premier mois.** Le plafond (courbe × `facteur_densite_max`, D-0124) est calé sur le quartile supérieur des placettes : environ un quart des peuplements réels est donc au-dessus par construction. Mesuré sur 4 000 tirages par type et par région : 22 à 32 % des unités régulières dépassent, et 10 à 14 % du bois du bassin mourrait au premier pas mensuel. Pour un bassin de 100 000 ha, c'est de l'ordre de 1,5 à 3,3 millions de m³, contre une récolte d'environ 100 000 à 360 000 m³ par an.
2. **La fertilité n'a pas de formule.** I-0036 décide l'indice (hauteur dominante à âge donné, 1 = médiane du type), pas sa conversion en multiplicateur de croissance. Mesuré sur 33 700 placettes : l'accroissement en volume varie comme l'indice à la puissance 1,1 à 2,4 selon le type (1,6 à 1,9 pour les futaies régulières), avec une forte dispersion (l'indice explique 21 à 47 % des écarts).
3. **Le facteur sol de la tempête n'a pas de seuil.** D-0230 cite les relevés IGN PROF2, PGLEY et PPSEUDO, sans dire à partir de quelle profondeur un sol est « superficiel » ou « engorgé ».
4. **La classe d'exploitabilité n'a pas de seuils** (I-0015 : facile, moyenne, difficile, très difficile, depuis la distance de débardage, la pente, la portance, l'aspérité et l'itinéraire).
Ce qui est bloqué : la partie assemblée (T9) pour 1 et 2 ; la tempête sur un vrai bassin pour 3 ; le coût et le mode d'exploitation par unité pour 4.
Options vues :
- Point 1. a) Plafond propre à l'unité, multiplié par sa fertilité, et au moins égal à son volume de départ : une belle forêt reste belle et meurt peu à peu par la mortalité de fond. b) L'excédent meurt sur plusieurs années au lieu d'un mois : le plafond reste commun, mais les plus beaux peuplements fondent lentement. c) Rogner le volume au tirage : simple, mais on perd les forêts denses que l'inventaire observe.
- Point 2. a) Multiplicateur = indice à la puissance mesurée pour le type. b) Multiplicateur = indice : plus simple, écarts de croissance plus faibles que dans l’inventaire.
- Point 3. a) Superficiel sous 35 cm, engorgé si une trace apparaît avant 50 cm (sans source). b) Chercher une source pédologique.
- Point 4. a) Seuils sans source, à régler ensuite. b) Reprendre la définition de l'IGN, si elle est lisible.
Recommandation du développeur, non décidée : 1a, parce que c'est la seule option qui garde l'état réel voulu par D-0042 ; 2a, parce que la valeur vient de l'inventaire ; 3b et 4b, avec a) en attendant.

## Closes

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
