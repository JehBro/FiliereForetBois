# Remontées ouvertes

Écarts trouvés en construisant (spécification muette, ambiguë ou contradictoire,
test qui paraît faux, contrainte intenable). Le fondateur les porte au projet de
spécification, où elles deviennent des questions du registre (CONSTRUCTION.md, règle 4).

## Ouvertes

### Remontée R-21 : onze réponses pour enchaîner la forêt, les ventes, les chantiers et la scierie (T9)
Où : D-0101 (R06-03), D-0131 (points 4, 15 et 28), D-0144, D-0184, D-0235, D-0247, D-0281, D-0285, D-0286 ; fichier v2026-12-23.16 ; lot T9 (`tests/partie-assemblee`).
Constat : toutes les règles existent, mais une année complète s'arrête faute des valeurs ci-dessous. Chaque point donne une proposition, non décidée. « Sans source » veut dire : ordre de grandeur du développeur, à entrer comme tel dans le fichier.

1. **Coût de transformation (`cout_transformation_m3`).** Un seul coût par m3 et par ligne (D-0101), jamais chiffré. Il sert aussi à calculer la trésorerie de départ (6 mois de charges) et le plancher (3 mois).
   Proposition, en € par m3 scié : grande ligne 30, moyenne 45, petite à ruban 60. Source : M. Chalayer pour Pro Silva, https://prosilva.fr/files/4-Maurice_Chalayer_Transformation_des_Gros_Bois_resineux.pdf (canter 27 à 32, ruban 54 à 65 ; chiffres d'environ 2012, non réévalués). La ligne moyenne est le milieu, sans source.

2. **Coupe finale (`diametre_exploitabilite_cm`).** Sans elle, les bots ne font que des éclaircies. Mon estimation, sur la Nouvelle-Aquitaine : la moitié de la récolte de référence, donc des scieries à court de bois.
   Proposition : une unité régulière est mûre quand la moyenne de ses diamètres, pondérée par le volume, atteint le bas de la fourchette recommandée. Quand son propriétaire décide de couper, il fait alors la coupe finale au lieu d'une éclaircie. Valeurs en cm (SRGS d'Occitanie, partie 2, https://draaf.occitanie.agriculture.gouv.fr/IMG/pdf/07_srgs_partie2_objectifs_methode_gestion.pdf) : chênes 55, chêne pubescent 40, hêtre 50, frêne 50, châtaignier 30, douglas, épicéa, sapin et mélèze 50, pin laricio 50, pin maritime 45, pin sylvestre 40, peuplier 35. Charme et autres feuillus : 40, sans source.
   Taillis : coupé à 30 ans (le même document donne 20 à 40 ans selon l'essence).

3. **Après la coupe finale.** Le registre oblige à reconstituer (D-0066) mais ne dit pas ce que font les bots, ni ce que coûte une plantation.
   a) L'unité repart à l'âge zéro, même type et mêmes essences. Résineux et peuplier sont plantés et payés (`cout_plantation_ha`), les feuillus se régénèrent seuls.
   b) Tous se régénèrent seuls et gratuitement.
   Recommandation : a). Il faut un chiffre pour `cout_plantation_ha` : je n'en ai pas trouvé dans le registre. En attendant, b) permet de tourner.

4. **Forêts publiques, A3 et A4 : rythme et canaux de vente.** Les parts des forêts publiques sont connues (36 % en séance, 54 % de gré à gré, I-0061 §8) ; il reste 10 % sans destination. Elles suivent leur aménagement, mais sans rythme de coupe chiffré (`taux_5_ans` ne va que de A1 à A4). Pour A3 et A4, aucune part.
   Proposition : forêts publiques au même rythme que A3 et A4 (80 % des unités en 5 ans, sans source) ; les 10 % restants vont en séance ; A3 et A4 vendent tout en séance, A1 et A2 tout de gré à gré (parts sans source). Un invendu de séance passe de gré à gré (déjà décidé).

5. **Dates des séances de vente.** Décidé : deux grandes, au printemps et à l'automne, plus une par mois (D-0144).
   Proposition : la séance du mois a lieu le premier mardi ; avril et octobre sont les deux grandes. Les lots publics n'y sont proposés qu'en avril et en octobre, les autres chaque mois.

6. **À quoi sert chaque essence.** L'inventaire distingue 18 essences, les tables de prix et de rendement en couvrent une partie.
   Proposition, faute de séries propres :

   | Essence | Prix sur pied | Sciages vendus | Rendement | Dégradation | Densité verte |
   |---|---|---|---|---|---|
   | Épicéa, sapin, autres résineux | le sien ; autres : épicéa | sapin-épicéa | 0,62 | épicéa-sapin | épicéa-sapin |
   | Douglas, mélèze | douglas | douglas | 0,62 | douglas-mélèze | douglas |
   | Pin maritime, sylvestre, laricio, autres pins | le sien ; autres : laricio | pin maritime | 0,45 | pins | maritime, sinon sylvestre |
   | Chênes rouvre et pédonculé | chêne | chêne | 0,43 | chêne-châtaignier | chêne |
   | Châtaignier, frêne | le sien | hêtre plots | 0,43 | chêne-châtaignier | châtaignier ; frêne : chêne |
   | Hêtre | hêtre | hêtre plots | 0,53 | hêtre-peuplier | hêtre |
   | Peuplier | peuplier | peuplier | 0,53 | hêtre-peuplier | peuplier |
   | Chêne pubescent, charme, autres feuillus | bois d'industrie (point 7) | aucun | aucun | hêtre-peuplier | chêne |

   Qualité du bois et choix des sciages : Q1 et Q2 donnent le meilleur choix coté, Q3 le moins bon. Le rebut n'est pas scié.

7. **Bois d'industrie et d'énergie.** Trois acheteurs sont décidés, sans prix ni volume.
   Proposition : tout le bois de moins de 20 cm (résineux) ou de 30 cm (feuillus), les taillis et les essences sans sciage partent en industrie-énergie, à 41,7 €/t bord de route (CEEB, 3e trimestre 2025, bois bord de route non broyé, https://ceeb-71.webself.net/file/si588467/download/CEEB_Site%20web%20_2025_T3_sciages%20et%20bois%20energie-fi36551020.pdf). Seuils de diamètre sans source. Les trois acheteurs prennent :
   a) tout ce qui est offert, à ce prix ;
   b) un volume plafonné, et le reste attend.
   Recommandation : a) pour commencer, b) quand un volume par usine sera connu.
   Même question pour les connexes : ces trois acheteurs les prennent-ils au prix de référence ? Je recommande oui.

8. **Équipes des entreprises de travaux (`equipes_par_etf`).** Le nombre d'entreprises est décidé, pas leur taille.
   Proposition : une équipe chacune, puis une de plus à tour de rôle jusqu'à couvrir la récolte de référence du bassin avec 20 % de marge (la même marge que la flotte de camions).

9. **Mécanisable ou câble, et desserte.** `cout_abattage_debardage` et `niveaux_desserte` existent, mais rien ne dit quelle unité relève de quoi.
   Proposition : câble quand la pente dépasse 30 % (dernière borne de `points_exploitabilite`), sinon mécanisable ; desserte « route empierrée » en exploitabilité facile, « piste » en moyenne, « aucune » au-delà.

10. **Région du tutoriel (D-0286).** Elle est imposée et identique pour tous, mais pas nommée.
    Proposition : Bourgogne-Franche-Comté, qui mêle feuillus et résineux, plaine et montagne, avec 9 scieries.

11. **Taille des scieries (`scieriesBotsDeDepart`, D-0285 point 6).** Elles couvrent « la consommation du bassin ». Je les ai calées sur la récolte de référence, qui compte aussi le bois d'industrie et de feu.
    Mesure d'essai (10 000 ha de Nouvelle-Aquitaine, valeurs ci-dessus, 4 ans) : la récolte tient, environ 47 000 m3 par an pour 36 100 de référence, mais un quart à un tiers seulement est sciable. Les scieries manquent donc de bois presque toute l'année et le transporteur, dont la flotte suit les scieries, perd de l'argent.
    a) Caler les scieries sur la seule part sciable de la récolte de référence (part à donner par région).
    b) Garder la récolte entière : des scieries surdimensionnées, qui se disputent le bois et en importent plus tard.
    Recommandation : a).

Ce qui est bloqué : 9 des 12 tests du lot T9, puis les bancs B2 complet et B3, donc la version publiable (D-0177). Les modules se construisent en attendant : ils lisent ces valeurs par leur nom et refusent de tourner si elles manquent.
Options vues :
- a) Prendre ces propositions comme valeurs de départ, marquées « sans source » quand c'est le cas, et les corriger au calage B3.
- b) Attendre une source pour chacune. Plus solide, mais la partie complète et B3 attendent d'autant.
Recommandation du développeur, non décidée : a), avec 3 b) tant que le coût de plantation n'est pas connu.

## Closes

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
