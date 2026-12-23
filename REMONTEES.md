# Remontées ouvertes

Écarts trouvés en construisant (spécification muette, ambiguë ou contradictoire,
test qui paraît faux, contrainte intenable). Le fondateur les porte au projet de
spécification, où elles deviennent des questions du registre (CONSTRUCTION.md, règle 4).

## Ouvertes

### Remontée R-23 : ce que D-0289 à D-0292 laissent encore ouvert
Où : D-0184 (I-0061 §11), D-0289, D-0290, D-0291, D-0292, fichier v2026-12-23.22.

Constat : les réponses à R-22 sont construites, sauf les points ci-dessous. Mesures sur 40 000 ha de forêt, deux ans, avec les valeurs du jeu.

| Région | Part sciable de la récolte | Réelle | Récolte de la 2e année | Référence |
|---|---|---|---|---|
| Nouvelle-Aquitaine | 43 % | 43 % | 72 000 m³ | 144 400 |
| Auvergne-Rhône-Alpes | 66 % | 70 % | 38 800 m³ | 100 400 |

La part sciable est maintenant juste. La quantité vendue ne l'est pas : c'est le point 1.

Ce qui est bloqué : les points 1 à 4 bloquent le banc B3 ; les autres bloquent chacun leur mécanisme.

**1. Le paiement en quatre fois empêche les scieries d'acheter.** I-0061 §11 leur interdit de dépasser « trésorerie − plancher − engagements ». Depuis D-0290 P9 un achat reste engagé un an au lieu de 45 jours : la caisse est vite réservée en entier, et la récolte tombe à la moitié de la référence. Essai en Nouvelle-Aquitaine, en ne réservant que ce qui est dû bientôt :

| Engagements réservés | Récolte de la 2e année | Part de la référence |
|---|---|---|
| tous (règle actuelle) | 72 000 m³ | 50 % |
| dus dans les 6 mois | 77 000 m³ | 53 % |
| dus dans les 3 mois | 104 000 m³ | 72 % |

Options : a) réserver seulement ce qui est dû dans les 3 mois : une scierie peut alors se tromper et manquer d'argent ; b) garder la règle et donner aux scieries une trésorerie de départ plus forte ; c) compter aussi les ventes de sciages déjà facturées. Recommandation : a et c ensemble, puis remesurer.

**2. Coûts des ETF.** D-0289 P3 ajoute gazole, assurance et transferts de chantier, sans valeur dans le fichier. Il manque les trois montants. Options : a) trois valeurs par type d'équipe ; b) un seul pourcentage du prix du chantier. Recommandation : b, plus simple à caler.

**3. Prix des sciages.** « L'indice suit l'écart offre-demande » ne dit pas de combien, et rien ne range les essences et les choix dans les cinq familles (construction, emballage, menuiserie, extérieur, divers). Options : a) x % de prix pour y % d'écart, avec un maximum par mois ; b) indice tiré seulement des ventes, comme le bois rond. Recommandation : a. Il manque x, y, le maximum et le tableau des familles.

**4. Acheteurs d'industrie et d'énergie.** La capacité et la saison sont données, pas le prix maximum qu'ils acceptent. Sans lui, ils ne peuvent pas faire d'offre et le prix ne bouge pas. Il faut aussi dire ce que devient le bois d'industrie d'un chantier quand ils sont pleins. Options pour ce surplus : a) il attend au bord de la route ; b) il part à un prix plus bas. Recommandation : a.

**5. Feu.** Les poids par mois, la combustibilité par type de peuplement et la chance de base sont annoncés « à proposer » par D-0291, mais absents du fichier.

**6. Besoin d'argent personnel (A1, A2).** La chance est de 2 % par an. Il manque l'effet : combien de temps il dure et à quel point le propriétaire est pressé. Options : a) urgence au maximum jusqu'à la prochaine vente ; b) urgence moyenne pendant un an. Recommandation : a.

**7. Coupe non exploitée après 18 mois.** Rien ne dit ce qui se passe. Options : a) le bois revient au propriétaire et l'argent versé est perdu ; b) pénalité et délai prolongé une fois ; c) alerte sans conséquence. Recommandation : b.

**8. Période humide.** Une unité sans desserte ne peut pas être exploitée en « période humide », jamais définie. Options : a) les mêmes jours que le ralentissement d'hiver ; b) des mois fixes. Recommandation : a.

**9. Impôt sur les sociétés.** Les taux sont là, pas le calcul du bénéfice. Options : a) recettes moins dépenses de l'année ; b) la même chose moins l'amortissement des machines, avec la variation des stocks. Recommandation : b, qui évite de taxer un investissement ou un stock.

**10. Classes de diamètre.** D-0292 dit que la classe 10 va de 5 à 15 cm. `repartition_diametres` et `volume_moyen_arbre` ont été calculés avec 7,5 à 17,5 cm (`outils-analyse/diametres.py`). La forêt de départ et sa croissance ne parlent donc pas tout à fait des mêmes classes. À recalculer côté registre.

**11. Dégagement.** Un propriétaire bot paie-t-il le dégagement (600 €/ha) ou accepte-t-il cinq ans de retard ? Options : a) A3, A4 et forêts publiques le paient, A1 et A2 non ; b) tous. Recommandation : a.

**12. Quatre lectures faites en construisant, à confirmer.** La première échéance tombe trois mois après la vente. Un lot de gré à gré compte aussi trois séances mensuelles avant d'être retiré ; un lot public compte les grandes séances seulement. Le taux de garderie de montagne vaut pour les unités en relief de montagne. Une unité est « impraticable » si un seul des trois critères de D-0284 P4 est vrai.

Recommandation du développeur : trancher d'abord 1 à 4, non décidée.

## Closes

### Remontée R-22 : revue de tout ce qui reste à construire, en un bloc
Close le 2026-12-23 par D-0289 (économie), D-0290 (prix et argent), D-0291 (aléas) et D-0292 (forêt, joueur, écrans). Construit dans la partie complète : tours de camion par jour, rythme des coupes calé sur la récolte de référence, retrait et retour des invendus, desserte, paiement en quatre fois, CVO et frais de garderie, classes de diamètre. Le reste suit ; ce qui manque encore est dans R-23.

### Remontée R-21 : onze réponses pour enchaîner la forêt, les ventes, les chantiers et la scierie (T9)
Close le 2026-12-23 par D-0288 (fichier v2026-12-23.17), construite dans `noyau/src/partie-assemblee/`, sauf l'effet de la desserte sur le coût de débardage (R-22).


### Remontée R-20 : trop d'arbres meurent par rapport au repère national
Close le 2026-12-23 par D-0287 (la plus forte des deux mortalités, pas leur somme ; effet de sécheresse de moyenne 1 ; taux de l'IGN gardés ; M03-4 jugé sur le bassin avec bots et coupes), construite dans `foret/croissance.ts`.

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
