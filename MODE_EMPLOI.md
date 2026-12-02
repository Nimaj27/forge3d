<!-- Fichier généré : ne pas le modifier à la main. Le texte se rédige dans docs/mode-emploi/, les listes viennent du code. Régénérer avec « npm run guide ». -->

# Forge3D — Mode d’emploi

**Version 1.4.0** · mis à jour le 2 décembre 2026 · https://forge3d.web.app

Forge3D crée des fichiers **STL** prêts à imprimer en 3D, directement dans le navigateur, sur
ordinateur comme sur téléphone. Toutes les mesures sont en **millimètres**.

> Ce mode d’emploi suit l’application : les listes (modèles et réglages, imprimantes, formes,
> outils, raccourcis, nouveautés) sont tirées directement du code à chaque nouvelle version.

## Sommaire

- [Démarrer](#démarrer)
- [Partir d’un modèle](#partir-dun-modèle)
- [L’éditeur](#léditeur)
- [L’atelier : modéliser avec des formes](#latelier--modéliser-avec-des-formes)
- [Le croquis 2D](#le-croquis-2d)
- [La découpe laser](#la-découpe-laser)
- [Créer avec l’IA](#créer-avec-lia)
- [Mes projets](#mes-projets)
- [Imprimer](#imprimer)
- [Raccourcis clavier](#raccourcis-clavier)
- [Installer l’application et travailler hors ligne](#installer-lapplication-et-travailler-hors-ligne)
- [Nouveautés](#nouveautés)
- [Annexe : réglages de chaque modèle](#annexe--réglages-de-chaque-modèle)
- [Annexe : réglages des modèles laser](#annexe--réglages-des-modèles-laser)

## Démarrer

1. Ouvrez https://forge3d.web.app (ou l’application installée, voir
   [Installer l’application](#installer-lapplication-et-travailler-hors-ligne)).
2. Choisissez votre **imprimante** dans l’en-tête : Forge3D vérifie que chaque pièce tient sur son
   plateau.
3. Partez d’un **modèle** prêt à régler, modélisez librement dans l’**atelier**, ou décrivez votre
   objet à l’**IA**.
4. Contrôlez les **vérifications avant impression**, puis **exportez le STL** et ouvrez-le dans le
   logiciel de découpe de votre imprimante.

Aucun compte n’est nécessaire pour créer et exporter. Un compte Google sert seulement à enregistrer
vos projets en ligne et à utiliser l’IA.

### Les écrans

| Écran | Adresse directe |
|---|---|
| [Modèles](#partir-dun-modèle) | forge3d.web.app/modeles |
| [Éditeur](#léditeur) | forge3d.web.app/editeur |
| [Atelier](#latelier--modéliser-avec-des-formes) | forge3d.web.app/atelier |
| [Créer avec l’IA](#créer-avec-lia) | forge3d.web.app/ia |
| [Mes projets](#mes-projets) | forge3d.web.app/projets |

Sur téléphone, la barre du bas donne accès à **Modèles**, **Atelier**, **IA** et **Projets** ;
l’éditeur s’ouvre quand vous choisissez un modèle.

### Imprimantes

| Imprimante | Volume d’impression (X × Y × Z) | Avec les deux buses |
|---|---|---|
| Flashforge Adventurer 5M Pro (par défaut) | 220 × 220 × 220 mm | — |
| Bambu Lab A1 | 256 × 256 × 256 mm | — |
| Bambu Lab A1 mini | 180 × 180 × 180 mm | — |
| Bambu Lab X2D | 256 × 256 × 260 mm | 235,5 × 256 × 256 mm |
| Prusa MK4 | 250 × 210 × 220 mm | — |
| Personnalisée | volume que vous saisissez | — |

Le choix est mémorisé sur l’appareil. **Personnalisée** permet de saisir le volume d’impression de
n’importe quelle autre imprimante.

## Partir d’un modèle

L’écran **Modèles** présente des objets tout prêts, entièrement réglables. Tapez quelques lettres
dans **Rechercher un modèle** pour filtrer la liste, puis touchez une carte : le modèle s’ouvre dans
l’[éditeur](#léditeur). L’onglet **Découpe laser** présente les modèles à découper au laser
(voir [la découpe laser](#la-découpe-laser)).

| Modèle | Pour faire | Sections de réglages |
|---|---|---|
| [Trophée](#trophée) | Socle gravé + bouclier, blason, banderole | Socle : inscription · Bouclier : banderole et blason · Dimensions |
| [Plaque gravée](#plaque-gravée) | Texte, logo, trous de fixation | Plaque · Texte · Logo |
| [Porte-clés](#porte-clés) | Prénom, forme, anneau | Forme · Texte et motif · Anneau |
| [Boîte à couvercle](#boîte-à-couvercle) | Dimensions intérieures, jeu | Boîte · Couvercle |
| [Support téléphone](#support-téléphone) | Angle, largeur, passe-câble | Support · Passe-câble |
| [Image en relief](#image-en-relief) | Logo ou photo en 3D | Image · Plaque de fond |

Chaque réglage (valeur par défaut, valeurs possibles) est détaillé en annexe :
[réglages de chaque modèle](#annexe--réglages-de-chaque-modèle).

Les textes en relief utilisent l’une des polices embarquées :

- Cinzel Black (classique)
- Inter Bold (moderne)
- Bebas Neue (sport)
- Roboto Slab Bold (robuste)

## L’éditeur

L’éditeur s’ouvre quand vous choisissez un modèle (ou avec **Ajuster dans l’éditeur** depuis l’IA).
Il réunit trois zones :

- **Pièces du projet** : les pièces imprimées séparément et leurs éléments. Touchez un élément pour
  le sélectionner.
- **Aperçu 3D** : l’objet posé sur le plateau de votre imprimante. Faites glisser pour tourner
  autour, utilisez la molette ou pincez pour zoomer.
- **Réglages et propriétés** : les réglages du modèle, ou les propriétés de l’élément sélectionné.

Sur téléphone, l’aperçu occupe le haut de l’écran et les panneaux **Éléments**, **Propriétés** et
**Impression** s’affichent en dessous.

### Régler le modèle

Les réglages sont rangés par sections (par exemple *Forme*, *Texte*, *Anneau*) ; chaque changement
s’applique aussitôt à l’aperçu. **Détacher du modèle (édition libre)** transforme le modèle en
objets ordinaires, modifiables un par un ; ses réglages ne sont alors plus proposés.

Les boutons **Annuler** et **Rétablir** de l’en-tête (ou `Ctrl + Z` / `Ctrl + Maj + Z`) reviennent
sur chaque modification.

### Importer un fichier 3D (STL, 3MF)

Un modèle téléchargé (MakerWorld, Printables…) ou exporté d’un autre logiciel s’ajoute au projet
avec le bouton **Fichier 3D (STL, 3MF)**, ou en déposant le fichier sur l’aperçu. La fenêtre
d’import indique :

- les **unités** : un 3MF les donne ; un STL n’en a pas. S’il paraît minuscule, Forge3D propose de le
  convertir depuis les **centimètres** ou les **pouces** ;
- la **réparation** faite automatiquement : trous bouchés, faces retournées, triangles en double ;
- pour un 3MF à plusieurs objets : les **objets à garder**, et **Une pièce par objet** ou **Tout dans
  une pièce** ;
- avec un module multicolore : chaque **couleur du fichier** (les filaments d’un 3MF de Bambu Studio)
  reliée à un **emplacement de l’AMS**, avec un avertissement si la couleur n’est pas chargée.

Le modèle est posé à plat et centré. Il se modifie **en entier** : **Échelle** ou dimensions
(**Garder les proportions**), **Poser sur une face** (sa plus grande face va sur le plateau),
**Pivoter de 90°**, position, filament, ou **Trou** pour creuser sa forme dans un autre élément. Ses
cotes internes ne se modifient pas : pour le personnaliser, ajoutez-lui du texte, des formes ou des
trous. Importé dans un modèle réglable, il le détache de ses réglages.

### Vérifications avant impression

Forge3D contrôle chaque pièce comme le ferait un logiciel de découpe :

- **Plateau** : la pièce tient-elle sur le plateau de l’imprimante choisie ?
- **Maillage** : étanche et d’un seul bloc ?
- **Pose** : la pièce repose-t-elle à plat sur le plateau ?
- **Surplombs** : faudra-t-il des supports ?
- **Détails fins** : y a-t-il des parties plus fines que 0,4 mm (la largeur d’une buse standard) ?

Le résultat s’affiche en vert (**Prêt à imprimer**), orange (**À vérifier**) ou rouge
(**À corriger**). Certaines lignes proposent une correction en un clic : **Coucher la pièce**,
**Pivoter de 90°** ou **Poser sur le plateau**. Les modèles ajoutent leurs propres contrôles, comme
le jeu entre le tenon et la mortaise du trophée.

### Orientation d’impression

Dans les propriétés d’une pièce, **Orientation d’impression** vaut **Telle quelle** ou **Couchée sur
le dos** : la pièce est alors basculée pour être imprimée à plat, face avant vers le haut. Le STL
est exporté directement dans cette position.

### Couleurs et pauses

La barre **Couleurs par couche**, sous l’aperçu, permet d’imprimer une pièce en plusieurs couleurs
avec un seul extrudeur :

1. Touchez une pastille pour choisir la couleur de chaque tranche (l’aperçu se colore).
2. **Ajouter une pause** : saisissez la hauteur (en mm) où changer de filament. Forge3D la cale sur
   le sommet de la couche suivante et affiche **Pause à … mm**.
3. Dans votre logiciel de découpe, ajoutez une pause (ou un changement de filament) à chacune de ces
   hauteurs. Le fichier `LISEZMOI.txt` du projet téléchargé les rappelle.

### Plusieurs couleurs avec un module multicolore (AMS)

Avec un module qui change de filament tout seul (AMS de Bambu Lab, sur la **Bambu Lab X2D** par
exemple), ouvrez **Imprimante et filaments** (le bouton de l’imprimante, en haut de l’écran ; sur
téléphone, l’onglet **Impression**) :

1. Choisissez l’imprimante et activez **Module multicolore (AMS)**.
2. Indiquez la bobine de chaque emplacement : couleur, nom et matière. **Ajouter un AMS** ajoute
   4 emplacements. Ce réglage est mémorisé sur l’appareil.

Le bandeau **Couleurs** propose alors deux façons de colorer chaque pièce :

- **Par élément** : chaque élément reçoit un filament, choisi dans ses propriétés (section
  **Filament**). Sur un modèle, sélectionnez l’élément dans la liste de gauche. Le carré de couleur
  de la liste indique son filament ; les trous n’en ont pas. Là où deux éléments se touchent, le plus
  bas dans la liste garde sa couleur (un texte encastré dans une plaque reste visible). Le texte, le
  cadre et le logo des modèles sont réglés sur le filament 2.
- **Par hauteur** : comme les couleurs par couche, mais chaque tranche prend un emplacement de l’AMS
  et le changement de filament se fait tout seul, sans pause.

Le bandeau donne le poids de filament de chaque couleur. Les vérifications contrôlent que chaque
emplacement utilisé existe et, sur une imprimante à deux buses comme la X2D, que la pièce reste dans
la largeur commune aux deux buses (235,5 mm).

### Exporter

- **Exporter le STL** (ou *Exporter bouclier.stl + socle.stl* quand il y a plusieurs pièces) : un
  fichier STL par pièce, en millimètres, au maillage vérifié. Sur téléphone, les fichiers sont réunis
  dans une archive `.zip`.
- **Télécharger le projet (.zip)** : les STL, le projet modifiable (`.forge3d.json`) et un fichier
  `LISEZMOI.txt` avec les notes d’impression (hauteur de couche, pauses de couleur).
- Avec un module multicolore activé, l’action principale devient **Exporter le 3MF** : un seul
  fichier pour Bambu Studio, où chaque couleur est une partie déjà reliée à son emplacement de l’AMS.
  **STL par couleur (.zip)** donne un STL par couleur et par pièce.

## L’atelier : modéliser avec des formes

L’atelier sert à modéliser librement en assemblant des formes simples, comme un jeu de
construction. Le sélecteur **Formes · Croquis · Laser** en haut de l’écran bascule vers le
[croquis 2D](#le-croquis-2d) ou vers [la découpe laser](#la-découpe-laser).

### Ajouter et placer des formes

- Formes disponibles : **Cube**, **Cylindre**, **Sphère**, **Cône**, **Tube** et **Texte**.
- Chaque forme est **Solide** (ajoutée) ou **Trou** (retirée des solides à l’export) : de quoi
  percer, évider ou graver.
- Touchez une forme pour la sélectionner, puis utilisez les outils **Déplacer**, **Tourner** et **Redimensionner**
  avec les poignées de la vue 3D.
- **Aimanter à la grille · 1 mm** : les déplacements se font au millimètre près et les rotations
  par pas de 15°.
- Les dimensions et positions exactes se saisissent dans les **propriétés de la forme**.
- **Fichier 3D (STL, 3MF)** ajoute un modèle existant, comme dans l’[éditeur](#importer-un-fichier-3d-stl-3mf).
- Sur téléphone : pincez pour zoomer, faites glisser avec deux doigts pour tourner la vue.

### Organiser

- **Dupliquer** et **Supprimer** la sélection.
- **Grouper** plusieurs formes pour les déplacer ensemble ; **Dégrouper** pour les séparer.
- **Aligner** la sélection (gauche, centre, droite, avant, arrière, haut, bas…).
- **Miroir** : retourne la sélection (gauche ↔ droite, avant ↔ arrière, haut ↔ bas).
- **Poser sur le plateau** et **Centrer sur le plateau**.
- **Voir le résultat** : affiche l’objet final, trous retirés, tel qu’il sera exporté.
- **Nouvelle scène** : repart d’une scène vide.

### Exporter

**Exporter le STL** fusionne les formes (solides moins trous), vérifie le maillage et télécharge le
fichier. Les vérifications avant impression sont les mêmes que dans l’[éditeur](#léditeur).

## Le croquis 2D

Le croquis sert à dessiner un profil coté au millimètre, puis à le transformer en volume : une
plaque découpée, un vase, un bouchon, un pion…

### Dessiner

- Outils de dessin : **Ligne**, **Courbe**, **Arc**, **Cercle**, **Rectangle** et **Polygone**.
- Cliquez (ou touchez) pour placer les points. Le panneau **Précision** permet de saisir les
  valeurs exactes : coordonnées X et Y, longueur et angle de chaque segment, puis **Placer le
  point** ou **Valider**.
- **Sélectionner / modifier** : déplacez un point, **insérez un point après**, supprimez un point
  ou une forme.
- **Cotes** affiche les dimensions sur le dessin ; **Grille 1 mm** aimante le tracé.
- **Symétrie** complète le dessin par symétrie autour de l’axe.
- **Paroi** transforme le contour en paroi d’épaisseur choisie (pour un objet creux).
- **Importer SVG / DXF** reprend un dessin existant (logo, découpe…).

### Transformer en 3D

Dans le panneau **Transformer en 3D** :

- **Extruder** donne de l’épaisseur au dessin (**Hauteur d’extrusion**).
- **Révolution** fait tourner le profil autour de l’axe vertical ; le **Lissage** règle la finesse
  du résultat.
- L’aperçu 3D se met à jour à chaque changement. **Ajouter à la scène** envoie le volume dans
  l’atelier ; **Exporter seul en STL** le télécharge directement. Pour un croquis déjà placé dans la
  scène, le bouton devient **Mettre à jour dans la scène**.

Exemple : un vase de Ø 64 × 100 mm se dessine en traçant la moitié de son profil, puis en appliquant
une **Paroi** de 2,5 mm et une **Révolution**.

## La découpe laser

Forge3D prépare aussi des fichiers pour les **découpeuses laser**, comme celle d’un fablab :
pièces à découper, gravures au trait et gravures de surface, posées sur une planche.

On y accède par le troisième mode de l’atelier (**Formes · Croquis · Laser**) ou par l’onglet
**Découpe laser** de la galerie des modèles.

### Modèles laser

| Modèle | Pour faire | Sections de réglages |
|---|---|---|
| [Boîte à encoches](#boîte-à-encoches) | Dimensions, encoches, couvercle | Boîte · Couvercle |
| [Panneau gravé](#panneau-gravé) | Texte, cadre, trous de fixation | Panneau · Texte · Fixation |
| [Dessous de verre](#dessous-de-verre) | Rond ou carré, motif gravé | Forme · Décor |
| [Porte-clés plat](#porte-clés-plat) | Prénom découpé ou gravé, anneau | Prénom · Forme et anneau |
| [Marque-place](#marque-place) | Prénom, pied à encastrer | Prénom · Plaque et pied |
| [Décoration à suspendre](#décoration-à-suspendre) | Étoile, sapin, cœur, boule | Forme · Texte |

Le détail de leurs réglages figure en annexe :
[réglages des modèles laser](#annexe--réglages-des-modèles-laser).

### La planche

- Les pièces sont **agencées automatiquement** sur la planche, avec l’espace choisi entre elles.
  Faites-en glisser une pour la placer vous-même ; **Pivoter de 90°** (ou la touche `R`) la tourne.
- **Planche** : choisissez une taille courante ou **Personnalisée**.
- Les cases **Opérations laser** masquent ou affichent la découpe (rouge), la gravure au trait
  (bleu) et la gravure de surface (noir).
- **Monté en 3D** montre l’objet assemblé (boîte, marque-place) ou les pièces dans leur épaisseur.

### Matériau et laser

- Matériaux proposés : **Contreplaqué peuplier** (3 mm par défaut), **MDF** (3 mm par défaut), **Acrylique (plexiglas)** (3 mm par défaut) et **Carton** (2 mm par défaut).
- **Épaisseur du matériau** : les encoches des assemblages s’y adaptent.
- **Largeur du trait laser** : la matière brûlée par le faisceau (0,1 à 0,2 mm en général).
  **Compenser le trait** élargit les pièces d’un demi-trait pour qu’elles gardent leurs cotes
  exactes : indispensable pour des assemblages serrés.
- **Machine** (en haut de l’écran) : nom et zone de travail de votre laser, mémorisés sur
  l’appareil. Forge3D prévient si la planche ne tient pas dans la machine.

### Ajouter des pièces

- **Texte**, **Rectangle**, **Cercle** : modifiables ensuite (texte, police, taille, opération).
- **Image à graver** : un logo ou un dessin, converti en noir et blanc selon un seuil réglable.
- **SVG / DXF** : les contours fermés d’un dessin existant deviennent des découpes.
- **Mon croquis 2D** : le croquis de l’atelier, cotes comprises.
- **Pièce 3D** : le contour vu de dessus d’une pièce du projet, ou des **tranches** de l’épaisseur
  du matériau à découper et coller les unes sur les autres ; chaque tranche porte, gravé au trait,
  le contour de la suivante.

### Vérifications avant découpe

Forge3D contrôle que les pièces tiennent sur la planche et dans la machine, qu’elles ne se
chevauchent pas, qu’elles gardent l’espace demandé et qu’aucun détail n’est trop fin pour le
laser. Corrections en un clic : **Agencer automatiquement**, **Agrandir la planche**,
**Épaissir les textes**.

### Exporter et découper

- **Exporter le SVG (calques couleur)** : un fichier en millimètres, un calque par opération.
- **Exporter le DXF** : les mêmes tracés sur les calques `DECOUPE`, `GRAVURE_TRAIT` et
  `GRAVURE_SURFACE`.
- Au fablab, ouvrez le fichier dans le logiciel du laser (LightBurn…) : chaque couleur devient un
  calque, auquel vous donnez la puissance et la vitesse conseillées pour votre matériau. Les
  gravures passent avant la découpe, pour que les pièces ne bougent pas.

## Créer avec l’IA

Décrivez votre objet en français (« une plaque de porte avec mon nom », « une boîte avec
couvercle »…) : l’IA propose un modèle 3D modifiable, que vous pouvez affiner en conversation
(« plus épais », « ajoute deux trous de fixation »).

- La connexion avec un compte Google est nécessaire.
- Joignez une **photo ou un croquis** pour guider la forme.
- Les **suggestions** sous la zone de saisie donnent des idées de départ.
- **Ajuster dans l’éditeur** ouvre le résultat dans l’[éditeur](#léditeur) ; **Exporter le STL** le
  télécharge directement.
- Chaque personne dispose de 30 créations par jour.
- L’IA fonctionne avec la clé du propriétaire du site : elle est réservée aux comptes qu’il a
  autorisés. Les autres visiteurs voient « IA réservée » et utilisent librement tout le reste de
  l’application.

> Si l’écran affiche « Mode IA non configuré », l’IA n’est pas encore activée sur ce site (voir le
> [README](README.md#activer-le-mode-ia-plus-tard)). Le reste de l’application fonctionne
> normalement.

## Mes projets

- **Sauvegarde automatique** : le projet en cours est enregistré en continu sur votre appareil,
  même hors ligne, et rouvert à votre retour.
- **Se connecter avec Google** pour enregistrer vos projets en ligne et les retrouver sur tous vos
  appareils : **Enregistrer en ligne**, puis **Ouvrir** depuis la liste **Enregistrés en ligne**.
  Chaque personne ne voit que ses propres projets.
- **Exporter .forge3d.json** enregistre le projet dans un fichier, à garder ou à partager ;
  **Importer un fichier** le rouvre, sur n’importe quel appareil et sans compte.
- Les **modèles importés** (STL, 3MF) sont gardés dans le projet. Un projet de plus de 900 Ko environ
  (gros modèle ou grandes images) ne s’enregistre pas en ligne : il reste sur l’appareil, et
  l’export `.forge3d.json` le garde en entier.

## Imprimer

1. Ouvrez le fichier STL dans le logiciel de découpe de votre imprimante (Orca-Flashforge, Bambu
   Studio, PrusaSlicer…). Les fichiers sont en millimètres : aucune mise à l’échelle n’est
   nécessaire.
2. Les pièces sont exportées dans leur orientation d’impression, posées à plat : placez-les telles
   quelles sur le plateau.
3. Utilisez la hauteur de couche du projet (0,2 mm par défaut) pour que les pauses de couleur
   tombent juste.
4. Si le projet comporte des **pauses**, ajoutez une pause (ou un changement de filament) à chaque
   hauteur indiquée **Pause à … mm**.

### Avec le 3MF et un AMS (Bambu Studio)

1. Dans Bambu Studio, synchronisez les filaments avec l’AMS de l’imprimante : les emplacements 1, 2,
   3… correspondent à ceux réglés dans Forge3D.
2. Ouvrez le fichier `.3mf` exporté. Bambu Studio signale qu’il ne vient pas de Bambu Lab et ne
   charge que la géométrie et les couleurs : c’est normal, vos réglages d’imprimante restent ceux de
   Bambu Studio.
3. Chaque pièce apparaît comme un objet composé d’une partie par couleur, chacune déjà sur son
   filament. Tranchez et lancez l’impression : l’AMS change de filament tout seul.

Avec les **STL par couleur**, importez tous les fichiers d’une pièce en même temps, acceptez de les
charger comme **un seul objet à plusieurs parties**, puis choisissez le filament de chaque partie.

## Raccourcis clavier

Les raccourcis ne s’appliquent pas pendant la saisie dans un champ de texte. Sur Mac, `Cmd`
remplace `Ctrl`.

| Touches | Action | Disponible dans |
|---|---|---|
| `Ctrl + Z` | Annuler la dernière modification | Éditeur, atelier et laser |
| `Ctrl + Maj + Z` ou `Ctrl + Y` | Rétablir | Éditeur, atelier et laser |
| `Ctrl + D` | Dupliquer la sélection | Atelier |
| `Ctrl + G` | Grouper la sélection | Atelier |
| `Ctrl + Maj + G` | Dégrouper | Atelier |
| `Suppr` ou `Retour arrière` | Supprimer la sélection (sauf les éléments verrouillés) | Éditeur, atelier et laser |
| `Échap` | Tout désélectionner | Éditeur, atelier et laser |
| `Flèches` | Déplacer la sélection de 1 mm (Maj : 10 mm ; Alt + ↑ / ↓ : en hauteur) | Atelier et laser |
| `R` | Faire pivoter la pièce sélectionnée d’un quart de tour | Laser |

## Installer l’application et travailler hors ligne

- **Android** (Chrome) : menu ⋮ › **Installer l’application**.
- **iPhone / iPad** (Safari) : bouton Partager › **Sur l’écran d’accueil**.
- **Ordinateur** (Chrome, Edge) : icône d’installation dans la barre d’adresse.

Après une première visite, l’application fonctionne **sans connexion internet**, sauf l’IA et
l’enregistrement en ligne. Les mises à jour s’installent automatiquement.

## Nouveautés

### Version 1.4.0 (2 décembre 2026)

**Ajouté**

- **Importer un fichier 3D (STL, 3MF)** : bouton **Fichier 3D (STL, 3MF)** dans l’éditeur et
  l’atelier, ou fichier déposé sur l’aperçu. STL binaire ou texte ; 3MF avec ses objets, ses parties
  et ses unités, y compris ceux de Bambu Studio (objets répartis en plusieurs fichiers).
- **Réparation automatique** à l’import (trous bouchés, faces retournées, triangles en double) et
  compte rendu ; **unités** : conversion proposée depuis les centimètres ou les pouces pour un STL
  minuscule.
- **Couleurs d’un 3MF** reliées aux emplacements de l’AMS (avertissement si une couleur n’est pas
  chargée) ; **Une pièce par objet** ou **Tout dans une pièce**.
- **Modèle importé modifiable en entier** : échelle ou dimensions (proportions gardées ou non),
  **Poser sur une face**, **Pivoter de 90°**, filament, ou **Trou** ; à combiner avec du texte, des
  formes et des trous.
- Les modèles importés sont gardés dans le projet (appareil, fichier `.forge3d.json`).

**Modifié**

- La sauvegarde en ligne d’un projet trop lourd indique qu’il reste enregistré sur l’appareil.
- L’IA ne reçoit pas les modèles importés (ni le design laser) de la scène.

### Version 1.3.0 (2 décembre 2026)

**Ajouté**

- **Bambu Lab X2D** dans la liste des imprimantes : 256 × 256 × 260 mm, et 235,5 × 256 × 256 mm
  avec les deux buses.
- **Module multicolore (AMS)** : panneau **Imprimante et filaments** (bouton de l’imprimante ; sur
  téléphone, onglet Impression) pour activer l’AMS et décrire la bobine de chaque emplacement
  (couleur, nom, matière), jusqu’à 4 AMS. Réglage mémorisé sur l’appareil.
- **Couleurs par élément** : chaque élément reçoit un filament (section **Filament** de ses
  propriétés, carré de couleur dans la liste). Là où deux éléments se touchent, le plus bas dans la
  liste garde sa couleur. Aperçu 3D en couleurs et poids de filament de chaque couleur.
- **Couleurs par hauteur avec l’AMS** : chaque tranche prend un emplacement, sans pause.
- **Export 3MF pour Bambu Studio** : un fichier, chaque pièce composée d’une partie par couleur déjà
  reliée à son emplacement de l’AMS. Et **STL par couleur (.zip)**.
- Vérifications : emplacements utilisés présents dans l’AMS, largeur imprimable avec les deux buses.
- Modèles : le texte, le cadre et le logo de la plaque gravée et du porte-clés sont réglés sur le
  filament 2 quand on colore par élément.

**Modifié**

- Changer un réglage d’un modèle conserve les couleurs choisies (mode, filament de chaque élément).

### Version 1.2.1 (1 décembre 2026)

**Corrigé**

- L’aperçu 3D pouvait rester vide avec l’erreur « Cannot pass deleted object… » (par exemple sur
  la plaque gravée, quand les polices se chargeaient lentement) : deux calculs simultanés
  construisaient la même forme et le second libérait celle que le premier utilisait. Même défaut
  corrigé pour les pièces de plus de 150 formes et les designs laser de plus de 120 pièces.

L’historique complet des versions est dans [CHANGELOG.md](CHANGELOG.md).

## Annexe : réglages de chaque modèle

### Trophée

Socle gravé + bouclier, blason, banderole.

**Socle : inscription**

| Réglage | Par défaut | Valeurs possibles |
|---|---|---|
| Ligne 1 | « PRÉSIDENT DU DÉPARTEMENT » | texte libre |
| Ligne 2 | « DE L’EURE » | texte libre |
| Nom (ligne 3) | « ALEXANDRE RASSAËRT » | texte libre |
| Police | Cinzel Black (classique) | 4 polices |
| Hauteur des lettres du nom | 6,6 mm | 3 mm à 10 mm |
| Relief des textes | 1 mm | 0,6 mm à 2 mm |

**Bouclier : banderole et blason**

| Réglage | Par défaut | Valeurs possibles |
|---|---|---|
| Texte de la banderole (vide : aucune) | « DÉFIS SPORTIFS » | texte libre |
| Blason | Normandie (2 léopards) | Normandie (2 léopards) / Aucun / Image importée |
| Image du blason | aucune | image à importer |

**Dimensions**

| Réglage | Par défaut | Valeurs possibles |
|---|---|---|
| Hauteur totale | 250 mm | 150 mm à 250 mm |

### Plaque gravée

Texte, logo, trous de fixation.

**Plaque**

| Réglage | Par défaut | Valeurs possibles |
|---|---|---|
| Largeur | 150 mm | 30 mm à 250 mm |
| Hauteur | 60 mm | 15 mm à 250 mm |
| Épaisseur | 4 mm | 1,6 mm à 12 mm |
| Coins arrondis | 6 mm | 0 mm à 30 mm |
| Cadre en relief | Oui | Oui / Non |
| Largeur du cadre | 2 mm | 0,8 mm à 8 mm |
| Trous de fixation | 2 trous | Aucun / 2 trous / 4 trous (coins) |
| Ø des trous | 4,5 mm | 2 mm à 12 mm |
| Fraisage (vis à tête fraisée) | Oui | Oui / Non |

**Texte**

| Réglage | Par défaut | Valeurs possibles |
|---|---|---|
| Texte (1 à 3 lignes) | « Caserne de Pacy » | texte libre |
| Police | Cinzel Black (classique) | 4 polices |
| Hauteur des lettres | 10 mm | 3 mm à 40 mm |
| Relief | 1,2 mm | 0,4 mm à 4 mm |
| Bicolore (pause au-dessus de la plaque) | Oui | Oui / Non |

**Logo**

| Réglage | Par défaut | Valeurs possibles |
|---|---|---|
| Logo (image) | aucune | image à importer |
| Largeur du logo | 22 mm | 5 mm à 100 mm |

### Porte-clés

Prénom, forme, anneau.

**Forme**

| Réglage | Par défaut | Valeurs possibles |
|---|---|---|
| Forme | Rond | Rond / Rectangle arrondi / Écusson |
| Taille | 40 mm | 20 mm à 90 mm |
| Épaisseur | 3 mm | 1,6 mm à 8 mm |
| Bordure en relief | Oui | Oui / Non |
| Largeur de la bordure | 1,5 mm | 0,8 mm à 4 mm |

**Texte et motif**

| Réglage | Par défaut | Valeurs possibles |
|---|---|---|
| Texte | « PACY » | texte libre |
| Police | Cinzel Black (classique) | 4 polices |
| Hauteur des lettres | 8,5 mm | 3 mm à 25 mm |
| Relief | 1,5 mm | 0,4 mm à 4 mm |
| Motif | Étoile | Aucun / Étoile / Cœur |
| Bicolore (pause au-dessus du disque) | Oui | Oui / Non |

**Anneau**

| Réglage | Par défaut | Valeurs possibles |
|---|---|---|
| Ø de l’anneau | 13 mm | 8 mm à 25 mm |
| Ø du trou | 5,2 mm | 3 mm à 12 mm |

### Boîte à couvercle

Dimensions intérieures, jeu.

**Boîte**

| Réglage | Par défaut | Valeurs possibles |
|---|---|---|
| Longueur intérieure | 80 mm | 10 mm à 200 mm |
| Largeur intérieure | 60 mm | 10 mm à 200 mm |
| Hauteur intérieure | 40 mm | 5 mm à 200 mm |
| Épaisseur de paroi | 2 mm | 1,2 mm à 6 mm |
| Épaisseur du fond | 2 mm | 1 mm à 6 mm |
| Coins arrondis | 3 mm | 0 mm à 20 mm |

**Couvercle**

| Réglage | Par défaut | Valeurs possibles |
|---|---|---|
| Couvercle | Emboîtant | Emboîtant / Coulissant |
| Jeu du couvercle — *0,2 mm convient à la plupart des imprimantes.* | 0,2 mm | 0 mm à 1 mm |

### Support téléphone

Angle, largeur, passe-câble.

**Support**

| Réglage | Par défaut | Valeurs possibles |
|---|---|---|
| Largeur | 80 mm | 40 mm à 200 mm |
| Angle du dossier — *Mesuré depuis la table (90° = vertical).* | 68° | 50° à 85° |
| Épaisseur du téléphone (avec coque) | 12 mm | 6 mm à 30 mm |
| Profondeur du socle | 70 mm | 50 mm à 150 mm |
| Hauteur du dossier | 78 mm | 40 mm à 160 mm |

**Passe-câble**

| Réglage | Par défaut | Valeurs possibles |
|---|---|---|
| Passe-câble dans le rebord | Oui | Oui / Non |
| Largeur du passage | 14 mm | 6 mm à 25 mm |

### Image en relief

Logo ou photo en 3D.

**Image**

| Réglage | Par défaut | Valeurs possibles |
|---|---|---|
| Image (logo ou photo) | image d’exemple | image à importer |
| Style | Logo (contours nets) | Logo (contours nets) / Photo en relief / Lithophane (à voir en transparence) |
| Largeur | 80 mm | 10 mm à 250 mm |
| Seuil (clair / foncé) | 128 | 1 à 254 |
| Inverser clair / foncé | Non | Oui / Non |
| Relief | 2 mm | 0,4 mm à 6 mm |
| Épaisseur min. | 0,8 mm | 0,4 mm à 5 mm |
| Épaisseur max. | 3 mm | 0,8 mm à 10 mm |

**Plaque de fond**

| Réglage | Par défaut | Valeurs possibles |
|---|---|---|
| Plaque de fond | Oui | Oui / Non |
| Épaisseur de la plaque | 2 mm | 0,8 mm à 8 mm |
| Marge autour de l’image | 4 mm | 0 mm à 20 mm |
| Coins arrondis | 3 mm | 0 mm à 20 mm |

## Annexe : réglages des modèles laser

### Boîte à encoches

Dimensions, encoches, couvercle.

**Boîte**

| Réglage | Par défaut | Valeurs possibles |
|---|---|---|
| Longueur extérieure | 120 mm | 40 mm à 380 mm |
| Largeur extérieure | 80 mm | 40 mm à 280 mm |
| Hauteur (sans couvercle) | 60 mm | 20 mm à 200 mm |
| Largeur des encoches — *au moins deux fois l’épaisseur du matériau* | 10 mm | 4 mm à 40 mm |
| Encoche de préhension sur l’avant | Non | Oui / Non |

**Couvercle**

| Réglage | Par défaut | Valeurs possibles |
|---|---|---|
| Couvercle | Posé, avec cale | Posé, avec cale / Aucun (boîte ouverte) |
| Texte gravé sur le couvercle | « ATELIER » | texte libre |
| Police | Inter Bold (moderne) | 4 polices |
| Cadre gravé au trait | Oui | Oui / Non |

### Panneau gravé

Texte, cadre, trous de fixation.

**Panneau**

| Réglage | Par défaut | Valeurs possibles |
|---|---|---|
| Largeur | 200 mm | 40 mm à 590 mm |
| Hauteur | 80 mm | 20 mm à 390 mm |
| Coins arrondis | 8 mm | 0 mm à 40 mm |
| Cadre gravé au trait | Oui | Oui / Non |

**Texte**

| Réglage | Par défaut | Valeurs possibles |
|---|---|---|
| Texte (1 à 3 lignes) | « Bienvenue » | texte libre |
| Police | Cinzel Black (classique) | 4 polices |
| Hauteur des lettres | 16 mm | 3 mm à 120 mm |

**Fixation**

| Réglage | Par défaut | Valeurs possibles |
|---|---|---|
| Trous de fixation | 2 trous | Aucun / 2 trous / 4 trous (coins) |
| Ø des trous | 4 mm | 2 mm à 10 mm |

### Dessous de verre

Rond ou carré, motif gravé.

**Forme**

| Réglage | Par défaut | Valeurs possibles |
|---|---|---|
| Forme | Rond | Rond / Carré / Hexagonal |
| Taille (diamètre ou côté) | 95 mm | 50 mm à 200 mm |
| Nombre d’exemplaires | 4 | 1 à 12 |

**Décor**

| Réglage | Par défaut | Valeurs possibles |
|---|---|---|
| Motif | Cercles gravés au trait | Cercles gravés au trait / Étoile gravée / Aucun |
| Texte gravé (prénom…) | (vide) | texte libre |
| Police | Inter Bold (moderne) | 4 polices |

### Porte-clés plat

Prénom découpé ou gravé, anneau.

**Prénom**

| Réglage | Par défaut | Valeurs possibles |
|---|---|---|
| Prénom | « LÉA » | texte libre |
| Police | Inter Bold (moderne) | 4 polices |
| Hauteur des lettres | 14 mm | 6 mm à 40 mm |

**Forme et anneau**

| Réglage | Par défaut | Valeurs possibles |
|---|---|---|
| Forme | Suit les lettres | Suit les lettres / Plaque arrondie |
| Marge autour des lettres | 3 mm | 2 mm à 8 mm |
| Ø de l’anneau | 12 mm | 8 mm à 24 mm |
| Ø du trou | 5 mm | 3 mm à 10 mm |
| Nombre d’exemplaires | 1 | 1 à 10 |

### Marque-place

Prénom, pied à encastrer.

**Prénom**

| Réglage | Par défaut | Valeurs possibles |
|---|---|---|
| Prénom | « Camille » | texte libre |
| Police | Cinzel Black (classique) | 4 polices |

**Plaque et pied**

| Réglage | Par défaut | Valeurs possibles |
|---|---|---|
| Largeur | 90 mm | 50 mm à 200 mm |
| Hauteur | 35 mm | 20 mm à 100 mm |
| Pied à encastrer | Oui | Oui / Non |
| Nombre d’exemplaires | 1 | 1 à 12 |

### Décoration à suspendre

Étoile, sapin, cœur, boule.

**Forme**

| Réglage | Par défaut | Valeurs possibles |
|---|---|---|
| Forme | Étoile | Étoile / Sapin / Cœur / Boule |
| Taille | 80 mm | 30 mm à 200 mm |
| Ø du trou d’accroche | 4 mm | 2 mm à 8 mm |
| Nombre d’exemplaires | 4 | 1 à 12 |

**Texte**

| Réglage | Par défaut | Valeurs possibles |
|---|---|---|
| Texte gravé (prénom, date…) | (vide) | texte libre |
| Police | Inter Bold (moderne) | 4 polices |
