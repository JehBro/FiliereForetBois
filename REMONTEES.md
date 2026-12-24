# Remontées ouvertes

Écarts trouvés en construisant (spécification muette, ambiguë ou contradictoire,
test qui paraît faux, contrainte intenable). Le fondateur les porte au projet de
spécification, où elles deviennent des questions du registre (CONSTRUCTION.md, règle 4).

## Ouvertes

### Remontée R-39 : la vie des scieries est branchée ; valeurs à donner et lectures à confirmer
Où : D-0317, D-0318, D-0319, D-0280, D-0277, `noyau/src/partie-assemblee/` (`sciage.ts`, `parc-des-scieries.ts`, `valeur-des-scieries.ts`, `marche-des-sciages.ts`, `bots.ts`, `monde.ts`), banc B6.

Constat, mesures : bots seuls, sept ans, 100 000 ha, une graine dans chacune des six régions.
1. **Le sur-mesure décide de la survie des petites scieries.** Scieries fermées en sept ans, sur 47 au départ, selon `demande_sur_mesure_m3_100000ha` (m³ par an) :

   | Volume | AURA (13) | BFC (9) | Grand Est (9) | N.-Aquitaine (7) | Occitanie (5) | Centre (4) | Par an |
   |---|---|---|---|---|---|---|---|
   | aucun | 11 | 1 | 0 | 4 | 4 | 1 | 6,4 % |
   | 1 000 | 8 | 0 | 0 | 0 | 1 | 1 | 3,0 % |
   | 2 500 | 1 | 0 | 1 | 1 | 0 | 0 | 0,9 % |

   Le repère est de 3 à 5 % par an. Avec 1 000, la moyenne y entre tout juste, mais elle cache deux mondes : huit scieries sur treize ferment en Auvergne-Rhône-Alpes, presque aucune ailleurs. Une seconde graine, dans deux régions, donne sans sur-mesure 7 fermetures en Auvergne-Rhône-Alpes et 1 en Nouvelle-Aquitaine ; avec 2 500, 2 et 1.
2. **Les fermetures tombent le même jour.** Toutes les scieries sont jugées pour la première fois après trois ans pleins : les huit fermetures d'Auvergne-Rhône-Alpes arrivent ensemble, au quatrième 1er janvier. Rien n'est ensuite rouvert.
3. **Le prix des sciages ne s'emballe plus** : il reste sous 1,3 fois son départ, grâce aux importations. En Auvergne-Rhône-Alpes, après les fermetures, trois familles sur quatre y restent collées. À l'inverse, l'emballage baisse partout ailleurs, et la construction tombe à 0,43 en Occitanie.
4. **`marge_cible` n'est pas un bon réglage.** La doubler donne 10 fermetures sur 13 en Auvergne-Rhône-Alpes et aucune en Nouvelle-Aquitaine. Mesure faite avant la correction du coût du stock de départ, à prendre comme un ordre de grandeur.
5. **Capacité de sciage rapportée à la production de la région** (repère de 1 à 1,2) : 1,04 en Auvergne-Rhône-Alpes, 1,15 en Bourgogne-Franche-Comté, 1,03 dans le Grand Est, 1,09 en Occitanie. Deux régions sortent du repère : Nouvelle-Aquitaine à 0,96, et Centre-Val de Loire à 1,44, car les quatre scieries de D-0280, même toutes petites, dépassent déjà la limite de D-0318. J'ai gardé leur nombre. Aucune grande ligne ne tient dans un bassin.
6. **Chiffre d'affaires par m³ scié**, repère affiché et non jugé : avec 1 000 m³ de sur-mesure, 484 € pour les lignes moyennes (repère 580) et 583 € pour les petites (repère 960).
7. **Le prix d'une petite scierie à l'arrivée du joueur** dépend lui aussi du sur-mesure. Avec 200 000 € et un prêt de 60 %, le joueur ne peut pas dépasser environ 500 000 €. Petites scieries à sa portée :

   | Volume | AURA (12) | BFC (7) | Grand Est (8) | N.-Aquitaine (6) | Occitanie (5) | Centre (4) |
   |---|---|---|---|---|---|---|
   | aucun | 12 | 7 | 8 | 4 | 5 | 1 |
   | 1 000 | 12 | 4 | 1 | 1 | 3 | 0 |

   La cause : au premier jour, le prix demandé vaut cinq fois la marge d'une seule année, la première, et le sur-mesure est partagé en parts égales entre peu de scieries.
   Sans sur-mesure, une scierie accessible n'est pas pour autant viable : dans un essai au navigateur (Auvergne-Rhône-Alpes), la moins chère, achetée 40 000 €, a perdu entre 52 et 200 € par m³ de sciages chacun des huit premiers mois, salaires compris.
8. **Bassin de 300 000 ha (D-0318 P2), Auvergne-Rhône-Alpes** : comparé à 100 000 ha, sur la même machine : construction du bassin en 16 minutes contre 4 (une seule fois, hors du jeu ; machine chargée par d'autres calculs) ; fichier du bassin complet de 64 Mo contre 22 une fois compressé ; 55 000 unités de forêt contre 19 000 ; une année de jeu calculée en 41,2 puis 65,3 s contre 7,3 puis 9,4 ; état de la partie de 26,6 Mo contre 9,1 ; mémoire de 3,7 Go contre 0,8. Il contient 39 scieries, dont 4 moyennes, et toujours aucune grande. Le calcul croît donc plus vite que la surface, et la raison d'agrandir, loger une grande ligne, n'est pas remplie dans cette région. Je n'ai mesuré ni le navigateur ni Cloudflare à cette taille.

Valeurs à donner :
9. `demande_sur_mesure_m3_100000ha` : aujourd'hui sans valeur, donc le sur-mesure n'est pas vendu dans le jeu.
10. `age_site_scierie_ans`, loi demandée par D-0317 P5. Proposition, sans source : petite, une moitié entre 20 et 40 ans et une moitié entre 40 et 80 ; moyenne, entre 15 et 45 ; grande, entre 5 et 30 ; jamais plus jeune que sa ligne. D'ici là, le site a l'âge de sa première ligne.
11. `surface_forestiere_region_ha` (S-0341), nécessaire à D-0318, manque au fichier de paramètres. Je l'ai mise dans `parametres/complements.json` ; à faire entrer dans le registre, l'outil refusera alors le doublon.

Lectures faites pour avancer, à confirmer :
12. `cout_transformation_m3` contient déjà les salaires. Ceux des permanents en sont retirés et payés chaque mois, même à l'arrêt ; le saisonnier reste compté au m³ ;
13. le stock comparé à la cible est le bois coupé, au bord de route et au parc. Au-dessus de la cible, les achats du mois sont plafonnés, et seules les coupes intactes au-delà de la prévision révisée sont remises en vente. Dans les mesures, les reventes sont rares, quelques-unes en sept ans : les chantiers partent trop vite ;
14. pas de jugement avant trois ans pleins ; remplacer une ligne coûte la part « lignes » du prix neuf ;
15. la hausse de cadence vaut pour toutes les scieries, celle du joueur comprise ;
16. le sur-mesure est partagé en parts égales entre les petites et moyennes scieries ouvertes ;
17. le vendeur descend jusqu'au prix demandé divisé par (1 + son écart d'espoir). La marge moyenne porte sur les années connues quand il y en a moins de trois ;
18. le bois présent au premier jour est compté à son prix de référence, travaux compris. Sans cela, la première année paraissait trop belle ;
19. la grande ligne restée hors du bassin n'achète pas encore de bois : aucun volume n'est donné, et les négociants ne sont pas branchés.

Ce qui est bloqué : le débouché sur mesure (D-0319 P1), l'âge des bâtiments, le client extérieur de D-0318. Aucun écran.

Options vues. Point 1 : a) 1 000 m³ ; b) 2 500, petites scieries sûres mais chères ; c) rien, avec des fermetures au-dessus du repère. Point 2 : d) tirer pour chaque scierie des marges passées au départ, pour étaler les jugements ; e) laisser tel quel. Point 5 : f) garder le nombre de scieries de D-0280 ; g) garder la limite de capacité, et enlever des scieries en Centre-Val de Loire. Point 7 : h) partager le sur-mesure selon la taille ; i) juger le prix de départ sur la seule valeur comptable, faute de trois ans de marges ; j) garder.
Recommandation du développeur : a, d, f et i, non décidée. Le point i rend une petite scierie accessible partout au premier jour, sans toucher aux parties déjà avancées.

## Closes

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
