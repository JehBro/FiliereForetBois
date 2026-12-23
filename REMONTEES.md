# Remontées ouvertes

Écarts trouvés en construisant (spécification muette, ambiguë ou contradictoire,
test qui paraît faux, contrainte intenable). Le fondateur les porte au projet de
spécification, où elles deviennent des questions du registre (CONSTRUCTION.md, règle 4).

## Ouvertes

### Remontée R-22 : revue de tout ce qui reste à construire, en un bloc
Où : toutes les stories non terminées, SP-01 à SP-18, I-0061, scénarios SC1 à SC4, fichier de paramètres v2026-12-23.17. Registre lu à D-0288.

Constat : 34 points et une mesure technique, classés par urgence. « Pas de valeur » veut dire absent du fichier de paramètres. Les mesures viennent de la partie assemblée avec les valeurs du jeu : quatre ans sur 10 000 ha dans trois régions (Nouvelle-Aquitaine NA, Bourgogne-Franche-Comté BFC, Auvergne-Rhône-Alpes ARA), un an sur 100 000 ha en Nouvelle-Aquitaine. Les marges sont des calculs à la main sur les prix de référence, pas des résultats de partie.

Ce qui est bloqué : le banc B3 et donc une version publiable (A et B) ; les mécanismes d'aléas (C) ; une partie des actions du joueur (D). Les écrans V1 et V2 ne sont pas bloqués.

Les options sont notées a, b, c. Les recommandations sont celles du développeur, non décidées.

#### A. L'économie de la partie ne tient pas encore debout

**A1. Le transporteur perd de l'argent à chaque camion.** Un camion coûte environ 66 000 € par an (amortissement 44 000, entretien 22 000). À 70 km, un voyage rapporte environ 154 € après coût variable : il faut environ 430 voyages par an. Le nombre de voyages par camion et par jour n'est écrit nulle part ; le code en fait un, ce qui est loin de suffire. Mesuré sur quatre ans : la trésorerie passe de 44 000 € à une dette de 150 000 à 217 000 €.
Options : a) fixer un nombre de voyages selon la distance (journée de conduite divisée par la durée du tour) ; b) fixer 2 voyages par jour ; c) relever le prix du voyage. Recommandation : a, avec les durées à sourcer. Elle décide aussi si l'entrée « transporteur » (D-0261) est jouable.

**A2. La petite scierie à ruban vit mal sur le résineux.** Marge calculée par m³ de grume, après bois sur pied, exploitation, 40 km de transport et coût de transformation, connexes vendus :

| Essence | Q1 | Q2 | Q3 |
|---|---|---|---|
| Épicéa | environ −30 € | environ 0 | environ −20 € |
| Pin maritime | environ −20 € | environ +20 € | environ +35 € |
| Douglas | environ 0 | environ +20 € | environ +50 € |
| Hêtre | environ +55 € | environ +80 € | environ +95 € |
| Chêne | environ +350 € | environ +80 € | environ +140 € |
| Châtaignier | environ −45 € | environ +5 € | environ +35 € |
| Frêne | environ −130 € | environ −50 € | environ −5 € |

Deux causes. Le prix sur pied varie fortement avec la qualité (1,5 / 1 / 0,7) alors que le prix des sciages varie peu ou pas : acheter du beau bois fait perdre de l'argent, et le Q3 est souvent la meilleure affaire. Et le frêne est vendu au prix des sciages de hêtre. Au pin maritime, le choix 1 est même moins cher (265 €) que le choix 2 (289 €) : inversion à vérifier. S'y ajoute la trésorerie : une fois la scierie payée avec un emprunt de 60 % (D-0256), il reste au joueur moins d'un mois d'achats de bois, alors que ses clients paient à 45 ou 60 jours.
Options : a) sourcer des prix de sciages par choix pour chaque essence, de sorte que l'écart suive celui du bois sur pied ; b) resserrer l'écart de prix sur pied ; c) laisser ainsi. Recommandation : a, et donner au scieur de départ un stock ou une trésorerie de deux à trois mois d'achats.

**A3. Deux règles pour le coût d'exploitation.** D-0189 point 2 le calcule poste par poste selon la chaîne, le coût global ne servant qu'à vérifier ; D-0247 P1 et `cout_abattage_debardage` le tirent au hasard dans une fourchette (20 à 37 €, câble 35 à 60 €). Les coûts par poste sont absents du fichier. Avec les charges de D-0258, une équipe mécanisée revient à environ 15 €/m³ et le câble à 25 €, donc très rentables ; une équipe manuelle à environ 33 € et le cheval à 38 €, donc à perte. Mesuré à 100 000 ha : une ETF passe de 213 000 à plus de 600 000 € en un an.
Options : a) garder la fourchette comme prix de marché et relever les charges qui manquent ; b) revenir au coût par poste de D-0189, avec ses valeurs ; c) garder tel quel. Recommandation : b, puis vérifier que le total tombe dans la fourchette.

**A4. La desserte ne peut pas agir sur le prix.** Le coefficient de débardage (×1,5, ×1,2, ×1) s'applique au débardage seul, mais le prix couvre abattage et débardage ensemble ; la « période humide » n'est pas définie. Options : a) donner la part du débardage dans le prix ; b) appliquer le coefficient au tout. Recommandation : a (réglé aussi par A3 b).

**A5. La demande de sciages n'a aucun chiffre.** Ni volume, ni cycle, ni ampleur, ni part par essence (R07-19). Aujourd'hui tout sciage part au prix de référence, sans limite : le prix des sciages ne bouge jamais, et le joueur scieur ne peut pas se tromper de produit. Options : a) volumes et cycle à sourcer par famille ; b) demande calée sur la production de départ du bassin, avec un cycle sourcé. Recommandation : b pour janvier, a ensuite.

**A6. Le bois d'industrie et l'énergie ont un prix fixe et des acheteurs sans limite** (D-0288 P7), alors que D-0182 dit qu'aucun prix n'est fixé, et que le banc « Klaus » attend une chute des prix. La saison de chauffe manque aussi. Options : a) les faire passer par les offres des industriels, avec une capacité ; b) prix fixe assumé pour janvier. Recommandation : a, au moins une capacité annuelle.

**A7. Les propriétaires offrent bien plus de bois que le bassin n'en achète.** Le rythme de coupe (80 % en cinq ans) met en vente environ quatre fois la récolte de référence, et un lot invendu n'est jamais retiré. Après quatre ans : 450 à 640 lots en attente, 535 000 à 764 000 m³. Options : a) retirer un lot après n séances et le représenter plus tard ; b) étaler les coupes en retard sur une durée plus longue ; c) les deux. Recommandation : c.

**A8. La part de bois sciable récoltée est trop faible.** Mesuré sur quatre ans, contre le réel :

| Région | Récolte par an | Référence | Part sciable | Réelle |
|---|---|---|---|---|
| NA | 31 300 m³ | 36 100 | 31 % | 43 % |
| BFC | 29 000 m³ | 30 400 | 32 % | 57 % |
| ARA | 16 900 m³ | 25 100 | 27 % | 70 % |

La forêt sur pied est sciable à 60 à 66 % et les lots invendus à 48 à 55 % : c'est surtout l'achat qui trie mal. Options : a) ligne au journal des écarts (prévu par D-0288 P12) ; b) corriger d'abord A2, A5 et A7 puis remesurer. Recommandation : b.

**A9. Les négociants n'achètent jamais.** Le prix extérieur égale le prix de référence, et 300 km de transport coûtent plus de 40 € par m³ : leur valeur est toujours sous le prix local. R07-10 bis en attend trois par région. Les volumes d'import et d'export ne sont pas donnés non plus. Options : a) un prix extérieur plus haut pour le chêne et les bois de choix ; b) des négociants qui n'agissent que lors d'une crise locale. Recommandation : a, à sourcer.

**A10. La forêt est comptée deux fois.** `prix_fonds_ha` (4 850 €/ha) est le prix moyen de forêts entières, bois compris (S-0160) ; R07-14 et D-0224 y ajoutent la valeur du bois. Options : a) sourcer un prix du sol nu ; b) déduire le bois moyen des 4 850 €. Recommandation : a.

**A11. L'année 1 démarre à froid.** Aucun chantier ni achat en cours au premier jour : les scieries vivent sur leur stock. Options : a) faire tourner un an avant l'arrivée du joueur ; b) créer des chantiers en cours. Recommandation : a.

**A12. L'urgence de trésorerie arrive trop tard.** Le seuil d'alerte et le plancher d'achat valent tous deux trois mois : le bot ne se presse que lorsqu'il n'a déjà plus le droit d'acheter. Pour un propriétaire, elle ne repose que sur un impôt minime, et le besoin d'argent personnel n'a pas de valeur. Recommandation : un seuil d'alerte au-dessus du plancher (six mois par exemple, sans source), et une valeur pour le besoin personnel.

#### B. Les scénarios

**B1. SC2 et SC4 : la scierie du joueur (100 000 m³ par an) ne correspond à aucune ligne du catalogue**, et son parc de deux mois contredit les paramètres de capacité du parc. Options : a) prendre la ligne moyenne ; b) prendre la grande ; c) ajouter une ligne. Recommandation : a.

**B2. SC3 : un même nom pour deux choses.** L'effet des équipements DFCI est un taux entre 0 et 1 dans D-0217 et D-0241 R3, mais D-0248 P2 le remplace par un facteur de 1,5, impossible dans la formule. La chance de régénération après feu n'a pas de valeur, et pin d'Alep, pin parasol, chêne vert et garrigue n'ont ni prix, ni densité, ni écorce, ni type. Recommandation : deux noms distincts et une valeur pour l'effet ; pour les essences, les rattacher à une essence proche.

**B3. SC1 : les aides (transport, arrosage, nettoyage) sont incomplètes**, « un an de frais de gestion » n'est pas défini, les prix des sciages de 2008 manquent. Le banc B3 veut voir des bots stocker sous arrosage, mais aucune règle de bot ne le décide. Recommandation : une règle simple (la scierie stocke si le bois dégradé coûterait plus que l'aire d'arrosage).

**B4. SC4 : part de feu intense, surcoût de sciage du bois brûlé et vitesse de dégradation du bois brûlé n'ont pas de valeur.** Peut attendre après janvier.

**B5. L'étendue de chaque territoire réel reste ouverte** (D-0196), et la desserte là où NaviForest manque. À décider avant de préparer SC1, SC2 et SC3.

#### C. Les aléas

**C1. Tempête et scolytes** : pas de valeur pour le bonus d'exposition à l'ouest, le seuil de chablis et le seuil de sécheresse qui déclenchent les scolytes ; « été chaud » n'est pas défini.

**C2. Feu** : le « danger du jour » dépend de la chaleur et du vent, mais le jeu n'a pas de météo quotidienne, seulement un effet par année. Les causes supposent des maisons, des lignes électriques et des voies ferrées absentes du bassin. La combustibilité et le coût des équipements DFCI n'ont pas de valeur. Options : a) un danger par mois et par année, et un tirage simple par massif ; b) créer une météo quotidienne et ces objets. Recommandation : a pour janvier.

**C3. Gibier** : pas de valeur pour la brèche de clôture, le seuil de réussite d'une plantation, la tendance de pression. D-0288 P3 met les protections hors de la première version, alors que D-0239 et U-0080 les valident. Recommandation : confirmer qu'elles sont hors janvier.

**C4. Vol** : pas de valeur pour la chance d'élucider ni pour la part d'acheteurs malhonnêtes. Recommandation : après janvier.

#### D. Le joueur, l'argent et l'État

**D1. Taux écrits dans SP-08 mais absents du fichier** : CVO, impôt sur les sociétés, frais de garderie. À y ajouter.

**D2. Deux conditions de relance** : trésorerie basse et rien à vendre (R08-11, U-0041), ou valeur nette sous 10 % (D-0246 P8). Recommandation : garder D-0246, plus récente, et réviser la story.

**D3. Travaux sans coût** : élagage, dégagement (et perte si on ne le fait pas), martelage payant, cloisonnements. Le retard de la régénération naturelle est aussi à confirmer face à D-0288 P3.

**D4. Emprunt** : durées minimale et maximale absentes, ainsi que le délai pour choisir quoi vendre en cas de saisie. À préciser : la trésorerie compte-t-elle dans les actifs du plafond de 60 % ?

**D5. Paiement du bois sur pied** : échelonné sur une durée longue (R08-09, U-0081) ou 45 jours pour tous (D-0246). Le délai laissé pour exploiter n'a pas de valeur (18 à 24 mois dans I-0061 §1). Conséquence forte : à 45 jours, la scierie paie avant d'avoir scié. Recommandation : échelonné pour les ventes sur pied.

**D6. Forêts de moins de 4 ha** : la probabilité que l'État, la commune ou le voisin exerce sa priorité manque (U-0036).

**D7. Réputation et contrats** : l'ampleur des baisses n'est pas écrite ; `part_marche_alerte` et `intensite_reaction_bots` sont dans le fichier alors que D-0131 et D-0184 les ont rendus inutiles ; la pénalité de contrat (10 % proposés dans I-0061) manque.

**D8. Valeurs manquantes pour des mécanismes secondaires** : plateforme (cotisation, coût de création ; `propension_plateforme` contredit D-0223), télédétection (délais, coûts, précision), avenant au PSG, distance d'une aire de stockage aux habitations, coût d'empotage, contreparties d'aides, durée d'un contrat long, surcoût des renforts ETF, contrats de travaux ONF, objectifs de mission des bots publics. Options : a) tout chiffrer ; b) reporter après janvier ceux qui ne changent pas une décision du joueur débutant. Recommandation : b, en gardant l'avenant au PSG et les renforts ETF.

**D9. Certification** : la part de demande certifiée est donnée pour structure, emballage, coffrage et palette ; R07-19 découpe la demande en construction, emballage, menuiserie, extérieur et divers. Il faut une seule liste.

**D10. Scores non marchands** : S2 (biodiversité), S3 (sols) et S4 (paysage) ne se calculent pas tels qu'écrits et n'ont pas de test. V8 montre un « classement face aux bots » (D-0270) alors que D-0111 et U-0088 excluent le classement. Options : a) ouvrir avec la valeur nette et S1 ; b) attendre les quatre. Recommandation : a, et V8 sans rang.

#### E. La forêt et le bois

**E1. Écorce et forme du tronc** : pas de valeur pour peuplier, frêne, mélèze, pin laricio et autres. L'écorce est vendue avec les plaquettes en attendant.

**E2. Classes de diamètre** : le contrat des tests place le centre à la borne basse + 5 cm, les classes vont de 7,5 à 17,5 : le centre n'a pas la même valeur selon la lecture, et la classe 70 et plus n'en a pas. À confirmer.

**E3. Pente** : la règle dit « au-delà de 30 % », la parcelle ne connaît que sa classe. Recommandation : la classe qui commence à 30 % compte comme au-delà.

#### F. Technique : une mesure à connaître, pas de choix de jeu
Un bassin entier de 100 000 ha pèse 8,6 Mo et une année de jeu prend environ 45 s de calcul sur la machine de développement, soit de l'ordre de cinq minutes pour une semaine d'absence. La documentation Cloudflare consultée donne 8 Mo par valeur stockée et 30 s de calcul par requête par défaut. Il faudra découper l'état et le calcul, et sans doute accélérer le noyau : c'est une condition de réouverture de D-0280, à confirmer au banc B2. Le banc B3 (20 parties sur 4 scénarios) et B4 se comptent en heures.

#### Annexe : stories dépassées par une décision plus récente
Aucun choix à faire : le code suit la décision la plus récente. À mettre à jour dans le registre pour ne pas tromper une session future.

| Story | Ce qui est dépassé |
|---|---|
| U-0024, U-0032, U-0033, U-0121, U-0123, U-0133 | taux de retrait, poids du besoin ou prix du jour (remplacés par D-0182, D-0184) |
| U-0026, U-0102, U-0103 | commandes avec prime |
| U-0030 | élasticité des prix |
| U-0038, U-0062 | transition de D-0031 (voir D-0233) |
| U-0045 | conditions de revente |
| U-0056 à U-0059 | six types, placettes, massifs agrégés (D-0187, D-0188, D-0191) |
| U-0025, U-0087, U-0112 | noms de paramètres disparus |
| U-0027 | 57 t au lieu de 48 t |
| U-0110 | coupe hors objectifs refusée (voir D-0226) |
| U-0120, U-0134, U-0152 | écart de prix sec et vert, et rapport de 4,5 : à relire |

Options vues : a) répondre à tout avant de continuer ; b) répondre d'abord à A1, A2, A3, A5, A7, B1 et B2, qui conditionnent B3, et reporter après janvier ce qui est marqué comme tel.
Recommandation du développeur : b, non décidée.

## Closes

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
