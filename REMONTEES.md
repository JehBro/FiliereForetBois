# Remontées ouvertes

Écarts trouvés en construisant (spécification muette, ambiguë ou contradictoire,
test qui paraît faux, contrainte intenable). Le fondateur les porte au projet de
spécification, où elles deviennent des questions du registre (CONSTRUCTION.md, règle 4).

## Ouvertes

### Remontée R-43 : textes et contenus qui manquent pour les cartes (V13), l'encyclopédie (V12) et l'inscription (V14)
Où : D-0274 (V11 à V15 et V20), D-0055, D-0074, D-0077, D-0108, D-0117, D-0167, D-0168, D-0237, D-0252, D-0322 point 7 ; U-0004, U-0089, U-0107.

Constat. Les écrans V11, V12, V14, V15 et V20 sont construits, avec la page de connexion et les tutoriels. Cinq choses manquent encore :
1. **Les cartes (V13).** Leur prix, leur gain quotidien et le crédit de collection complète sont décidés (D-0237). Mais aucune carte n'existe : ni la liste des collections, ni le nom des cartes, ni leur rareté. U-0089 dit aussi qu'elles se gagnent « en jouant ou en lisant l'encyclopédie », sans dire quelles actions en donnent.
2. **Les fiches de l'encyclopédie (V12).** L'écran est prêt : index, recherche, fiche sur le côté, mots cliquables dans le jeu. Aucune fiche n'est écrite, et le dépôt public du contenu (D-0077, D-0168) n'est pas créé. Le bouton « Encyclopédie » reste donc caché.
3. **Les conditions d'utilisation.** Un compte ne peut être créé sans les accepter (U-0004, D-0074). Leur texte n'existe pas, ni celui de la politique de confidentialité. La page d'inscription n'est donc pas construite : aujourd'hui, personne ne peut créer un compte depuis le site.
4. **Le son et les animations (V20).** Le jeu n'a ni son ni animation, et aucune décision ne dit lesquels il aurait. Ces deux réglages ne sont pas affichés.
5. **Plusieurs scieries au joueur (D-0322 point 7 c).** Rien ne dit vers laquelle va le bois d'une coupe achetée par le joueur, ni si la consigne d'achat est commune ou propre à chaque scierie.

Ce qui est bloqué : V13 ; l'ouverture de V12 ; l'inscription des joueurs, donc la version publique ; une partie de V20 ; la possession de plusieurs scieries.

Options vues :
- Cartes. (a) Une carte par fiche de l'encyclopédie, une collection par thème : aucun contenu de plus à inventer, mais il faut les fiches d'abord. (b) Une liste propre aux cartes, plus libre, mais à écrire et à illustrer en plus. (c) Cartes après janvier, ce qui réviserait D-0108.
- Fiches. (a) Le développeur prépare un premier jet, le fondateur relit (D-0055, D-0167). (b) Le fil de spécification les écrit.
- Conditions. (a) Un texte court, lisible par un enfant, préparé par l'assistant et validé par le fondateur, sans juriste comme prévu par D-0074. (b) Attendre un avis juridique : l'ouverture attend aussi.
- Son. (a) Aucun son en janvier, le réglage disparaît de V20. (b) Une liste de sons libres de droits.
- Scieries. (a) Le joueur choisit la scierie au moment de l'achat, et chaque scierie a sa consigne. (b) Le bois va à la scierie la plus proche qui le scie, avec une seule consigne : plus simple, moins de prise pour le joueur.

Recommandation du développeur : (a) partout, non décidée. Le texte des conditions est le plus urgent, parce qu'il bloque l'ouverture du site.

Lectures faites, à confirmer ou à corriger :
- **Vitesse du temps.** Le bandeau propose pause, 1/4, 1/2, 1, 2, 5 et 10 ans par jour réel, dans les bornes du fichier de paramètres.
- **Taille du texte.** Le choix est retenu par navigateur, pas par compte, parce qu'il dépend de l'écran.
- **« Je pars » (V11).** L'écran n'annonce que les risques que le jeu simule vraiment. Tempête, scolytes, vol et feu y entreront quand ils seront branchés dans la partie.
- **Tutoriel guidé.** Ses trois étapes (acheter, commander une coupe, vendre) se suivent comme des objectifs. On le passe en choisissant d'autres objectifs.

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

### Remontée R-41 : D-0322 est branchée ; équipes, camions et marché du joueur, ce que les écrans V18, V19 et V7 ont demandé de lire
Où : D-0322, D-0321, D-0320 ; D-0272 (V18, V19), D-0273 point 6 (V7), D-0235, D-0247, D-0258, D-0222, D-0259, D-0142 à D-0144, D-0315 P1 ; U-0027, U-0047, U-0102.

Constat, mesures. Bots seuls, 7 ans, 100 000 ha, graines 1 et 2 (Nouvelle-Aquitaine graine 2 : 6 ans).
1. **Fermetures de scieries (équilibre).** 17 scieries sur 46 ferment avec la graine 1, 1 sur 46 avec la graine 2. En moyenne 2,8 % par an, pour une cible de 3 à 5 %. L'écart entre les deux graines est bien plus grand que l'écart à la cible : deux parties peuvent être l'une sinistre, l'autre immobile.
2. **Prix demandé d'une scierie (équilibre).** À la valeur comptable pendant trois ans, puis de 0,3 à 4 millions d'euros dès la quatrième année, quand la valeur de rendement s'applique. Le saut n'est plus au premier anniversaire, mais il reste brutal.
3. **Part du bois venue du dehors (équilibre).** Graine 1 puis graine 2 : Auvergne-Rhône-Alpes 7 et 1 %, Bourgogne-Franche-Comté 18 et 23 %, Centre-Val de Loire 0,3 et 0,5 %, Grand Est 2 et 4 %, Nouvelle-Aquitaine 2 et 0,1 %, Occitanie 5 et 3 %.
4. **Grande ligne extérieure de dernier recours (mécanisme).** Elle ne prend presque rien : 2 à 56 m³ sur 30 000 à 155 000 m³. La règle est branchée, son effet est nul.
5. **Prix des sciages (équilibre).** Les indices de construction et de menuiserie touchent souvent leur plafond de 1,30, et jusqu'à 72 000 m³ de sciages sont importés en Auvergne-Rhône-Alpes.
6. **Séances (équilibre).** Une séance vue en Nouvelle-Aquitaine : 28 coupes vendues sur 77, 1,8 offre par coupe. D-0144 vise 84 % de coupes vendues et 4 offres par coupe. Une seule séance d'une seule partie : à confirmer.

Constat, lectures faites pour avancer (à confirmer) :
7. Équipe du joueur : elle prend d'office ses chantiers, les plus anciens d'abord ; il peut en rendre un à l'entreprise de travaux tant qu'il n'a pas commencé. Elle paie aussi les 12 % de carburant, d'assurances et de transferts.
8. Équipe du joueur : manuelle, mécanisée ou à cheval, elle travaille sur tout terrain qui n'exige pas le câble ; l'équipe au câble, seulement sur ces pentes. Un tirage par poste à pourvoir le premier du mois, salaire à partir du premier suivant.
9. Vente de voyages : consigne C5 désactivée, rien n'est offert et le transporteur du bassin prend le relais. La part offerte se compte sur la semaine et un lot part entier, elle peut donc être dépassée d'un lot. À tarif égal, le client prend le transporteur qui a la plus grande part de camions libres. Un lot trop gros pour une journée de toute la flotte va au transporteur du bassin. Rien ne roule le week-end.
10. Offre sur une coupe en séance : l'argent est réservé jusqu'au résultat. De gré à gré, le joueur voit un prix demandé, celui d'où part le vendeur. Un petit propriétaire sans gestion n'affiche pas de prix : il accepte ou refuse, sans contre-proposition.
11. Prix de retrait : il est caché, mais l'écran donne la valeur de la coupe au cours du jour, calculée sur le volume annoncé. Or le vendeur part de la même estimation : un joueur attentif devine à peu près le prix de retrait.
12. La scierie du joueur n'achète pas d'elle-même une coupe sur laquelle il a une offre.

Constat, règles absentes (rien n'est construit) :
13. Revendre une machine ou un camion, licencier : aucune règle.
14. Machines et camions d'occasion : `decote_occasion` existe, mais pas de vendeur.
15. Saisie : `ordre_saisie` commence par le camion, mais rien ne dit qui rachète un camion saisi, et les machines d'exploitation n'y figurent pas.
16. Exploitant sans scierie : il ne peut pas revendre le bois coupé. L'objectif « acheter une coupe sur pied » de sa piste (D-0261) oblige donc à acheter d'abord une scierie ; « vendre les lots par qualité » n'a pas de règle.
17. Réserver un voyage à l'avance ou l'annuler : aucune règle. La mémoire de relation de D-0222 n'a donc pas encore d'effet sur le joueur.
18. Marché : l'onglet « Carnet et contrats », les commandes primées (D-0033) et les contrats d'approvisionnement (I-0043 P4 et P8) n'existent pas dans la partie complète. L'onglet n'est pas dessiné. La consigne d'offres pendant l'absence (I-0043 P1) se limite à la consigne d'achat C2.

Ce qui est bloqué : la fin de la piste « exploitant » (16) et l'onglet « Carnet et contrats » (18). Le reste marche avec les lectures ci-dessus.

Options vues :
- Point 1 : (a) allonger la mesure à plus de graines avant de toucher aux valeurs ; (b) amortir les fermetures, par exemple en limitant leur nombre par an. (a) ne change pas le jeu, (b) ajoute une règle.
- Point 2 : (a) passer peu à peu de la valeur comptable à la valeur de rendement entre la troisième et la sixième année ; (b) garder le saut, en l'annonçant au joueur.
- Points 13 à 15 : (a) un acheteur d'occasion abstrait paie la valeur comptable moins `decote_occasion`, comme pour une scierie (D-0315 P3), pour la revente comme pour la saisie ; (b) pas de revente en janvier, et la banque ne saisit ni camion ni machine.
- Point 16 : (a) l'exploitant vend son bois au bord de la route, aux scieries et par qualité ; (b) sa piste passe par une scierie, et le texte de l'objectif le dit (c'est l'affichage actuel).

Recommandation du développeur : 1a, 2a, 13 à 15 en (a), 16a. Le point 16 est le plus pressé : c'est un des cinq métiers proposés au départ. Non décidée.

## Closes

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
