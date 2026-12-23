# Remontées ouvertes

Écarts trouvés en construisant (spécification muette, ambiguë ou contradictoire,
test qui paraît faux, contrainte intenable). Le fondateur les porte au projet de
spécification, où elles deviennent des questions du registre (CONSTRUCTION.md, règle 4).

## Ouvertes

### Remontée R-14 : quatre réglages du serveur absents du fichier de paramètres
Où : U-0006 (`duree_session`), U-0017 (`limite_liens_par_heure`, `duree_blocage`), U-0014 (`delai_effacement`) ; MANQUANTS.md dit le recensement complet depuis la version 2026-12-23.4.
Constat : ces quatre noms sont dans les stories, pas dans le fichier. Le serveur les lit au démarrage d'une connexion : avec le fichier actuel, aucun compte ne peut s'ouvrir (test serveur « les comptes ne démarrent pas »). Le code n'invente pas de valeur.
Ce qui est bloqué : la mise en ligne des comptes (C5). Rien d'autre.
Options vues :
- a) Le registre ajoute ces quatre valeurs au fichier, même « sans source ». Le serveur démarre sans changement de code.
- b) Le registre les déclare réglages techniques hors du fichier, laissés au développeur. Le code les fixe lui-même et le dit.
Recommandation du développeur, non décidée : a), parce que la durée de session et le délai d'effacement touchent le joueur (rester connecté, droit à l'effacement) et ne sont pas de purs réglages techniques.
À noter sans remontée : deux valeurs décidées n'ont pas de nom dans le fichier et sont passées à part, avec leur décision. La part détruite sans préparation, 0,7, vient du scénario des Corbières (D-0217 C3) et D-0241 R3 l'étend à tous les feux. Le facteur 0,5 de la régénération naturelle vient de D-0239 G1. Si le registre veut qu'elles vivent dans le fichier, il suffit de leur donner un nom.

## Closes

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
