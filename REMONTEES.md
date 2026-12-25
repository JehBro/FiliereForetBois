# Remontées ouvertes

Écarts trouvés en construisant (spécification muette, ambiguë ou contradictoire,
test qui paraît faux, contrainte intenable). Le fondateur les porte au projet de
spécification, où elles deviennent des questions du registre (CONSTRUCTION.md, règle 4).

## Ouvertes

### Remontée R-44 : les règles déjà décidées sont branchées (D-0327) ; ce qui leur manque et les lectures à confirmer
Où : D-0327, D-0326, D-0328 ; D-0162 M9, D-0230 à D-0232, D-0238, D-0290 à D-0293 ; Q-0334.

Constat. La partie complète joue maintenant : tempête, scolytes, feu, vol, impôt sur les bénéfices, capacité des acheteurs d'industrie, besoin d'argent des petits propriétaires, coupe jamais commencée, dégagement, exploitant sans scierie, revente et saisie du matériel. En les branchant, voici ce que les décisions ne disent pas.

Règles absentes (rien n'est construit, ou une version neutre) :
1. **Tempête : une seule force.** D-0230 (T2) place des dégâts lourds au cœur du couloir (40 % de la zone) et des dégâts légers sur les bords, sans donner l'écart entre les deux. Toute unité du couloir perd donc selon la même formule.
2. **Feu.** Pas d'effet d'une année sèche, ni de la distance aux villes et aux routes, ni de propagation d'une unité à sa voisine : chaque unité tire seule.
3. **Scolytes.** Ils ne touchent que l'épicéa (et les « autres résineux », lus comme lui). Rien pour le sapin en année sèche, ni pour les pins.
4. **Prix du bois tombé ou mort.** Il est mis en vente à prix bradé et se dégrade avec le temps, mais les scieries l'estiment comme du bois sain : elles risquent de le payer trop cher.
5. **Après une tempête ou un feu**, le propriétaire ne paie aucune replantation.
6. **Vol.** La part de voleurs parmi les entreprises (D-0238 V2) n'a pas de valeur.
7. **Acheteurs d'industrie.** Leur prix ne bouge jamais : D-0290 dit qu'il suit l'offre et la demande, sans donner de réglage. Rien ne dit non plus si le bois d'industrie qui attend perd de sa valeur.
8. **Impôt des entreprises de travaux et des transporteurs du bassin.** Leur matériel ne vieillit pas dans le jeu, donc leur bénéfice imposable ne peut pas se calculer. Ils n'en paient pas.
9. **Pertes d'une année.** Rien ne dit si elles se déduisent des bénéfices suivants. Elles ne se déduisent pas.
10. **Scénario du dehors (D-0324).** Toujours bloqué par Q-0334.

Mesures (100 000 ha, 3 ans, une seule graine : des ordres de grandeur, pas des conclusions) :
11. **Une année sèche** déclenche une épidémie d'environ trois ans, jusqu'à 19 % des épicéas morts dans le bassin mesuré.
12. **Acheteurs d'industrie.** Leur capacité est calée sur la première année (10 % de marge). La récolte monte ensuite, et ils sont pleins une bonne partie du temps en Auvergne-Rhône-Alpes : du bois d'industrie attendait au bord des routes à cinq relevés sur six de la deuxième année.
13. **Une tempête** met environ 6 500 coupes de bois tombé en vente dans tout le bassin ; environ 95 % ont quitté le marché en quatre mois.
14. **Mémoire du serveur.** Le calcul d'un bassin entier, tempêtes comprises, tient dans 100 Mo ; à 80 Mo il échoue. L'offre gratuite de l'hébergeur en donne 128, sauvegardes et carte comprises : c'est juste. À vérifier en ligne avant l'ouverture.

Lectures faites, à confirmer ou à corriger :
- Hauteur des arbres : la médiane de l'IGN par essence, corrigée par l'indice de l'unité.
- Un foyer de scolytes occupe toute l'unité. Un propriétaire de type A1 est un propriétaire absent. La « visite » du joueur qui découvre un vol, c'est une expertise.
- Des arbres tombés ne valent plus rien après dix-huit mois.
- Vendre une équipe, c'est vendre ses machines et licencier tous ses salariés ; c'est refusé pendant un chantier. Une machine saisie fait de même.
- Un camion gagé par un prêt peut être revendu ; le prêt reste dû.
- Impôt : une déclaration par an pour toutes les entreprises du joueur ; ses forêts gardent leur impôt forfaitaire. Une scierie du bassin déclare à la date anniversaire de sa ligne.
- Coupe jamais commencée : la pénalité va au vendeur. Quand la coupe lui revient, il garde l'argent et la remet en vente, aussi longtemps qu'il faut. Une coupe revendue entre scieries repart pour un nouveau délai.
- Besoin d'argent : le propriétaire vend à prix pressé jusqu'à sa prochaine vente, mais ne décide pas de couper plus.
- Dégagement : payé avec la plantation, 600 € par hectare. Le joueur le paie d'office : il ne peut pas encore le refuser.
- Exploitant sans scierie : les scieries paient comptant le prix sur pied du jour, avec l'écart de qualité, plus la coupe et le débardage. La plus proche qui y gagne passe d'abord ; au-dessus de sa cible de stock, elle s'en tient à sa part du mois. Le joueur choisit de vendre à une scierie ou à l'industrie.

Ce qui est bloqué : rien d'autre ne l'est. Les mesures d'équilibre sur 20 graines gagneraient à attendre les points 1, 4, 7 et 12.

Options vues :
- Point 4 : (a) la scierie estime le bois à la qualité qu'il aura à l'arrivée ; (b) une décote unique par mois depuis la mort de l'arbre. (a) suit les règles existantes, sans valeur nouvelle.
- Point 7 : (a) le prix d'industrie suit le remplissage des acheteurs, avec la même réaction que les sciages ; (b) il reste fixe, et seul le manque de place compte.
- Point 12 : (a) recaler la capacité chaque année sur la récolte des années passées ; (b) la garder fixe, et assumer que le bois d'industrie soit parfois invendable.
- Point 5 : (a) même plantation et même aide qu'après une coupe finale ; (b) régénération naturelle, gratuite et plus lente.
- Dégagement du joueur : (a) payé d'office ; (b) une question au moment de la coupe, avec cinq ans de retard s'il refuse.

Recommandation du développeur : (a) partout, sauf le dégagement en (b), qui fait un vrai choix de sylviculteur. Non décidée.

### Remontée R-42 : le dépôt du joueur (V5) n'a pas assez de règles pour être construit
Où : D-0273 points 4 et 5 (V5), D-0015, D-0105, D-0206, D-0257 ; U-0025, U-0100, U-0170.

Constat. L'écran est décrit (jauge, stocks par essence, jours avant dégradation, coût mensuel, bouton « Agrandir » à 15 €/m³), mais le dépôt lui-même ne l'est pas :
1. **Où il est.** U-0170 le met en zone d'activité ou agricole, sous autorisation. Rien ne dit comment le joueur choisit l'endroit, s'il paie le terrain, ni ce qui change entre les deux zones. La distance au dépôt décide pourtant du coût des deux voyages.
2. **Ce qui y entre et en sort.** Aucune règle ne dit quel bois passe par le dépôt, quand il en repart, ni qui commande ces voyages. D-0015 parle de différer l'enlèvement, sans dire comment.
3. **Pourquoi en avoir un.** Au bord de la route, le bois reste gratuitement, sans limite de volume ni de durée, et s'y dégrade comme dans un dépôt sec (D-0206). L'arrosage est permis aux deux endroits. Un dépôt coûte donc toujours plus cher que de ne rien faire.
4. **Une valeur manque.** `cout_manutention_depot`, demandé par D-0015 et U-0025, n'est pas au fichier de paramètres. Les autres y sont : construction, stockage à sec, arrosage, surveillance, capacité maximale, autorisation au-delà de 1 000 m³.

Ce qui est bloqué : l'écran V5, l'objectif « écouler un stock avant qu'il se dégrade » et les autres objectifs du négociant.

Options vues :
- (a) Le bord de route a une limite (volume, durée, ou perte par vol et dégâts) : le dépôt devient utile avant l'hiver et après une tempête. Il se place sur la carte ; le joueur y envoie ses bois par une consigne. Une règle de plus à calibrer.
- (b) Le dépôt sert seulement au négociant : il achète au bord de route, trie et revend par qualité. Plus simple à justifier, mais demande les règles de vente du bois abattu (R-41, point 16).
- (c) Pas de dépôt en janvier : V5 est retiré, et la piste « négociant » avec lui.

Recommandation du développeur : (a), avec la limite au bord de route, parce qu'elle donne aussi du poids au transport et à la saison. Non décidée.

## Closes

### Remontée R-43 : textes et contenus qui manquent pour les cartes (V13), l'encyclopédie (V12) et l'inscription (V14)
Close par D-0329 (2026-12-25), rien n'est encore construit. Encyclopédie et cartes avec du texte de remplissage, une carte par fiche ; réglage « animations » à ajouter, « son » à retirer ; le joueur choisit la scierie qui reçoit une coupe, chacune a ses consignes. Le texte des conditions d'utilisation vient du projet de spécification.

### Remontée R-41 : D-0322 est branchée ; équipes, camions et marché du joueur, ce que les écrans V18, V19 et V7 ont demandé de lire
Close par D-0326 (2026-12-25) : passage progressif à la valeur de rendement, revente et saisie du matériel, licenciement et vente de bois au bord de la route sont dans la partie complète. Les lectures 7 à 12 sont confirmées, aucun réglage ne change (D-0324). Restent à construire : la réservation de voyages (point 6), le carnet et les contrats (point 7).

### Remontée R-40 : les échanges avec l'extérieur sont branchés ; un seul bois en profite, et la grande ligne du joueur reste à décrire
Close le 2026-12-24 par D-0322 (achats dehors en vrais lots au mélange du bassin, prix extérieur avec les travaux et la route, acheteur extérieur à 100 km, valeur de rendement après trois années réelles, lectures 9 à 16 gardées), construite dans `noyau/src/marche/exterieur.ts`, `noyau/src/economie/actifs.ts` et `noyau/src/partie-assemblee/exterieur-du-bassin.ts`. La grande ligne du joueur (point 7 de D-0322) a ses calculs, pas encore sa commande ni son écran. Le scénario du dehors (D-0324) attend Q-0334. Mesures dans R-41.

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
