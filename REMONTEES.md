# Remontées ouvertes

Écarts trouvés en construisant (spécification muette, ambiguë ou contradictoire,
test qui paraît faux, contrainte intenable). Le fondateur les porte au projet de
spécification, où elles deviennent des questions du registre (CONSTRUCTION.md, règle 4).

## Ouvertes

### Remontée R-13 : valeurs et formes absentes pour l'incendie, le gibier, le vol et l'usure des actifs
Où : D-0232 I1 ter, I3, I4 ; D-0239 G4, G5 ; D-0090 ; D-0234 A2 ; D-0238 V1, V3 ; D-0231 S3. Tests forêt (aleas-et-transition) et marché (etat-actifs-d0232-d0238, regles-sans-test).
Constat : ces règles sont décidées dans leur principe, mais le registre ne donne ni la valeur ni la forme du calcul. « Valeurs non sourcées » est écrit sans valeur. Les coder demanderait d'inventer un chiffre ou une formule.
1. Inflammabilité d'une unité (I1 ter) : l'ordre des classes est donné, pas la valeur de chaque classe, ni l'effet d'un sous-bois de lande, du débroussaillement ou de l'éclaircie.
2. Chance qu'une route, une piste ou une coupure arrête le feu, avec et sans équipement DFCI (I3) : rien.
3. Chance qu'un feu reste de faible intensité, avec et sans préparation (I4) : rien.
4. Coût d'une clôture entre 4 et 10 ha (G4) : le registre donne 4 400 €/ha sous 4 ha et 2 000 €/ha au-delà de 10 ha, mais pas la forme entre les deux.
5. Effet du gibier sur le recrutement en irrégulier (G5) : le principe est donné, pas le facteur par pression.
6. Réussite de la régénération selon la pression et les protections (D-0090) : rien de chiffré, et D-0239 décrit maintenant le gibier par l'abroutissement.
7. Hausse de l'entretien au-delà de la durée d'amortissement (D-0234 A2) : « + `hausse_entretien_vieillesse` par an » peut se lire en hausse simple ou composée.
8. Vol (D-0238) : l'attrait d'une parcelle selon la distance à la route et l'absence du propriétaire (V1), et la chance de vol en bord de route selon la durée et l'éloignement (V3), n'ont pas de forme.
9. Scolytes (S3) : le profil donne 2 %, 7 %, 9 % pour trois ans, mais rien pour la suite, alors qu'une épidémie dure de 6 à 8 ans.
Ce qui est bloqué : 10 tests sur 288 (forêt 5 sur 128, marché 5 sur 160) ; ces aléas dans la partie assemblée. Le reste de D-0227 à D-0239 est construit.
Options vues :
- a) Le registre fixe, pour chaque point, une forme simple avec des PARAMÈTRES « sans source », calés plus tard en partie d'essai ou par le banc B5.
- b) Le registre réutilise des règles déjà décidées là où c'est possible : pour 3, la règle des Corbières confirmée par le fondateur (part détruite = 0,7 × (1 − effet_equipements_dfci × préparation), donc faible intensité = 1 − part détruite) ; pour 5 et 6, la part abroutie de D-0239 G1 (réussite = 1 − part abroutie, 1 pour un plant protégé ; recrutement × (1 − part abroutie)).
Recommandation du développeur, non décidée : b) pour 3, 5 et 6, parce qu'aucun paramètre nouveau n'est nécessaire. a) pour le reste, avec ces formes : 1, une valeur par classe, multipliée par un facteur pour la lande, le débroussaillement et l'éclaircie ; 2, une chance par type de coupure, multipliée par un facteur DFCI, au plus 1 ; 4, une baisse linéaire entre 4 et 10 ha ; 7, une hausse simple (base × (1 + hausse × années au-delà)), qui s'explique mieux au joueur ; 8, une chance proportionnelle à la durée et à l'éloignement, réduite par la surveillance comme en R09-10 ; 9, 9 % par an jusqu'à ce que l'épidémie retombe (S5).
Lectures faites sans remontée, à corriger si elles trahissent l'intention : quand une décision dit « tiré entre » sans donner de loi, chaque valeur a la même chance. Cela concerne la direction du couloir de tempête, le jour de la tempête dans l'hiver, le nombre de camions d'un vol et la part d'un dépassement de contrat.

## Closes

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
