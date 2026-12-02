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
