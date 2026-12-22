# Remontées ouvertes

Écarts trouvés en construisant (spécification muette, ambiguë ou contradictoire,
test qui paraît faux, contrainte intenable). Le fondateur les porte au projet de
spécification, où elles deviennent des questions du registre (CONSTRUCTION.md, règle 4).

## Ouvertes

### Remontée R-7 : loi de tirage de deux aléas de la récolte
Où : D-0012 et R04-10 (`loi_duree_hiver`), D-0176 et R04-14 (`erreur_estimation`) ; tests `exploitation.test.ts` du lot T3.
Constat : D-0012 nomme une « loi de la durée » du ralentissement d'hiver (repère : de 2 semaines à 2 ou 3 mois) sans dire sa forme. D-0176 donne l'écart-type de l'erreur d'estimation sur pied (10 %, ou 3 à 5 % avec un professionnel) sans dire sa loi. Les tests vérifient seulement les bornes et l'écart-type. Choisir la forme, c'est choisir ce que le joueur subit.
Ce qui est bloqué : 6 tests (durée de l'hiver, annonce d'un lot sur pied). Le reste de C2 n'en dépend pas : le facteur de capacité d'hiver est construit.
Options vues :
- Durée de l'hiver : (a) uniforme en jours entiers entre les bornes : un hiver de 2 semaines est aussi probable qu'un hiver de 3 mois ; (b) somme de 12 tirages comme l'effet année (D-0200), centrée au milieu des bornes : les hivers moyens dominent, les extrêmes sont rares.
- Erreur d'estimation : (a) somme de 12 tirages (D-0200), proche d'une loi normale, bornée à 6 écarts-types (±60 % à 10 %) : rares grosses surprises à la réception ; (b) uniforme de même écart-type, bornée à ±17 % : jamais de grosse surprise.
Recommandation du développeur : durée (a), car le registre ne donne qu'une fourchette ; erreur (a), car « écart-type » évoque une loi normale et l'outil existe déjà. Non décidée.

### Remontée R-8 : dégradation des bois stockés
Où : D-0103, D-0104, D-0105 (`perte_apres_delai`, `risque_attaque`, dépôt sec ou arrosé) ; tests `stocks.test.ts` du lot T3.
Constat : le délai sans perte par classe et saison est décidé. Ne le sont pas : (1) le rythme du déclassement une fois le délai passé (`perte_apres_delai` est nommé sans forme ; le contrat de test propose une classe perdue tous les N jours) ; (2) l'effet d'une attaque (une classe de moins, ou rebut direct) ; (3) pour le dépôt arrosé, à partir de quand courent les « environ 4 ans » de suspension, et ce qui se passe après ; (4) si le dépôt sec suit la règle du bord de route ; (5) si les bois se dégradent aussi en camion et au parc à grumes.
Ce qui est bloqué : 11 tests sur 14 des stocks (le déplacement d'un lot est construit). Le banc d'absence (M05-5) en dépendra.
Options vues :
- (1) a : une classe perdue tous les `perte_apres_delai` jours (Q1, Q2, Q3, rebut) ; b : perte de valeur continue sans changer de classe, ce qui s'écarte du « déclassement » de D-0103.
- (2) a : une classe de moins, avec un tirage par jour à `risque_attaque`[classe] ; b : rebut direct, plus punitif.
- (3) a : l'horloge de dégradation du lot s'arrête tant qu'il est au dépôt arrosé, dans la limite de la durée de suspension, puis reprend où elle en était ; b : la suspension se compte depuis l'abattage.
- (4) a : même règle que le bord de route ; b : délais propres au dépôt sec (paramètres de plus).
- (5) a : le bois abattu se dégrade partout sauf au dépôt arrosé, parc compris, ce qui donne une raison de faire tourner le parc ; b : seulement en bord de route et au dépôt.
Recommandation du développeur : 1a, 2a, 3a, 4a, 5a, la version la plus simple compatible avec D-0103 à D-0105. Non décidée.


### Remontée R-9 : indice des prix, plafond de dépense et cas limites du marché
Où : D-0182 (indice), D-0144 et I-0043 (plafond de dépense en séance), D-0063 (valeur des actifs), D-0143 (prix de retrait), R09-01 (délai de reconstitution) ; tests `negociation.test.ts` et `seances.test.ts` du lot T4. Le LISEZMOI des tests les liste lui-même comme non décidés.
Constat : (1) l'indice est « tiré des transactions récentes » sans formule : moyenne simple ou pondérée par le volume, ni longueur de fenêtre ; (2) quand le plafond de dépense d'un acheteur ne couvre pas tous les lots qu'il gagnerait, rien ne dit lequel il perd ; (3) quatre cas limites sans règle : offre égale au prix de retrait, transaction pile au bord de la fenêtre (indice et valeur des actifs), contrôle le jour même de la fin du délai de reconstitution.
Ce qui est bloqué : 8 tests (6 de l'indice, 2 du plafond). Les cas limites ne bloquent aucun test : le code refuse ces cas avec un message qui renvoie à R-9.
Options vues :
- (1) a : moyenne pondérée par le volume : un gros lot pèse plus qu'un petit, comme les indices publiés ; b : moyenne simple : un petit lot vendu cher fait autant bouger l'indice qu'un gros.
- (2) a : les lots se dépouillent dans l'ordre de la séance, et l'acheteur perd ceux qui arrivent après l'épuisement de son plafond ; b : l'acheteur garde d'abord les lots où son offre est la plus haute ; c : l'acheteur garde d'abord les lots où il devance le plus le deuxième.
- (3) a : offre égale au prix de retrait acceptée ; transaction au bord : comptée ; jour de fin du délai : encore dans les temps. b : l'inverse.
Recommandation du développeur : (1) a, plus difficile à manipuler par un joueur qui vend un petit lot à lui-même par un tiers ; (2) a, la règle de dépouillement d'une vraie séance, lot après lot ; (3) a, la lecture courante de « au-dessus du prix de retrait » est discutable, mais « dans les 5 ans » et « les 365 derniers jours » incluent le bord. Non décidée.

## Closes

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
