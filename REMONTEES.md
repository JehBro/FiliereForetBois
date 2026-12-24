# Remontées ouvertes

Écarts trouvés en construisant (spécification muette, ambiguë ou contradictoire,
test qui paraît faux, contrainte intenable). Le fondateur les porte au projet de
spécification, où elles deviennent des questions du registre (CONSTRUCTION.md, règle 4).

## Ouvertes

### Remontée R-40 : les échanges avec l'extérieur sont branchés ; un seul bois en profite, et la grande ligne du joueur reste à décrire
Où : D-0320, D-0321, D-0244 P8, `noyau/src/marche/exterieur.ts`, `noyau/src/partie-assemblee/` (`exterieur-du-bassin.ts`, `parc-des-scieries.ts`, `sciage.ts`, `bots.ts`, `marche-du-bois.ts`), banc B6.

Constat, mesures : bots seuls, sept ans, 100 000 ha, deux graines dans chacune des six régions.
1. **Les fermetures sont étalées, mais leur nombre dépend beaucoup du hasard.** Sur 46 scieries de départ : 14 fermées avec la première graine (4,3 % par an), 1 seule avec la seconde (0,3 %). En moyenne 2,3 % par an, sous le repère de 3 à 5 %. Aucune ne ferme avant la quatrième année, et elles ne tombent plus le même jour. Les tirages dépendent de la graine et du rang de la scierie : d'une région à l'autre, ce sont souvent les mêmes qui ferment, donc ces chiffres valent deux essais plutôt que douze.
2. **Les scieries n'achètent dehors qu'un seul bois : le plus beau chêne.** La règle les laisse choisir l'essence et la qualité, et la qualité 1 du chêne pédonculé est de loin celle qui laisse le plus. Elle fait plus de 98 % des volumes achetés dehors ; le reste est un peu de hêtre.
3. **Part du bois scié venue de l'extérieur** (repère affiché de D-0321 P6), première puis seconde graine : Auvergne-Rhône-Alpes 16 et 18 %, Bourgogne-Franche-Comté 17 et 25 %, Occitanie 7,5 et 7,5 %, Grand Est 3 et 6 %, Nouvelle-Aquitaine 3 et 2 %, Centre-Val de Loire 1 et 1 %.
4. **Ce chêne enrichit les petites scieries.** Marge moyenne de la dernière année jugée, par petite scierie, en milliers d'euros :

   | | AURA, graine 1 | AURA, graine 2 | BFC, graine 1 | BFC, graine 2 |
   |---|---|---|---|---|
   | sans achat dehors | 293 | 138 | 421 | 374 |
   | avec D-0321 | 825 | 766 | 986 | 1 639 |
   | avec D-0321 et environ 33 € par m³ de frais en plus | 599 | 687 | non mesuré | 847 |

   En Auvergne-Rhône-Alpes, les achats dehors font aussi passer les fermetures de 7 à 5 et de 1 à 0.
5. **Le prix extérieur est un prix de bois sur pied.** D-0244 P8 le fixe au prix de référence, qui ne compte ni l'abattage ni le débardage. Une scierie qui achète dehors ne paie donc que le bois et le transport, alors qu'elle paie aussi ces travaux dans le bassin. La dernière ligne du tableau montre l'effet approché de travaux payés en plus (simulés par un trajet plus long).
6. **La grande ligne extérieure ne sert presque jamais.** Seconde graine, six régions, sept ans : une trentaine de petits lots repris, une centaine de m³ à scier sur plus de 500 000 vendus. Le vendeur refuse un prix trop bas, et un prix extérieur diminué de 300 km de transport l'est presque toujours.
7. **Les sciages partent, mais rien ne s'emballe** : relevés en fin d'année, les prix restent entre 0,87 et 1,3 fois leur départ. Avec la vente dehors, l'emballage et la construction ne s'effondrent plus (la construction tombait à 0,43 en Occitanie avant ces règles).
8. **Le prix demandé saute à la première date anniversaire.** Au premier jour, une petite scierie vaut au plus son prix neuf, à la portée du joueur partout. Mais dès que sa première année réelle est close, son prix passe à cinq fois cette marge. Dans un essai au navigateur (Auvergne-Rhône-Alpes, jour 479, quatre mois après l'arrivée), les petites scieries se partagent en deux groupes : quatre entre 2,5 et 4 millions d'euros, huit autour de 40 000 à 100 000 €. Dans un autre essai, au jour 636, onze petites scieries sur douze dépassent 850 000 €. Un joueur qui n'achète pas dans sa première année de jeu, soit une journée réelle, ne trouve donc presque plus de scierie à sa portée. Une seule bonne année, gonflée par le chêne du dehors, suffit à fixer ce prix.

Lectures faites pour avancer, à confirmer :
9. **la « marge de départ »** (D-0320 P2) n'est pas définie. J'ai pris ce que la scierie a gagné dans l'année des bots seuls, avant l'arrivée du joueur. Une estimation aux prix du premier jour donnait des marges deux à trois fois trop belles ;
10. l'« anniversaire » est celui de la mise en service de la ligne. Le morceau d'année qui précède le premier anniversaire n'est pas jugé. Le départ d'un dirigeant se tire le même jour ;
11. une scierie n'achète dehors que si son stock passe sous le seuil qui la fait déjà acheter dans le bassin, après avoir cherché dans le bassin, et sans dépasser le prix qu'elle accepterait ici ;
12. le bois du dehors arrive le jour même au parc, par camions pleins. Il se paie au délai du bois rond ;
13. **avec une consigne d'achat, la scierie du joueur n'achète pas dehors** : la consigne vise des bois sur pied du bassin. Sans consigne, elle suit la règle des bots ;
14. la grande ligne extérieure ne reprend que les lots dont tout le bois à scier est résineux, et le vendeur garde son prix de retrait ;
15. une scierie vend ses sciages dehors dès que le prix du bassin passe sous 0,9 fois le prix de départ ; ces volumes ne pèsent plus sur le prix local ;
16. `ecart_marges_passees` (0,5) est provisoire au registre.

À décrire avant de construire **la grande ligne du joueur** (D-0321 P5). Seule la condition est écrite (aucune autre dans le bassin, hors limite de capacité). Manquent :
17. où elle se pose (zone d'activité, terrain du joueur, site d'une scierie fermée), et si le site s'achète à part ;
18. combien de temps durent les travaux, et ce qui se paie quand ;
19. si le joueur peut la posséder en plus d'une petite scierie : aujourd'hui, il n'en possède qu'une ;
20. si la règle qui réserve les résineux à la grande ligne vaut aussi pour lui, dans une région surtout feuillue.

Ce qui est bloqué : l'installation d'une grande ligne par le joueur. Le reste est construit et suit la lettre de D-0321.

Options vues. Points 2 à 4 : a) acheter dehors le mélange d'essences et de qualités du bassin, comme un vrai lot ; b) garder le libre choix, mais plafonner la qualité 1 à sa part dans la forêt ; c) laisser tel quel, et accepter des petites scieries très riches là où le bois manque. Point 5 : d) ajouter au prix extérieur les travaux moyens du bassin ; e) garder. Point 6 : f) laisser cet acheteur, presque inutile ; g) raccourcir sa distance, en faisant de lui une ligne voisine du bassin. Point 8 : i) n'appliquer la valeur de rendement qu'après trois années réelles, comme le jugement de fin de vie ; j) garder dès la première. Point 1 : h) attendre l'effet de a et d avant de toucher aux fermetures.
Recommandation du développeur : a, d, g, h et i, non décidée. Le point a compte le plus : il rend les achats dehors utiles pour tenir, pas pour s'enrichir.

## Closes

### Remontée R-39 : la vie des scieries est branchée ; valeurs à donner et lectures à confirmer
Close le 2026-12-24 par D-0320 et D-0321 (sur-mesure à 4 % de la production de la région, trois années passées tirées au départ, jugement à la date de chaque scierie, trois scieries en Centre-Val de Loire, prix de départ à la valeur comptable, bassin gardé à 100 000 ha, âge des sites, échanges avec un extérieur ; lectures 12 à 19 gardées), construites dans `noyau/src/bots/`, `noyau/src/economie/`, `noyau/src/marche/exterieur.ts` et `noyau/src/partie-assemblee/`. `parametres/complements.json` est supprimé : la surface forestière des régions est au fichier du registre. Mesures et lectures restantes dans R-40.

### Remontée R-38 : les scieries ferment en chaîne, et une vieille scierie ne coûte rien
Close le 2026-12-24 par D-0317, D-0318 et D-0319 (fin de vie jugée sur trois ans, sciages importés, cadence qui suit les prix, achats ralentis et coupes revendues quand le stock monte, valeur des lignes, des bâtiments et du terrain, taille des scieries calée sur la production de la région, salariés par ligne, sur-mesure local ; lectures 6 à 10 gardées), construites dans `noyau/src/bots/`, `noyau/src/economie/`, `noyau/src/marche/` et `noyau/src/partie-assemblee/`. Mesures, valeurs à donner et lectures restantes dans R-39. La diversification des scieries (D-0319 P3) reste pour après janvier.

### Remontée R-37 : posséder une scierie, ce que D-0256, D-0271 et D-0313 laissent ouvert
Close le 2026-12-24 par D-0314, D-0315 et D-0316 (crédit de trésorerie à l'achat, âge des lignes, enchères des biens saisis, aide à la replantation d'office, disparition des petites scieries), construites dans `parc-des-scieries.ts`, `valeur-des-scieries.ts`, `encheres.ts` et `marche-des-forets.ts`. Mesures et lectures restantes dans R-38. Restent à construire : séchoir, tri, boxes, arrosage, tronçonnage, carnet de commandes, changement d'équipements (U-0070), revente (U-0045), livraison de ses propres coupes à sa scierie (U-0155).

### Remontée R-36 : une forêt vaut deux fois le prix publié, et ce que D-0307 à D-0310 laissent ouvert
Close le 2026-12-24 par D-0313 (repère jugé sur la fourchette des prix, estimation nette de replantation et de frais, élasticités constantes de la demande de sciages et de l'offre de coupes, forêt saisie comptée à 70 %, filet de relance), avec D-0311 pour la fiche de prêteur. Construite dans `noyau/src/marche/`, `noyau/src/economie/preteurs.ts` et `noyau/src/partie-assemblee/`. Mesures et lectures restantes dans R-37 ; le réinvestissement des bots intégrés reste à construire.

### Remontée R-35 : retour, journal et finances, ce qui manque au registre
Close le 2026-12-24 par D-0309 (forêt saisie vendue par la banque, reste dû ou surplus ; carbone à 1 t par m³ ; vente signée comptée dans la valeur nette ; lectures 6 à 8 gardées), construite dans `emprunts.ts` et `patrimoine-du-joueur.ts`. Le tableau de sécurisation (D-0165), les pertes évitées (U-0105) et la revente (U-0045) restent à construire.

### Remontée R-34 : lectures faites en appliquant D-0303 et D-0304
Close le 2026-12-24 par D-0307, D-0308 et D-0310 (lectures gardées, taux des investisseurs forestiers, bois sciable par ligne et par qualité, estimation propre sans vente comparable, prix minimum à 70 %). Le réinvestissement des bots intégrés passe dans R-36.

### Remontée R-33 : le bois est trop cher pour les scieries, et la récolte baisse
Close le 2026-12-24 par D-0307 (prix des sciages branché, coupe invendue 10 % moins chère, qualité dans le prix). La récolte est revenue ; le prix des forêts passe dans R-36.

### Remontée R-32 : banc B6, ce qu'il faut pour juger une dérive
Close le 2026-12-23 par D-0305 (seuils repris du banc B2, sinon deux fois l'écart entre graines ; définition d'une faillite ; tables multipliées en bloc), construite dans `noyau/src/bancs/banc-b6.ts` et `outils/banc-b6/`.

### Remontée R-31 : achat de forêt et expertise, lectures faites pour avancer
Close le 2026-12-23 par D-0304 (erreur de 1,5 fois sans expertise, titulaire de la priorité tiré à parts égales, valeur d'avenir, bots acheteurs, annonce retirée après douze mois, scierie qui offre ce qu'elle peut payer), construite dans `noyau/src/partie-assemblee/`. Lectures restantes dans R-34.

### Remontée R-30 : une forêt se vend deux à trois fois moins cher que le bois qui est dessus
Close le 2026-12-23 par D-0303 (sol nu, plus le plus fort entre le bois du jour et sa valeur d'avenir), construite dans `noyau/src/marche/forets.ts`. L'écart avec le prix publié est repris dans R-33.

### Remontée R-29 : quelle distance pour « une piste à portée de treuil » ?
Close le 2026-12-23 par D-0306 (la lecture du code est gardée : un itinéraire de débardage existe selon l'IGN).

### Remontée R-28 : valeurs par défaut des consignes, et ce que règle la vente des bois
Close le 2026-12-23 par D-0299 (délai de vente calculé selon l'essence et la saison, affiché « automatique » avec son nombre de jours ; stock d'hiver de quatre semaines à partir de novembre ; D-0037 l'emporte), construite dans `noyau/src/supply/`.

### Remontée R-27 : objectifs communs de la carte libre, et moment où un objectif est atteint
Close le 2026-12-23 par D-0298 (pas d'objectif commun en janvier, un autre métier est proposé après les quatre ; seuils fixés). Règles et textes construits ; elles serviront quand le joueur pourra agir.

### Remontée R-26 : renforts d'équipes de travaux forestiers, et une échelle retirée encore testée
Close le 2026-12-23 par D-0297, D-0300 et D-0301 (renforts après 14 jours, prix majoré ; une équipe au câble au plus, en montagne ; forêts trop escarpées jamais vendues), construites dans la partie complète. Récolte sur 40 000 ha, en part de la référence, années 1 à 4, une seule graine : Nouvelle-Aquitaine 99, 99, 71 et 64 % ; Auvergne-Rhône-Alpes 106, 106, 102 et 96 %.

### Remontée R-25 : formes des parcelles et du réseau de desserte, choix faits sans spécification
Close le 2026-12-23 par D-0296 et D-0301 (îlots de 7 à 60 ha, cours d'eau tracés avant le relief, plans d'eau sur le réseau, altitude limite de la forêt, calage sur la BD TOPO et le Parcellaire Express). Les règles de contrôle sont écrites (`noyau/src/preparation/formes.ts`) ; le générateur est à refaire en conséquence.

### Remontée R-24 : des coupes trop grosses pour les petites scieries, et deux règles de combustibilité
Close le 2026-12-23 par D-0295. Construit : une coupe se vend en lots égaux de 1 000 m³ au plus, présentés ensemble ; une seule échelle de combustibilité, celle du type de peuplement, multipliée par l'état du sous-bois. Mesure et suite dans R-26.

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
