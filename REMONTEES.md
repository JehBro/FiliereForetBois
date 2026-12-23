# Remontées ouvertes

Écarts trouvés en construisant (spécification muette, ambiguë ou contradictoire,
test qui paraît faux, contrainte intenable). Le fondateur les porte au projet de
spécification, où elles deviennent des questions du registre (CONSTRUCTION.md, règle 4).

## Ouvertes

### Remontée R-29 : quelle distance pour « une piste à portée de treuil » ?
Où : D-0301 point 4 (débardage en forte pente), D-0284 (classe d'exploitabilité), `noyau/src/partie-assemblee/unites-du-monde.ts`.

Constat : au-delà de 30 % de pente, une coupe se fait à la machine s'il y a une piste ou une route « à portée de treuil », sinon au câble. Le registre ne donne pas cette distance.

Ce qui est bloqué : rien. En attendant, le code considère qu'une piste est à portée quand l'inventaire de l'IGN indique, pour ce type de terrain, un itinéraire de débardage qui existe déjà.

Options vues : a) garder cette lecture, qui ne demande aucun chiffre ; b) fixer une distance, et la mesurer sur la carte entre la parcelle et la piste la plus proche : une parcelle sans piste passe alors au câble, et le joueur le voit sur la carte.
Recommandation du développeur : a pour janvier, b si les joueurs ne comprennent pas pourquoi deux parcelles voisines n'ont pas le même débardage, non décidée.

### Remontée R-30 : une forêt se vend deux à trois fois moins cher que le bois qui est dessus
Où : D-0290 point 3 (prix d'une forêt), D-0224 V1, D-0163, D-0302, U-0036, `noyau/src/partie-assemblee/valeur-des-forets.ts`.

Constat : une forêt vaut le prix moyen national (4 850 €/ha) multiplié par la richesse relative de son bois. Or, dans les bassins du jeu, le bois sur pied vaut en moyenne bien plus que 4 850 €/ha. Mesuré après un an sur 40 000 ha, une seule graine, forêts à vendre de 3 ha et plus : le bois sur pied vaut, en médiane, 2,4 fois le prix demandé en Nouvelle-Aquitaine (27 forêts) et 3,1 fois en Auvergne-Rhône-Alpes (17 forêts). Pour 18 forêts sur 27 et 14 sur 17, la valeur estimée d'une coupe finale, replantation payée, dépasse le prix de la forêt et ses frais. Exemple : 3,9 ha de douglas demandés 24 300 €, une simple éclaircie vendue 57 200 €. Au banc B6 (40 000 ha, Nouvelle-Aquitaine, 3 graines, deux ans de jeu après l'arrivée, départ à 200 000 €), le joueur scripté qui achète et rase tout finit à 272 000 € en médiane, le prudent à 203 000 €.

Ce qui est bloqué : rien dans la construction. Mais la meilleure stratégie du joueur devient « acheter, couper, recommencer », et l'argent n'est plus une contrainte.

Options vues :
a) une forêt ne se vend jamais moins cher que ce que rapporterait son bois, net de frais : l'argent se gagne en faisant pousser et en vendant bien, mais les prix à l'hectare du jeu dépassent alors les prix publiés ;
b) garder les prix publiés et revoir les prix du bois sur pied ou les volumes du bassin, pour que la forêt moyenne vaille à peu près son prix : plus juste, plus long à caler, et cela touche tout le marché ;
c) garder la règle : acheter une forêt mûre est une bonne affaire, limitée par le délai de 2 à 6 mois, l'autorisation de coupe et la capacité des scieries à acheter.
Recommandation du développeur : a pour janvier, avec un contrôle au banc B6, non décidée.

### Remontée R-31 : achat de forêt et expertise, lectures faites pour avancer
Où : D-0302 point 6, D-0163 J1, D-0224 V1 et V5, U-0036, U-0018.

Constat : cinq points ne sont pas chiffrés ou pas complets dans le registre. Ce que fait le code en attendant :
1. sans expertise, un acheteur se trompe « plus largement », sans chiffre : le code prend une fois et demie l'erreur d'une expertise, environ (racine de deux) ;
2. sous 4 ha, D-0163 donne la chance qu'un titulaire du droit de priorité prenne la vente, mais pas lequel : le code le tire au sort à parts égales entre voisin, commune et État ;
3. le bois sur pied compte pour sa valeur du jour. Sa valeur d'avenir demande le calendrier des coupes futures : une jeune plantation se vend donc au prix du sol nu, 1 000 €/ha ;
4. aucun bot n'achète de forêt : les annonces s'accumulent (96 après un an, 302 après trois ans sur 40 000 ha).
5. une coupe du joueur peut rester invendue même à un prix minimum très bas. Sur 40 000 ha, une graine, avec 1 000 € au minimum : 9 coupes vendues sur 12 en séance, 5 sur 11 de gré à gré. De gré à gré, une scierie ne se déplace que si elle manque de bois, et renonce si son offre dépasse sa trésorerie au lieu de proposer moins.

Ce qui est bloqué : la vente par les investisseurs quand le rendement est trop faible, la revente par le joueur (U-0045), les acheteurs concurrents.

Options vues : pour le point 4, a) des bots achètent, le joueur a de la concurrence et doit se décider vite ; b) une annonce disparaît après un délai, sans acheteur visible : plus simple, moins vivant.
Recommandation du développeur : garder 1 et 2 ; pour 3, compter la valeur d'avenir ; pour 4, a après janvier et b d'ici là ; pour 5, laisser la scierie offrir ce qu'elle peut payer, non décidée.

### Remontée R-32 : banc B6, ce qu'il faut pour juger une dérive
Où : D-0294 points 1 et 2, `outils/banc-b6/`.

Constat : le banc lance des parties en série, relève les douze familles chaque mois et signale avec certitude l'argent ou le bois créé ou perdu sans transaction. Trois choses manquent au registre pour aller plus loin :
1. à partir de quel écart une évolution devient une alerte (bois sur pied, récolte, prix, stocks) ;
2. quand un acteur fait faillite : le banc compte seulement les comptes à découvert ;
3. sur quels repères classer les paramètres, et comment faire varier une table ou une liste.

Ce que fait le code en attendant : huit repères (récolte, bois sur pied, part sciée, bois perdu, stock aux scieries, prix moyen du bois, trésorerie médiane des scieries et des entreprises de travaux) ; l'effet d'un paramètre est son plus grand écart relatif sur l'un d'eux ; un écart plus petit que celui de deux graines est marqué « hasard ». Les tables ne varient pas.

Ce qui est bloqué : les alertes de dérive autres que l'argent et le bois ; les profils spéculateur, intégré, tricheurs, miroir des bots et destructeur de supply, qui attendent la revente, la scierie, le négoce et le transport du joueur.

Options vues : a) un seuil par repère, tiré des mesures du passé quand elles existent (récolte et bois sur pied de l'inventaire de l'IGN) ; b) un seul seuil relatif pour tous, plus simple, qui signalera trop ou trop peu selon le repère.
Recommandation du développeur : a, en commençant par la récolte et le bois sur pied ; pour les tables, multiplier toutes leurs valeurs ensemble, non décidée.

## Closes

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
