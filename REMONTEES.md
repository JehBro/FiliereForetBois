# Remontées ouvertes

Écarts trouvés en construisant (spécification muette, ambiguë ou contradictoire,
test qui paraît faux, contrainte intenable). Le fondateur les porte au projet de
spécification, où elles deviennent des questions du registre (CONSTRUCTION.md, règle 4).

## Ouvertes

### Remontée R-50 : le carnet de commandes n'a pas de commandes
Où : U-0122, D-0243, D-0244 P3, D-0326 P7 ; paramètres `taux_confirmation`, `penalite_retard`.

Constat. Les contrats d'approvisionnement sont construits, pas le carnet de commandes d'une scierie. Le registre dit ce qui arrive à une commande (elle est confirmée sept fois sur dix, un retard coûte 10 %), mais pas d'où elle vient. Il manque :
1. **À quel rythme les clients commandent.** `frequence_commandes` a été retiré par D-0244 P3.
2. **La taille d'une commande**, et le produit demandé (essence, qualité, famille de sciages).
3. **Le délai de livraison.** `delai_commande` a été retiré par la même décision.
4. **Le prix** : celui du jour, ou un peu mieux pour qui s'engage à livrer à date.
5. **Un stock de sciages.** Aujourd'hui les planches se vendent le jour où elles sont sciées. Sans stock, livrer en retard ou d'avance n'a pas de sens.
6. **Ce que fait un retard au-delà de la pénalité.** La réputation (U-0114) n'est pas branchée.

Ce qui est bloqué : le carnet de la scierie du joueur, son onglet au marché, et le choix entre scier pour une commande et scier pour le marché du jour.

Options vues :
- (a) **Carnet simple.** Chaque semaine, la scierie du joueur reçoit quelques propositions, pour une part à fixer de sa production de la semaine, dans les bois qu'elle scie déjà. Délai de quelques semaines, prix du jour plus une petite prime. Il faut trois valeurs (part, délai, prime) et un stock de sciages par famille. Le joueur doit choisir ses bois en fonction de ses commandes.
- (b) **Carnet complet**, avec des clients nommés, chacun sa mémoire des retards. Plus vivant, mais il faut aussi la réputation et des profils de clients. Peu probable avant fin janvier.
- (c) **Pas de carnet en janvier.** Les sciages se vendent au jour le jour, comme aujourd'hui, et le contrat d'approvisionnement reste le seul engagement.

Recommandation du développeur : (a). C'est le plus court chemin vers une vraie décision de scieur : que scier cette semaine, et avec quel bois ? Non décidée.

### Remontée R-51 : le négociant, ce qui manque encore après D-0336
Où : D-0336, D-0290 P3, U-0124.

Constat. Le bois au bord de la route existe maintenant, et le négociant pourrait l'acheter. Trois points l'arrêtent encore :
1. **Sa trésorerie de départ.** Un bot part avec six mois de charges d'avance. Un négociant n'a ni machine ni salarié dans le fichier : il partirait avec zéro.
2. **Ses qualités.** Il raisonne en A, B, C, D ; le jeu connaît trois qualités à scier et le rebut. Lecture naturelle, à confirmer : A = première qualité, B = deuxième, C = troisième, D = rebut.
3. **La distance du port.** Lecture naturelle, à confirmer : `distance_exterieur_km`, comme pour les autres échanges avec l'extérieur.

À savoir : avec le chêne C et D exporté à 133 €/m³ au port, un chêne payé plus cher que cela au bord de la route ne lui laisse rien. Il n'achèterait donc presque jamais aux prix de départ, ce que D-0336 accepte.

Ce qui est bloqué : les négociants bots, puis le métier de négociant du joueur (U-0124).

Options vues pour le point 1 :
- (a) Une somme de départ fixe, en paramètre.
- (b) De quoi payer un nombre donné de mois d'achats, comme le scieur joueur (D-0289 P2). Il faut alors dire quel volume il vise par mois.

Recommandation du développeur : (a), plus simple à régler. Non décidée.

### Remontée R-52 : contrats, bois façonné des forêts publiques, cartes et boutique ; mesures et lectures à confirmer
Où : D-0335, D-0336, D-0144 P4 et P8, D-0292 P3, D-0329 P2 et P3, D-0312, U-0122.

**Mesure des feux.** Avec 0,95 d'extinction les jours de danger extrême, un feu brûle 6,8 ha en moyenne en Nouvelle-Aquitaine ces jours-là, et 1,9 ha les autres jours (6 000 feux d'essai). Pour atteindre les 14 ha de 2022, il faut environ 0,89. Le code garde la valeur du fichier.

**Mesure du bois façonné.** Sur trois ans et 100 000 ha, 89 % du bois à scier que les forêts publiques vendent au bord de la route va à des scieries en Nouvelle-Aquitaine, 83 % en Auvergne-Rhône-Alpes. Le reste n'a pas trouvé preneur à temps et part à l'industrie. Dans un petit bassin de 25 000 ha en Nouvelle-Aquitaine, avec deux scieries, plus de la moitié part à l'industrie : une scierie y achète chaque mois dans une limite vite atteinte.

**Mesure des contrats.** Plus de la moitié des contrats s'arrêtent dès leur premier trimestre. Une forêt publique promet sa récolte moyenne, mais ses coupes tombent quand elles tombent. Elle manque un trimestre, paie, et le contrat baisse à ce qu'elle a livré, parfois à zéro. J'ai essayé de ne lui laisser promettre que du bois déjà coupé : il ne se signe alors presque plus rien.

Ce qui est bloqué : rien. Trois points sont à trancher :
1. **Entrer 0,89 au fichier** pour `chance_extinction_danger_extreme` ? Recommandé.
2. **Comment garder des contrats en vie ?** (a) Laisser ainsi : le contrat est risqué, on le voit. (b) Juger la livraison sur l'année au lieu du trimestre : les à-coups se compensent. (c) Laisser la forêt publique avancer ou retarder ses coupes pour tenir ses contrats. Recommandation du développeur : (b), le plus simple. Non décidée.
3. **La durée des contrats** (un à trois ans) est écrite dans I-0043, sans paramètre au fichier. Peut-elle y entrer ?

Lectures faites, à confirmer ou à corriger.

Contrats :
4. Seules les forêts publiques vendent par contrat, puisque les propriétaires privés ne vendent que sur pied. Le joueur sans scierie peut vendre son bois coupé par contrat ; le joueur scieur peut en acheter.
5. Le prix est celui du bois sur pied, plus la coupe et le débardage au coût moyen du bassin.
6. Un lot livré n'est pas partagé : ce qui dépasse le trimestre compte pour le suivant.
7. Une scierie du bassin signe toujours pour un an : rien ne dit quand elle préférerait trois ans.
8. La pénalité d'un trimestre mal livré est celle de la rupture, 10 % de la valeur manquante.
9. Le contrat suit la scierie si elle change de propriétaire. Il s'éteint sans pénalité si elle ferme.

Bois et exportations :
10. Un lot public façonné dont personne ne veut part à l'industrie juste avant de perdre une classe de qualité.
11. Une scierie qui achète dehors paie le prix de référence du bassin ; le prix au port ne sert qu'à l'exportation du chêne.
12. Quand le danger de feu change la taille des feux, leur nombre s'ajuste : la surface brûlée en moyenne reste celle du fichier.

Fiches et cartes :
13. Les titres des fiches de remplissage sont les exemples de notions de B-0003, soit 54 fiches. Leurs niveaux varient, sinon toutes les cartes seraient très rares.
14. La carte du jour est toujours une carte qui manque encore. Le jour change à minuit, heure universelle.
15. Une fiche est « lue jusqu'au bout » quand sa dernière ligne passe à l'écran, quel que soit le niveau choisi.

Boutique :
16. Tant que `lien_soutien` est vide, la dernière fenêtre remercie sans la phrase qui annonce le lien. Un prix vide s'affiche « prix pas encore fixé ». **L'adresse et les prix sont à fournir par le fondateur.**
17. Le joueur ne compte qu'une fois par étape : c'est son navigateur qui s'en souvient, le serveur ne garde que des nombres.

### Remontée R-53 : plusieurs scieries, lectures à confirmer
Où : D-0329 P5, D-0256, D-0315 P3, D-0289 P2, D-0144.

Constat : D-0329 P5 permet au joueur d'avoir plusieurs scieries et lui fait choisir, à l'achat d'une coupe, celle qui reçoit le bois. Elle ne dit rien des cas ci-dessous.

Ce qui est bloqué : rien. C'est construit avec les lectures suivantes, à confirmer ou à corriger :
1. **Le bois sans destination** (ses propres forêts, un bois acheté avant d'avoir une scierie, une scierie perdue entre-temps) va à la plus proche de ses scieries.
2. **Les consignes d'achat, de stock et de stock d'hiver** se règlent scierie par scierie. Vendre ses coupes, trier ses bois et faire tourner ses camions restent réglés une fois pour toutes. Une scierie qu'il vient d'acheter part des consignes par défaut.
3. **Ses scieries ne se font pas concurrence.** Quand deux d'entre elles veulent le même lot, seule la plus haute des deux offres compte.
4. **La caisse est commune.** La somme que chacune garde pour ses achats et ses charges s'additionne.
5. **La saisie** prend les scieries dans l'ordre d'achat, comme les forêts, et s'arrête dès que le retard est couvert.
6. **La trésorerie de départ d'un scieur** ne se touche qu'une fois, à la première scierie.
7. **Un contrat d'approvisionnement** reste attaché à sa scierie : il est repris avec elle.

Options vues pour le point 2 : (a) comme aujourd'hui ; (b) tout régler une seule fois, plus simple, mais une petite scierie de chêne et une ligne de résineux achèteraient alors le même bois ; (c) tout régler scierie par scierie, camions compris, ce qui double les écrans.
Recommandation du développeur : (a), non décidée.

### Remontée R-54 : mesures d'équilibre, les coupes se vendent mal et une tempête ne fait pas baisser les prix
Où : D-0327 point 2, D-0324 points 4 et 7, D-0331 point 9, D-0211 (T2a, T2d), D-0289 P5, D-0294 P3, banc B6.

**Conditions.** Nouvelle-Aquitaine, 50 000 ha, dix ans, 20 parties sans joueur et 20 par joueur scripté. Les autres mesures ont été faites sur 25 000 ha. Le Grand Est n'a pas été mesuré sur 20 parties.

**Ce qui va.** Aucun bois ni argent créé ou perdu dans les 80 parties, aucune partie bloquée. 2,9 % des scieries ferment par an, juste sous les 3 à 5 % attendus.

**1. Les coupes trouvent peu d'acheteurs.** Sur deux ans, 16 à 28 % des lots mis en vente trouvent preneur (huit parties, deux régions ; un lot remis en vente compte de nouveau, et les lots façonnés des forêts publiques sont compris parmi ceux mis en vente). Le joueur le subit aussi : au prix minimum proposé par le jeu, dix mois après la mise en vente :

| | en séance | de gré à gré |
| --- | --- | --- |
| Nouvelle-Aquitaine | 12 vendues sur 36 | 4 sur 36 |
| Grand Est | 10 sur 36 | 2 sur 36 |

Le joueur vendait 24 coupes à la fois, ce qui pèse sur un petit bassin.

**2. Une tempête ne fait pas baisser le prix du bois sur pied.** Sur 19 tempêtes majeures, deux ans après, les prix ont monté de 14 à 46 %, à peu près comme sans tempête. Après Klaus, le pin maritime a perdu près de 60 % (T2a demande au moins 30 % de baisse). Il reste au sol 81 % du bois tombé (66 à 93 %), alors qu'après Klaus les deux tiers ont été récoltés en trois ans environ (T2d, T2e).

Cause, au sens de D-0324 point 7 : je penche pour un mécanisme faux. Le prix du jour est la moyenne des ventes conclues. Un lot resté sans acheteur ne compte pas. Le prix ignore donc l'abondance, alors que D-0324 point 4 veut un bois sur pied formé par l'offre et la demande.

**3. Le destructeur de forêt gagne autant que le prudent.** Partis de la même somme, ils finissent à 302 000 € et 294 000 € (valeur nette médiane, dix ans). Couper tout sans replanter ne coûte donc rien au joueur en dix ans.

**4. Le prix des forêts.** 78 % des ventes de forêts sont entre 720 et 14 400 €/ha, pour 90 % attendus. Tout l'écart est au-dessus.

Ce qui est bloqué : rien, mais ces points pèsent sur l'intérêt du jeu pour un propriétaire.

Options vues, pour les points 1 et 2 :
- (a) Un vendeur bot baisse son prix demandé à chaque fois que son lot revient sans acheteur. Le prix du jour suit les ventes conclues plus bas. Il faut dire de combien et jusqu'où.
- (b) Le prix du jour baisse avec la part des lots restés sans acheteur. Plus direct, mais il faut une élasticité, donc une source.
- (c) L'extérieur achète aussi des coupes sur pied quand elles sont moins chères. Cela vide le bassin sans corriger le prix.

Recommandation du développeur : (a), qui imite un vendeur réel et ne pose pas de borne, puis refaire la mesure. Non décidée. Pour le point 3, je recommande de vérifier d'abord avec l'étape (a) : le destructeur vend au premier prix venu, il serait le plus touché.

## Closes

### Remontée R-49 : le négociant ne peut pas encore être construit
Close par D-0336 (2026-12-28). Construit : les forêts publiques vendent 47 % de leurs lots coupés, au bord de la route, et le chêne exporté est payé au prix du port. Ce qui manque encore au négociant est dans R-51.

### Remontée R-48 : taille des feux, valeurs proposées et lectures à confirmer
Close par D-0335 (2026-12-28), construite : les trois valeurs proposées sont au fichier, le repère de 20 000 ha est retiré, et un départ s'éteint plus difficilement les jours de danger extrême. Les lectures 5 à 13 sont confirmées. La mesure demandée pour le Sud-Ouest est dans R-52.

### Remontée R-47 : D-0332 et D-0333 sont construites ; des feux rares mais immenses, un test contredit, lectures à confirmer
Close par D-0334 (2026-12-28), construite : un feu démarre sur une partie de la parcelle et peut être éteint à son départ, une petite chance d'arrêt existe entre deux parcelles sans route ni piste, et les massifs de pin maritime de Nouvelle-Aquitaine sont équipés contre le feu dès la création du bassin. Le test corrigé passe, `taux_reduction_hiver` est retiré, et les deux constantes sont devenues des paramètres. Les lectures 5 à 16 sont confirmées. Agrandir sur un terrain voisin attend après janvier. Mesure de la taille des feux et valeurs proposées dans R-48.

### Remontée R-46 : le dépôt, le feu et les pertes sont branchés ; lectures à confirmer
Close par D-0333 (2026-12-28), construite : le dépôt est un terrain et un équipement, le joueur peut en avoir plusieurs, en forêt ou non, les agrandir, les revendre et les financer par un prêt, et la banque peut les saisir. Le feu passe à toutes les voisines sous le vent, et les secours peuvent l'arrêter sur une route. Les autres lectures sont confirmées. Reste le négociant (point 3). Mesures et lectures nouvelles dans R-47.

### Remontée R-45 : pistes fermées en période humide, les scieries du bassin manquent de bois
Close par D-0332 (2026-12-28), construite : places de dépôt limitées au bord des routes, bois bloqué sur les pistes et montré au joueur, desserte à renforcer, chantiers arrêtés en période humide et en danger de feu extrême, scieries qui font du stock avant la période humide. Mesures dans R-47.

### Remontée R-44 : les règles déjà décidées sont branchées (D-0327) ; ce qui leur manque et les lectures à confirmer
Close par D-0331 (2026-12-25), construite : bois tombé estimé à sa qualité d'arrivée, bords de tempête, feu qui se propage, scolytes du sapin et des pins, replantation après un sinistre, pertes reportées, impôt des entreprises de travaux et des transporteurs, camion gagé, dégagement décidé par le joueur. Le prix du bois d'industrie et le scénario du dehors attendent Q-0334. Le vol en réseau passe après janvier. Restent à mesurer : les chablis contre le scénario Klaus sur 20 graines, et la mémoire du serveur en ligne. Lectures nouvelles dans R-46.

### Remontée R-42 : le dépôt du joueur (V5) n'a pas assez de règles pour être construit
Close par D-0330 (2026-12-25), construite pour le joueur dans `depot-du-joueur.ts` et `stocks-et-transport.ts` : pistes fermées aux grumiers en période humide, dépôt posé sur la carte, destination dans la consigne C4, vente au dépôt. Reste le négociant (point 3). Effet mesuré dans R-45, lectures dans R-46.

### Remontée R-43 : textes et contenus qui manquent pour les cartes (V13), l'encyclopédie (V12) et l'inscription (V14)
Close par D-0329 (2026-12-25), le réglage « animations » est construit. Encyclopédie et cartes avec du texte de remplissage, une carte par fiche ; le joueur choisit la scierie qui reçoit une coupe, chacune a ses consignes. Le texte des conditions d'utilisation vient du projet de spécification.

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
