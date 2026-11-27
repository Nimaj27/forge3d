## La découpe laser

<!-- ecran: /atelier/laser -->

Forge3D prépare aussi des fichiers pour les **découpeuses laser**, comme celle d’un fablab :
pièces à découper, gravures au trait et gravures de surface, posées sur une planche.

On y accède par le troisième mode de l’atelier (**Formes · Croquis · Laser**) ou par l’onglet
**Découpe laser** de la galerie des modèles.

### Modèles laser

<!-- auto:modeles-laser -->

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

- Matériaux proposés : <!-- auto:materiaux -->.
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
