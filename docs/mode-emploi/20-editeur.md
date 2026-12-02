## L’éditeur

<!-- ecran: /editeur -->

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
