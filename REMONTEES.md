# Remontées ouvertes

Écarts trouvés en construisant (spécification muette, ambiguë ou contradictoire,
test qui paraît faux, contrainte intenable). Le fondateur les porte au projet de
spécification, où elles deviennent des questions du registre (CONSTRUCTION.md, règle 4).

## Ouvertes

### Remontée R-55 : une tempête ne fait toujours pas baisser les prix, et la moitié des coupes ne partent pas
Où : D-0337 P5 et P7, I-0061 §2 et §5 (B2), D-0211 T2a, D-0303, D-0307 P4, D-0324 point 4, D-0289 P5.

**D'abord, une erreur dans mes mesures de R-54.** Une partie d'entre elles venait d'un petit bassin d'essai de 25 000 ha. Ses scieries ne peuvent scier que 57 % de ce qu'elles devraient, contre 96 à 104 % dans les bassins du jeu (100 000 ha). Le bois y paraissait donc deux fois plus abondant qu'il ne l'est. Le diagnostic ci-dessous est fait sur les vrais bassins : deux ans, deux parties par région, avec le code d'avant D-0337 puis avec celui d'après.

| | N.-Aquitaine avant | après | Auvergne-Rhône-Alpes avant | après |
| --- | --- | --- | --- | --- |
| Bois offert la première année, face à la récolte de référence | +34 % | +7 % | +38 % | +25 % |
| Bois à scier offert, face à ce que les scieries consomment (1re, 2e année) | 2,0 et 2,2 fois | 1,8 et 1,4 fois | 1,4 et 1,2 fois | 1,3 et 1,1 fois |
| Bois des scieries : coupes sur pied / bord de route / dehors | 61 / 30 / 8 % | 83 / 12 / 5 % | 72 / 15 / 13 % | 79 / 12 / 8 % |
| Lots sur pied de la première année vendus en fin de compte | 36 % | 37 % | 78 % | 78 % |
| Lots vendus à une séance | 17 % | 32 % | 26 % | 32 % |
| Prix du jour après deux ans, face au départ | +7 et +12 % | −3 et +10 % | +4 et +6 % | +2 et +8 % |

**Pourquoi un lot ne se vend pas à une séance (part de tous les lots présentés, après) :**

| | N.-Aquitaine | Auvergne-Rhône-Alpes |
| --- | --- | --- |
| La scierie se tait : ce qu'elle peut payer est sous le plus bas prix gagnant qu'elle a vu | 30 % | 23 % |
| Son offre est sous le prix demandé | 21 % | 21 % |
| Elle a mis son argent de la séance sur d'autres lots | 10 % | 14 % |
| Elle a assez de bois pour le mois | 5 % | 7 % |
| Plus d'argent | 2 % | 2 % |

**Ce que je lis.**
1. **D-0337 a corrigé une bonne part du problème.** Les prix sont à peu près stables, et une séance vend un lot sur trois au lieu d'un sur quatre à six.
2. **En Auvergne-Rhône-Alpes, le marché est presque équilibré.** En Nouvelle-Aquitaine, il reste trop de bois à scier pour les scieries, et six lots sur dix ne partent jamais.
3. **Les scieries ne disent pas leur prix.** I-0061 (B2) leur fait garder le silence quand leur limite est sous le plus bas prix gagnant observé. C'est la première cause d'échec. Le vendeur n'entend aucune offre basse, donc sa mémoire des offres (D-0337 P4) sert peu.

**Les coupes d'un joueur**, au prix minimum proposé par le jeu, quatorze mois après la mise en vente, autorisation comprise :

| | en séance avant | après | de gré à gré avant | après |
| --- | --- | --- | --- | --- |
| Nouvelle-Aquitaine | 13 sur 32 | 18 sur 32 | 2 sur 32 | 3 sur 32 |
| Auvergne-Rhône-Alpes | 9 sur 13 | 7 sur 12 | 2 sur 13 | 6 sur 12 |

L'échantillon est petit. La vente en séance réussit un peu plus d'une fois sur deux. En Nouvelle-Aquitaine, la vente de gré à gré ne trouve presque personne.

**La tempête.** Même partie, avec et sans tempête majeure en janvier de la deuxième année (quatre parties, deux régions, trois essences principales). Le bois tombé représente deux ans et demi à sept ans de récolte. Un an après, le bois sur pied a pris 21 % en moyenne avec la tempête, 4 % sans elle. Deux ans après, 24 % et 17 %. **Une tempête fait donc monter les prix**, alors que D-0211 T2a attend au moins 30 % de baisse. Il reste au sol 69 à 82 % du bois tombé après deux ans. Le prix demandé qui baisse et la limite du bois menacé sont branchés : le blocage est du côté des acheteurs. Le prix du jour ne retient que les ventes conclues.

**Les forêts publiques de Nouvelle-Aquitaine** ne vendent presque plus rien au bord de la route la deuxième année (2 500 m³ par an au lieu de 23 000 la première). Elles ont toujours un lot invendu quelque part, donc elles reportent toutes leurs coupes (D-0337 P5). Une grande forêt publique est traitée comme un petit propriétaire.

**Les joueurs scriptés** (petit bassin de 25 000 ha, dix ans, six parties chacun, départ à 200 000 €, donc à prendre avec prudence) : le destructeur de forêt finit à 274 000 € en médiane, le prudent à 285 000 €. Couper sans replanter ne coûte toujours presque rien en dix ans. Aucun bois ni argent créé ou perdu dans les 24 parties.

**Le prix des forêts** (même petit bassin, 1 369 ventes) : 80 % entre 720 et 14 400 €/ha, pour 90 % attendus. Le prix moyen est de 9 000 €/ha, la médiane de 5 300, pour un repère de 4 850. Le prix moyen sort des ±25 % de D-0303, et D-0307 P4 demande alors de revoir les volumes par hectare ou les prix de départ. À vérifier d'abord sur un bassin de 100 000 ha.

Ce qui est bloqué : T2a, et l'intérêt pour le joueur d'acheter ou de fuir après une tempête.

Options vues, pour le prix :
- (a) **La scierie offre toujours ce qu'elle peut payer**, même sous le plus bas prix gagnant. Les vendeurs entendent des offres basses, ils baissent, et le prix suit. Il faut amender I-0061 B2 et un test du registre.
- (b) **La scierie vise plus bas quand des lots restent sans acheteur.** Elle sait que le vendeur a peu de choix. Il faut dire de combien.
- (c) **Laisser ainsi.** Le prix ne baisse alors que si les scieries gagnent moins.

Options vues, pour les reports : (d) reporter selon la part de lots invendus au lieu du premier lot invendu ; (e) laisser ainsi.

Recommandation du développeur : (a) d'abord, puis remesurer sur 100 000 ha, et (d) pour les forêts publiques. Non décidée.

### Remontée R-56 : le carnet de commandes est construit, sans stock libre, et une commande ne rapporte rien de plus
Où : D-0338, R06-18, U-0140.

Constat. Chaque semaine, les scieries du joueur reçoivent des commandes d'un camion, au prix du jour, à livrer sous quatre semaines. Le joueur accepte ou refuse, dans l'onglet « Carnet ». Trois points restent :
1. **La taille du parc à sciages manque.** D-0338 P3 limite le stock par « le parc à sciages de la ligne », mais aucun paramètre ne la donne. Je n'ai donc construit que le stock des commandes acceptées, qui est borné par elles. Le reste part au comptant le jour même. Le repère du stock stable sur l'année ne peut pas être vérifié.
2. **Accepter une commande ne fait courir qu'un risque.** La prime est à zéro : la commande paie le prix du jour, comme le comptant, mais un retard coûte 10 %. Un joueur qui compte refuse tout, sauf s'il parie sur une baisse des prix.
3. **Les propositions tiennent une semaine**, soit moins d'une demi-heure réelle à la vitesse normale. Un joueur absent les perd toutes.

Ce qui est bloqué : le choix de garder des sciages en stock, et l'intérêt du carnet.

Options vues pour le point 1 : (a) une capacité par ligne, en m³ ou en jours de production, à dire d'expert ; (b) pas de stock libre en janvier.
Options vues pour le point 2 : (a) une petite prime ; (b) garder zéro, mais les clients du comptant achètent moins en hiver, ce qui rend la commande utile ; (c) laisser ainsi.
Options vues pour le point 3 : (a) une consigne « accepter les commandes que ma scierie peut tenir » ; (b) des propositions qui durent plus longtemps.
Recommandation du développeur : (a) aux trois points, non décidée.

Lectures faites, à confirmer :
4. À l'échéance, le client prend et paie ce qui est prêt. La pénalité porte sur la valeur de toute la commande, qui est alors close.
5. Une commande porte sur une famille et une essence. Son prix est la moyenne des qualités sciées la semaine passée.
6. La saison joue aussi sur le volume proposé, en plus de la demande du marché.
7. Une scierie saisie ne reçoit plus de propositions. Si elle change de main, les clients prennent ce qui est prêt, sans pénalité.
8. Seules les scieries du joueur ont un carnet.

### Remontée R-57 : un négociant bot ferait faillite sans avoir rien acheté
Où : D-0340, D-0336, D-0220 N3 et N5, D-0221.

Constat. D-0340 donne tout ce qui manquait pour construire le négociant. Avant de le brancher, j'ai fait son calcul avec les valeurs du fichier, pour le chêne, seul bois qui a un prix à l'exportation :

| Par m³ | |
| --- | --- |
| Prix au port, chêne de troisième qualité ou rebut | 133 € |
| Camion jusqu'au port, 300 km | − 50 € |
| Mise en conteneur | − 6 € |
| Sa marge, 10 % | − 8 € |
| **Le plus qu'il peut payer** | **environ 70 €** |
| Prix de départ du même bois au bord de la route, troisième qualité | environ 155 € |

Il faudrait que le chêne perde plus de la moitié de sa valeur. Pour les autres essences, le prix extérieur est celui du bassin : le transport suffit à l'écarter. Il n'achèterait que le rebut de chêne, moins de 1 % du bois.

Pendant ce temps, il réserve dix conteneurs tous les 30 jours et paie 1 000 € chaque conteneur parti vide (D-0220 N3 et N5). Sa trésorerie de départ, environ 80 000 €, tient huit mois. D-0340 P4 accepte qu'il achète rarement, mais pas qu'il paie pour rien : c'est la condition de réouverture qu'elle prévoit.

Ce qui est bloqué : les négociants bots, puis le métier de négociant du joueur (U-0124). Je n'ai donc pas branché les trois négociants : ils disparaîtraient la première année sans que personne ne les voie.

Options vues :
- (a) **Il ne réserve un départ que quand il a trouvé du bois.** Il ne coûte rien en temps normal et se réveille quand un prix s'effondre. Mais l'effondrement lui-même attend R-55.
- (b) **Une série de prix à l'exportation** par essence et par qualité (Q-0334). C'est la vraie réponse : le négociant vit de l'écart entre deux marchés.
- (c) **Pas de négociant en janvier.**

Recommandation du développeur : (c) pour janvier, puis (a) et (b) ensemble. Non décidée.

### Remontée R-58 : bois invendus, contrats à l'année et plusieurs scieries, lectures à confirmer
Où : D-0337 P2 à P6, D-0339, D-0341, D-0342.

Ce qui est bloqué : rien. C'est construit avec les lectures suivantes, à confirmer ou à corriger.

Réponses aux questions de D-0337 :
1. La baisse de 10 % par séance (D-0307 P2) et la reconstitution obligatoire (D-0066) étaient branchées. La mémoire des offres n'existait que chez les acheteurs : elle existe maintenant chez les vendeurs.
2. Un bois coupé ne comptait jamais comme de l'argent, mais il comptait à son coût même quand il valait moins. Il compte maintenant au plus bas des deux.

Bois invendus :
3. « Invendu » veut dire : déjà passé une fois en séance sans acheteur.
4. Pour un bois menacé, la valeur « s'il n'est pas vendu » est celle qu'il aura à la séance suivante, plus l'attente des équipes. Un lot dont tout le bois est perdu disparaît, et le joueur en est prévenu.
5. **Une offre dérisoire ne fait pas plier un vendeur sous 70 % de l'indice** (`remise_max_proprietaire`), sauf pour un bois menacé. Sans cette limite, un joueur qui offrait 1 € par m³ faisait s'effondrer les prix de ses voisins, puis achetait.
6. Un lot menacé resté invendu bloque aussi les autres coupes de son propriétaire.

Contrats :
7. Une scierie compte sur ses contrats pour le trimestre qui vient, au prorata de ce qui reste à livrer dans l'année.
8. Le bois façonné d'une forêt publique va d'abord à ses contrats, puis aux autres acheteurs.

Plusieurs scieries :
9. **Le transfert entre parcs n'existait pas : il est construit.** Dans l'onglet « Parc », le joueur envoie un tas (une essence, une classe de diamètre) vers une autre de ses scieries. Les camions le prennent comme un autre bois, au même prix, et l'attente de la place d'arrivée le retient.
10. Le diamètre d'un lot est la moyenne des arbres de sa coupe. Le bois acheté au dehors et celui du premier jour n'en ont pas : ils s'affichent « inconnu ».
11. Pour choisir la scierie d'un bois sans destination, le diamètre est ramené au petit bout de la bille, sous écorce.

Boutique :
12. Les textes de D-0342 sont en place. **L'adresse du lien de soutien reste à fournir par le fondateur.**

Options vues pour le point 5 : (a) comme aujourd'hui ; (b) aucune limite, et une réputation qui punit l'offre dérisoire (R07-12), à construire ; (c) ignorer les offres trop basses, sous un seuil à fixer.
Recommandation du développeur : (a), non décidée.

### Remontée R-59 : l'assurance des forêts est construite, lectures à confirmer
Où : U-0153, D-0163 J2, D-0246 P4.

Constat. Le joueur assure une forêt depuis l'onglet « Actions » de sa fiche. Il choisit la formule et le capital, paie une prime par an et reçoit une indemnité après un feu ou une tempête. La décision donne les tarifs et le calcul de l'indemnité, mais pas la vie du contrat. Lectures faites :
1. **Un sinistre partiel est payé en partie.** Une tempête abat souvent une part des arbres seulement. Si 30 % du bois tombe, la surface sinistrée compte pour 30 % de la parcelle.
2. La forêt est couverte dès le jour de la signature, sans délai d'attente.
3. Le contrat dure un an et repart seul. Si la trésorerie ne suffit pas à l'échéance, il s'arrête et le joueur en est prévenu.
4. Arrêté par le joueur, il couvre jusqu'à l'échéance. La prime n'est pas remboursée. Il se termine aussi si la forêt change de main.
5. Le capital se choisit parmi les trois de la grille : 1 000, 2 000 ou 5 000 €/ha. Il peut dépasser la valeur des arbres.
6. L'indemnité tombe le jour du sinistre, et le joueur garde son bois abattu.
7. Les bots n'assurent pas leurs forêts.

Ce qui est bloqué : rien.

Options vues pour le point 5 : (a) comme aujourd'hui ; (b) une indemnité qui ne dépasse pas la valeur des arbres détruits, pour qu'un sinistre n'enrichisse jamais.
Recommandation du développeur : (b), non décidée. Une jeune plantation assurée à 5 000 €/ha peut aujourd'hui rapporter plus que ses arbres ne valent.

### Remontée R-60 : l'aide au renouvellement et le séchage ne peuvent pas encore être construits
Où : U-0154, D-0164 K2, D-0314 P5 ; U-0134, D-0157 P2, D-0243 P6, D-0182.

**L'aide au renouvellement.** Aujourd'hui, l'aide tombe toute seule à chaque replantation (D-0314 P5). La story la remplace par un dossier, pour trois motifs : forêt sinistrée, dépérissante ou pauvre. Il manque :
1. **Le sort des coupes ordinaires.** Une coupe rase suivie d'une plantation n'est dans aucun des trois motifs. Appliquer la story retirerait donc l'aide que tous les propriétaires touchent aujourd'hui.
2. **À quoi l'on reconnaît une forêt dépérissante ou pauvre** dans le jeu, et quels travaux on y paie.
3. **Ce que le dossier demande au joueur**, à part un clic : un délai de réponse, un refus possible ?
4. Le bonus de certification attend la certification des forêts (U-0136).

**Le séchage.** Le séchoir a sa capacité, son cycle et son coût d'énergie. Il manque :
5. **La demande de sciages secs.** D-0182 veut deux produits, avec chacun leur prix né de leur demande. Aucun paramètre ne donne celle du sec. Sans elle, sécher ne rapporte rien.
6. **La place pour sécher.** Le bois sèche 6 à 32 semaines sur le parc à sciages, dont la capacité manque déjà (R-56).
7. La story U-0134 est marquée « à réécrire ».

Ce qui est bloqué : U-0154, U-0134.

Options vues pour l'aide : (a) garder l'aide automatique en janvier, et le dossier plus tard ; (b) le dossier pour les forêts sinistrées seulement, et plus d'aide après une coupe ordinaire.
Options vues pour le séchage : (a) donner la part de la demande de chaque famille de sciages qui exige du sec ; (b) pas de séchage en janvier.
Recommandation du développeur : (a) pour l'aide, (b) pour le séchage, non décidées.

## Closes

### Remontée R-54 : mesures d'équilibre, les coupes se vendent mal et une tempête ne fait pas baisser les prix
Close par D-0337 (2026-12-28). Construit : la limite du bois menacé, les ventes aberrantes jugées entre elles, la mémoire des offres chez les vendeurs, les coupes reportées, et la valeur nette au plus bas. Le diagnostic demandé et les nouvelles mesures sont dans R-55 : une tempête ne fait toujours pas baisser les prix. Les lectures sont dans R-58.

### Remontée R-53 : plusieurs scieries, lectures à confirmer
Close par D-0341 (2026-12-28), construite : un bois sans destination va à la plus proche des scieries qui peut le scier, et le joueur envoie des grumes d'un parc à l'autre. Les autres lectures sont confirmées.

### Remontée R-52 : contrats, bois façonné des forêts publiques, cartes et boutique ; mesures et lectures à confirmer
Close par D-0339 et D-0342 (2026-12-28), construites : 0,89 est au fichier, un contrat se juge sur l'année, sa durée est un paramètre, la carte du jour change à minuit à Paris, et la boutique a ses textes et ses prix. Il manque l'adresse du lien de soutien.

### Remontée R-51 : le négociant, ce qui manque encore après D-0336
Close par D-0340 (2026-12-28). Les règles pures sont écrites. Le négociant n'est pas branché : son calcul est dans R-57.

### Remontée R-50 : le carnet de commandes n'a pas de commandes
Close par D-0338 (2026-12-28), construite sauf le stock libre de sciages, dont la capacité manque (R-56).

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
