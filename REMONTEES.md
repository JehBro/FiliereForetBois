# Remontées ouvertes

Écarts trouvés en construisant (spécification muette, ambiguë ou contradictoire,
test qui paraît faux, contrainte intenable). Le fondateur les porte au projet de
spécification, où elles deviennent des questions du registre (CONSTRUCTION.md, règle 4).

## Ouvertes

### Remontée R-11 : comment le caractère d'un bot est tiré dans sa plage
Où : D-0184, I-0061 §2 et §16 (`caractere_min`, `caractere_max`) ; module `bots/moule`, tests « caractère et urgence ».
Constat : le caractère est « tiré une fois, à sa création, dans une plage propre à son type », de 0,5 (dur) à 2 (conciliant). La loi du tirage dans cette plage n'est pas dite. Or elle fait la population du marché : 0,5 et 2 sont symétriques autour de 1 en rapport (un dur concède comme un conciliant à l'envers), pas en écart.
Ce qui est bloqué : 2 tests sur 84 du lot T5 ; la création des bots dans le jeu.
Options vues :
- a : uniforme entre min et max : de 0,5 à 2, deux bots sur trois ont un caractère au-dessus de 1, donc le marché penche vers les conciliants (les prix bougent tôt).
- b : uniforme « en rapport » (sur le logarithme) entre min et max : autant de bots durs (sous 1) que de conciliants (au-dessus de 1), marché équilibré.
- c : trois caractères seulement (dur, moyen, conciliant) à parts égales, comme les réglages du joueur absent (§15).
Recommandation du développeur : b, parce qu'un bot « moyen » vaut 1 et que la plage proposée est symétrique autour de 1 en rapport. Non décidée.

### Remontée R-10 : deux précisions sur la dégradation des bois stockés (D-0206)
Où : D-0206 L2 et J1 à J3 ; module `stocks`.
Constat : (1) la vitesse d'un lot est « vitesse × un facteur en cloche (outil de D-0200) », mais l'écart-type de ce facteur n'a ni nom ni valeur : sans lui, tous les lots d'un groupe se dégradent à la même vitesse ; (2) quand un lot a à la fois de la coloration et de la pourriture qui ont franchi un seuil, rien ne dit comment les pertes se combinent.
Ce qui est bloqué : aucun test du registre (ils passent tous, avec une valeur de test pour l'écart-type). Dans le jeu, le code refuse pour l'instant le cas où les deux dégâts déclassent un même lot, et l'écart-type n'existe pas dans le fichier de paramètres.
Options vues :
- (1) a : un PARAMÈTRE `ecart_vitesse_degradation`, par exemple 0,25 « sans source » : environ un lot sur trois s’écarte de plus de 25 % de la vitesse moyenne ; b : le même écart-type que l'effet année (environ 0,08) : des lots presque identiques.
- (2) a : le lot prend la pire des deux qualités : une pourriture forte l'emporte sur une coloration ; b : les pertes s'additionnent (une classe de coloration plus une de pourriture = deux classes), plus punitif ; c : a, mais la coloration ne compte plus une fois la pourriture installée.
Recommandation du développeur : (1) a, avec une valeur à caler en partie test ; (2) a, la plus simple : un acheteur juge le défaut le plus grave. Non décidée.

## Closes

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
