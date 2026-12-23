# Remontées ouvertes

Écarts trouvés en construisant (spécification muette, ambiguë ou contradictoire,
test qui paraît faux, contrainte intenable). Le fondateur les porte au projet de
spécification, où elles deviennent des questions du registre (CONSTRUCTION.md, règle 4).

## Ouvertes

### Remontée R-24 : des coupes trop grosses pour les petites scieries, et deux règles de combustibilité
Où : D-0288 (une coupe porte sur toute l'unité), D-0142 (lots indivisibles), D-0293 P1 et P5, D-0241 R1.

**1. Taille des lots.** Les réponses de D-0293 sont branchées et la récolte remonte, sans atteindre la référence. Mesures sur 40 000 ha de forêt, deuxième année :

| Région | Avant D-0293 | Après | Référence |
|---|---|---|---|
| Nouvelle-Aquitaine | 72 000 m³ (50 %) | 103 300 m³ (72 %) | 144 400 |
| Auvergne-Rhône-Alpes | 38 800 m³ (39 %) | 53 900 m³ (54 %) | 100 400 |

Sur un bassin entier (100 000 ha, Nouvelle-Aquitaine), la récolte tient autour de 72 % de la référence pendant quatre ans, puis tombe à 50 % la cinquième année, pendant que les lots invendus passent de 160 à 580.

Constat : l'offre ne manque plus. Au bout de 600 jours, 111 000 m³ attendent un acheteur en Nouvelle-Aquitaine et 89 000 m³ en Auvergne-Rhône-Alpes, pendant que des scieries n'ont plus de bois au parc. La raison est la taille des lots : une coupe porte sur l'unité entière et se vend d'un bloc.

| Coupes possibles au départ (Nouvelle-Aquitaine) | Forêt publique | A3 | A4 | A2 | A1 |
|---|---|---|---|---|---|
| Lot médian | 1 900 m³ | 690 | 550 | 250 | 70 |
| Un lot sur dix dépasse | 5 700 m³ | 3 000 | 2 700 | 1 200 | 340 |
| Plus gros lot | 15 300 m³ | 11 600 | 22 600 | 11 600 | 1 600 |

En forêt publique, 94 % du volume est dans des lots de plus de 1 000 m³. Une petite scierie scie 8 800 m³ par an : un seul gros lot dépasse son besoin annuel et sa trésorerie.

Ce qui est bloqué : le banc B3 (rejouer le passé).

Options vues : a) une coupe porte sur une partie de l'unité, avec une surface ou un volume maximum par lot ; le reste se coupe les années suivantes, et la forêt se renouvelle par morceaux ; b) la coupe reste entière mais se vend en plusieurs lots la même année ; c) plusieurs scieries achètent ensemble, ou un exploitant forestier achète et revend par petits volumes : un métier de plus à modéliser.
Recommandation du développeur : b, avec un volume maximum par lot à donner (la forêt n'a pas besoin d'être découpée, et les petites scieries trouvent des lots à leur taille), non décidée. Si le nombre d'hectares coupés d'un coup te paraît trop grand sur le terrain, c'est a qu'il faut.

**2. Combustibilité.** Deux règles portent ce nom : D-0241 R1 la lit par type de sous-bois (lande, débroussaillage, éclaircie récente), D-0293 P5 par type de peuplement. Rien ne dit comment elles se combinent.

Ce qui est bloqué : le feu dans la partie complète.

Options vues : a) les multiplier ; b) garder seulement celle de D-0293 et lui appliquer les facteurs lande, débroussaillé et éclairci de D-0241. Recommandation du développeur : b, une seule échelle à caler, non décidée.

## Closes

### Remontée R-23 : ce que D-0289 à D-0292 laissent encore ouvert
Close le 2026-12-23 par D-0293 (douze réponses). Règles construites et testées. Branché dans la partie complète : réserve de trésorerie à 3 mois, charges annexes des ETF, chantiers arrêtés en période humide sans desserte. Reste à brancher : prix des sciages, acheteurs d'industrie, feu, besoin d'argent, coupe non exploitée, impôt, dégagement.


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
