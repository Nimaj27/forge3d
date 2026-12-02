# Journal des décisions techniques

Format : date — décision — raison. Les écarts au brief ou aux maquettes sont signalés **[écart]**.

## 2026-11-20 — J0

- **Maquettes récupérées depuis l'artefact « Forge3D — maquette »** : le dépôt était vide (pas de
  `docs/brief/`). Les 8 écrans (`.dc.html`) et leurs 4 rendus 3D sont copiés dans
  `docs/brief/maquettes/`.
- **[écart] Référence Python du trophée et SVG du léopard absents** : ni `reference-trophee/` ni
  `normandie-leopard.svg` n'ont été fournis. Le trophée sera reconstruit à partir du brief (cotes,
  pauses 7,8 / 8,2 / 58,2 mm) et du rendu `docs/brief/maquettes/images/trophee.png`. Le léopard
  sera remplacé par le fichier fourni dès qu'il sera ajouté au dépôt.
- **Node 24 en CI, Functions en Node 22** **[écart]** : le brief demande Node 20, mais Node 20 est
  en fin de vie (avril 2026) et n'est plus accepté par Cloud Functions ; `firebase-admin` 14 exige
  Node ≥ 22 et le SDK web `firebase` 13 annonce Node ≥ 24. Runtime des Functions : `nodejs22`.
- **TypeScript 6.0** (et non 7) : `typescript-eslint` ne prend pas encore en charge TypeScript 7.
- **zod 4 + `z.toJSONSchema`** à la place de `zod-to-json-schema` **[écart]** : zod 4 génère
  nativement le JSON Schema ; `zod-to-json-schema` ne gère pas les schémas zod 4.
- **Configuration web Firebase lue depuis `/__/firebase/init.json`** (URL réservée de Hosting) :
  aucune clé dans le dépôt ni dans la CI ; l'utilisateur n'a rien à copier.
- **Polices UI auto-hébergées** via `@fontsource-variable` (Inter, Space Grotesk) : aucun appel à
  Google Fonts (brief §11).
- **Polices 3D** : TTF statiques générées par `scripts/build_fonts.py` (instanciation des polices
  variables au bon poids + sous-ensemble latin, 23–43 Ko chacune). Roboto Slab est sous licence
  Apache 2.0 (et non OFL) ; licence libre compatible, jointe dans `public/fonts/licenses/`.
- **Routage** : `react-router` (mode déclaratif), une URL par espace (`/modeles`, `/editeur`,
  `/atelier`, `/ia`, `/projets`), réécriture SPA dans `firebase.json`.
- **Téléphone < 900 px** : barre de navigation à 4 onglets en bas ; au-dessus, en-tête de 60 px.
- **Ajouts optionnels au schéma de Scène** : `transform.scale` (miroir et redimensionnement des
  groupes), `Part.colors` (couleurs des tranches de l'aperçu bicolore), `text.lineSpacing`,
  `segments` sur `sphere`/`cone`/`tube`. Tous facultatifs, compatibles avec le brief §3.
- **Origine des objets** : centre de la base (z = 0 en bas de l'objet), rotation en degrés (ordre
  X, Y, Z) autour de cette origine. Plus simple pour l'IA (« posé sur z = 0 »).
- **Arcs de croquis** encodés par `bulge` (convention DXF) : compact, sans ambiguïté, direct à
  l'import DXF.
- **Dépôt initialement vide** : la première branche poussée (`claude/…`) devient la branche par
  défaut ; la CI ne déploie en live que depuis `main` (voir README pour créer `main`).

## 2026-11-20 — J1

- **Orientation d'impression** : `flatOnBack` = rotation de −90° autour de X (le dos, côté +Y,
  repose sur le plateau), puis centrage XY et pose sur z = 0. Les pauses et la coloration de
  l'aperçu sont calculées dans cette orientation (matrice `printMatrix` transmise au shader).
- **Pauses alignées sur les couches** : pour un rendu propre, un changement de couleur Zc doit
  être un sommet de couche (ex. dessus du plateau à 7,6 mm → pause à 7,8 mm).
- **Rotation** : X puis Y puis Z autour des axes fixes (convention manifold `rotate`), soit
  l'ordre d'Euler « ZYX » de three.js. Vérifié par un test.
- **Surplombs** : faces inclinées à plus de 45° vers le bas, en ignorant celles qui ont moins de
  2,5 mm de vide en dessous (bas des lettres en relief, petits porte-à-faux) ; alerte au-delà de
  60 mm². Lancer de rayons manifold (`rayCast`), échantillonné (≤ 4 000 rayons).
- **Détails fins** : ouverture morphologique (érosion puis dilatation de 0,2 mm) de tranches
  horizontales tous les 0,8 mm ; alerte si une zone fine d'un seul tenant de plus de 0,6 mm²
  disparaît (une paroi de 0,3 × 2 mm, par exemple). Les pointes et empattements des lettres,
  minuscules, ne déclenchent pas l'alerte : un slicer les imprime simplement un peu raccourcis.
- **Vue « Plateau »** : disposition des pièces côte à côte dans leur orientation d'impression ;
  « 3/4 » et « Face » montrent l'assemblage.
- **Gestes tactiles** : 1 doigt = déplacer la vue, 2 doigts = pincer pour zoomer et tourner
  (brief §2 et maquette « 2 doigts pour tourner »).
- **Export de plusieurs pièces** : un STL par pièce ; téléchargements successifs sur ordinateur,
  archive .zip sur téléphone (les navigateurs mobiles bloquent les téléchargements multiples).
- **Images** réduites à 512 px (PNG, fond blanc) avant d'entrer dans la scène, pour limiter la
  taille des projets (Firestore : 1 Mio par document).
- **Champ `template`** (facultatif) ajouté à la Scène : identifiant et réglages du modèle
  paramétrique d'origine, pour rouvrir ses réglages.

## 2026-11-20 — J2

- **Atelier = mêmes données que l'éditeur** : une seule scène ouverte (store partagé) ; passer de
  l'atelier à l'éditeur conserve le travail.
- **Affichage par objet** dans l'atelier (comme Tinkercad) : chaque forme est évaluée seule par le
  worker, recalculée uniquement si sa forme change (un déplacement ne coûte rien). L'option
  « Voir le résultat » affiche la fusion booléenne.
- **Gizmo** : la transformation n'est enregistrée qu'au relâchement (une seule étape d'annulation
  par geste) ; l'échelle est convertie en paramètres (dimensions, rayons) quand c'est possible,
  sinon conservée dans `transform.scale` (texte, croquis, groupes).
- **Groupes** : origine au centre XY et au bas de la sélection ; le gizmo agit sur les objets de
  premier niveau (les enfants se règlent par les champs numériques).
- **Dégrouper un groupe « trou »** : ses solides deviennent des trous ; ses trous internes, qui
  n'ont plus de sens, sont retirés (message affiché).
- **Miroir** : matrice de symétrie autour du centre de la sélection, décomposée en
  `transform.scale` négatif (manifold gère l'inversion des faces).
- **Aligner un objet seul** : référence = plateau (centrer en X/Y, poser en Z).
- **[écart] En-tête de l'atelier** : sélecteur d'imprimante en version courte (« 5M Pro ») à côté
  de la bascule Formes / Croquis 2D ; la maquette ne le montre pas, mais le brief le veut dans
  l'en-tête.
- **Test d'acceptation** : la reconstruction du support de téléphone de la maquette (socle,
  dossier incliné à −22°, rebord, passe-câble en trou) demande 58 saisies / clics, soit environ
  1 min 30 pour un humain ; résultat vérifié étanche, 1 bloc, sans support.

## 2026-11-20 — J3

- **Polices sans chevauchements** : Cinzel, Inter et Roboto Slab sont des polices variables dont
  les glyphes contiennent des contours superposés ; avec le remplissage EvenOdd imposé par le
  brief, ils devenaient des trous. `scripts/build_fonts.py` fusionne désormais les contours
  (fontTools + skia-pathops) ; un test vérifie qu'EvenOdd et NonZero donnent la même aire.
- **Hauteur des lettres** = hauteur réelle du glyphe « H » (l'en-tête OS/2 de Cinzel annonce 700
  alors que certains empattements montent à 718).
- **Épaississement** : `offset(+thicken + 0,015)` puis `offset(−0,015)` (jointures en onglet) :
  épaissit de 0,06 mm et sépare les contours qui se touchent en un point.
- **[écart] SVG sans DOMParser** : le brief cite DOMParser, absent des Web Workers ; un analyseur
  SVG minimal (balises, attributs, styles, transformations, toutes les commandes de chemin) est
  partagé par le worker (objets `svg`) et l'import du croquis.
- **Croquis éditable** : formes paramétriques (cercle, rectangle, polygone) et chemins à segments
  typés (ligne, arc par bulge, courbe lissée Catmull-Rom, Bézier explicite) ; conversion en
  `loops` de la Scène à l'ajout, et retour pour la modification.
- **Creuser (paroi)** : en révolution, silhouette + miroir, bande au-dessus de l'ouverture,
  `offset(−e)`, soustraction, puis découpe à x ≥ 0 ; les éclats < 0,6 mm sont retirés
  (`offset(−0,3)` / `offset(+0,3)`). C'est l'outil qui rend le vase de la maquette rapide.
- **Gestes du croquis** : un glisser (> 4 px) déplace la vue, un toucher pose un point ;
  deux doigts zooment ; la molette zoome autour du curseur.
- **Test d'acceptation J3** : le vase (Ø 64 × 100, paroi 2,5 mm) est vérifié par un test Vitest
  (dimensions, étanchéité, 1 bloc, sans support) et par un parcours Playwright dans l'interface
  (« Résultat : Ø 64 × 100 mm, sans support », ajout à la scène, export).

## 2026-11-20 — J4

- **[écart] Trophée reconstruit sans la référence Python** (absente du dépôt) : cotes et
  pauses du brief, aspect du rendu `docs/brief/maquettes/images/trophee.png`. Les deux pièces
  sont modélisées dans la position assemblée ; le bouclier a `printOrientation: flatOnBack`.
- **[écart] Léopard provisoire** : `src/templates/leopard.ts` contient une silhouette dessinée
  pour Forge3D (traits ≥ 1,5 mm). Pour utiliser le SVG officiel, déposer
  `docs/brief/assets/normandie-leopard.svg` et remplacer la constante `LEOPARD_SVG`.
- **Type `loft`** ajouté à la Scène : le brief impose une coque unique pour le socle ; un
  maillage d'anneaux octogonaux reliés est construit directement (`Manifold.ofMesh`).
- **Épaisseurs du bouclier constantes** (7,6 + 2,2 mm) quelle que soit la hauteur totale : les
  pauses restent à 7,8 mm ; seules les dimensions du contour suivent l'échelle.
- **Corniche** : chanfrein inférieur à ~43° (largeur +12 mm sur 6,5 mm) pour éviter les supports.
- **Couleurs** : socle or / gris / or, bouclier gris / or (`Part.colors`), modifiables.
- **Identifiants d'objets stables** dans les modèles : la sélection survit à un changement de
  réglage ; chaque section du formulaire est reliée à des préfixes d'identifiants.
- **Image en relief** : le rapport hauteur / largeur de l'image est mémorisé dans les réglages à
  l'import (la construction de la scène reste synchrone, sans décoder l'image).
- **Décodage d'image** injecté : `OffscreenCanvas` dans le worker, `sharp` dans les tests.
- **Export** : le maillage d'impression est simplifié à 1 µm (`Manifold.simplify`) avant
  l'écriture et la vérification, pour éliminer les éclats que l'arrondi float32 rendrait dégénérés.

## 2026-11-20 — J5

- **[écart] `tool_choice: auto` au lieu d'un choix forcé** : sur `claude-sonnet-5-5`, un
  `tool_choice` forcé (`any` / `tool`) renvoie une erreur 400. Le prompt système impose l'outil
  `build_scene` ; si Claude ne l'appelle pas, la fonction le lui redemande (une fois).
- **Sortie** : l'outil reçoit `{ summary, scene }` ; JSON Schema produit par `z.toJSONSchema`
  depuis `shared/scene.ts` (un seul schéma pour l'appli, l'IA et la validation).
- **Nouvelle tentative** : en cas d'échec de validation zod, la réponse complète de Claude est
  renvoyée telle quelle (blocs de réflexion compris) suivie d'un `tool_result` en erreur listant
  les problèmes ; au second échec, message d'erreur clair.
- **Repli en cas de refus** : bêta `server-side-fallback-2026-07-01` avec `fallbacks: "default"` ;
  si toute la chaîne refuse (`stop_reason: refusal`), message « Reformulez votre description ».
- **Quota** : réservation dans une transaction Firestore avant l'appel, remboursée si la
  génération échoue (on ne compte que les réussites, sans dépasser la limite en parallèle).
  Jour calculé en heure de Paris. Limite configurable (`DAILY_LIMIT`, 30 par défaut).
- **Bundle esbuild** des Functions (schéma partagé et zod inclus) ; dépendances externes :
  firebase-admin, firebase-functions, @anthropic-ai/sdk. Runtime Node 22.
- **La scène générée devient la scène ouverte** (annulable par Ctrl+Z dans l'éditeur), pour que
  « Ajuster dans l'éditeur » et l'export de l'en-tête portent sur elle.
- **Non testé de bout en bout ici** : sans clé ni projet Firebase dans l'environnement de
  développement, l'appel réel à Claude n'a pas pu être exécuté ; la chaîne est couverte par des
  tests avec un client simulé (réponse valide, correction après erreur, refus, image, bornage).

## 2026-11-20 — J6

- **Scène stockée en texte JSON dans Firestore** (et non en map) : Firestore refuse les tableaux
  directement imbriqués et indexerait inutilement chaque champ ; un projet est limité à ~900 Ko
  (au-delà, typiquement à cause d'images, l'export `.forge3d.json` reste possible).
- **Autosauvegarde** : un seul emplacement (« travail en cours ») dans IndexedDB ; un modèle
  demandé dans l'URL est prioritaire sur la restauration.
- **Projet en ligne courant** mémorisé (localStorage) pour « Enregistrer » par-dessus ; ouvrir un
  modèle ou importer un fichier repart d'un nouveau projet.
- **PWA** : `vite-plugin-pwa` en mode `generateSW`, précache complet (≈ 3,7 Mo dont 0,5 Mo de
  WASM), mise à jour automatique ; les URL réservées `/__/` (configuration Firebase) ne sont pas
  servies par le service worker. Vérifié dans Chromium : rechargement hors ligne, calcul et
  export STL fonctionnent. L'installation sur un vrai téléphone Android / iOS reste à confirmer
  après le déploiement (critères d'installation remplis : manifeste, icônes 192/512 et
  « maskable », service worker).

## 2026-11-20 — J7

- **Playwright** sur le build de production (`vite preview`), rendu WebGL logiciel
  (SwiftShader) pour la CI ; 2 projets : ordinateur 1440 px et téléphone 390 px. Les parcours
  très détaillés (croquis, trophée) ne sont joués que sur ordinateur.
- **Accessibilité** : `@axe-core/playwright`, règles WCAG 2 A/AA ; échec du test sur toute
  violation « serious » ou « critical ».
- **Performances** : budget de 300 ms par modèle courant mesuré moteur chaud (polices et WASM
  déjà chargés) ; le trophée (2 pièces, 60+ éléments) a son propre budget (< 800 ms).
- **Découpage du code** : `React.lazy` par écran ; la galerie s'affiche sans three.js.
- **Forfait Spark au lancement** (choix du propriétaire) : sans le secret `ANTHROPIC_API_KEY`,
  la CI ne déploie que Hosting et les règles Firestore, compatibles avec le forfait gratuit ;
  la Cloud Function d'IA (qui exige Blaze) sera déployée quand la clé sera ajoutée. Le README
  sépare les rôles du compte de service « de base » et « mode IA ».

## 2026-11-20 — Mode d'emploi (1.1.0)

- **Fichier généré** `MODE_EMPLOI.md` à la racine (lisible directement sur GitHub) : texte rédigé
  dans `docs/mode-emploi/*.md` (un fichier par section, ordre alphabétique) et marqueurs
  `<!-- auto:… -->` remplacés par des listes tirées du code : modèles et chacun de leurs réglages
  (défaut, plage), imprimantes, polices, formes, outils, raccourcis, version et nouveautés du
  CHANGELOG. Un ajout dans le code met donc le mode d'emploi à jour sans réécriture.
- **Garde-fou** : `toMatchFileSnapshot` de Vitest compare le fichier généré à `MODE_EMPLOI.md` ;
  la CI échoue s'il n'a pas été régénéré (`npm run guide`). Le test exige aussi une section rédigée
  par écran du menu et vérifie les liens internes.
- **Raccourcis clavier** : la logique est passée d'une suite de `if` à une liste `SHORTCUTS`
  (touches, action, écran) utilisée à la fois par le clavier et par le mode d'emploi.
- Les listes de formes, d'outils et d'écrans ont été sorties des composants (`src/atelier/catalog.ts`,
  `src/sketch/tools.ts`, `src/components/navItems.ts`) pour être lisibles hors du navigateur.
- Pas de régénération automatique par un commit de la CI : un commit de robot sur `main` ajouterait
  des droits d'écriture et des conflits possibles ; le test suffit à garantir la cohérence.

## 2026-12-02 — Import STL et 3MF (1.4.0)

- **Objet `mesh`** (« maillage importé ») qui désigne une ressource du projet
  (`scene.assets.meshes[empreinte]`, sommets Float32 et triangles Uint32 en base64). Les paramètres de
  l'objet ne contiennent que l'empreinte : les calculs et l'historique (annuler) ne recopient pas les
  mégaoctets du maillage, et un même fichier importé deux fois n'est gardé qu'une fois.
- **Worker** : le thread principal envoie chaque maillage une seule fois (`putMesh`, suivi par
  empreinte) ; le moteur l'attend s'il arrive après la demande de calcul (projet en cours
  d'ouverture). Lecture, réparation et recentrage se font dans le worker (`inspectModel` puis
  `finishImport`), jamais sur le thread principal.
- **Réparation** : soudure des sommets (1/10 000 mm), triangles dégénérés et en double retirés ;
  si Manifold refuse encore le maillage, orientation cohérente (parcours des voisins, volume positif)
  et trous bouchés en éventail ; au-delà, message d'erreur (réparer d'abord dans le logiciel). Le
  maillage gardé est celui rendu par Manifold (fermé, soudé).
- **3MF** lu sans analyseur XML (indisponible dans un worker) : expressions régulières ciblées sur
  le 3MF de base, les composants `p:path` de Bambu Studio, `model_settings.config` (noms,
  emplacements) et `project_settings.config` (couleurs des filaments). Les couleurs peintes au
  pinceau (par triangle) ne sont pas reprises.
- **Recentrage** : chaque objet du fichier est ramené au centre de sa base (convention Forge3D) ;
  « Tout dans une pièce » garde la disposition d'origine, l'ensemble centré.
- **Poser sur une face** : plus grande face de l'enveloppe convexe (normales regroupées) amenée vers
  le bas ; angles d'Euler dans la convention de la Scène (X puis Y puis Z, axes fixes).
- **Limites** : 150 Mo et 2 millions de triangles par fichier. Sauvegarde en ligne limitée à 900 Ko
  par projet (document Firestore) : au-delà, le projet reste sur l'appareil et dans l'export
  `.forge3d.json` (pas de Cloud Storage : il demanderait le forfait Blaze).
- Écarts à la maquette : les cases « Poser à plat / Centrer » de la fenêtre d'import sont remplacées
  par une phrase (c'est toujours fait) ; le nombre de triangles n'est pas affiché dans les propriétés.
- L'IA ne reçoit ni les maillages ni les ressources (`sceneForAi`), et son outil ne peut pas en créer.

## 2026-12-02 — Multicolore : Bambu Lab X2D et AMS (1.3.0)

- **X2D** : volumes de la fiche technique Bambu Lab (buse principale 256 × 256 × 260 mm ; deux
  buses 235,5 × 256 × 256 mm, champ `dualNozzleBed`). La 5M Pro reste l'imprimante par défaut des
  nouveaux visiteurs ; le choix est mémorisé par appareil.
- **Réglage AMS par appareil** (`settings.ams` : activé, emplacements couleur/nom/matière) et non
  dans le projet : ce sont les bobines de la machine, pas une propriété de l'objet. Le projet garde
  seulement le numéro d'emplacement de chaque élément (`filament`) et le mode de la pièce
  (`colorMode`).
- **Couleur par élément** sur les objets de premier niveau (un groupe colore tout son contenu).
  Recouvrements : le dernier de la liste l'emporte (le texte encastré de 0,5 mm reste visible) ; les
  trous traversent toutes les couleurs. Volumes disjoints calculés dans le worker.
- **Par hauteur avec l'AMS** : la pièce est coupée aux hauteurs de changement (plans calés sur les
  couches) en volumes de couleurs différentes, plutôt qu'un G-code de changement : le 3MF reste
  simple et Bambu Studio fait le changement sans pause. Une couleur choisie avant l'AMS va à
  l'emplacement le plus proche à l'œil (écart CIELAB ; l'écart RVB rapprochait le gris de l'or).
- **3MF** : objet à composants (une partie par couleur) + `Metadata/model_settings.config` avec
  l'« extruder » de chaque partie, format lu par Bambu Studio et OrcaSlicer ; `basematerials` en plus
  pour les autres logiciels. Pas de `project_settings.config` (il faudrait les profils complets de
  l'imprimante) : Bambu Studio ouvre le fichier en « géométrie et couleurs » et garde ses réglages.
  Non vérifié ici dans Bambu Studio lui-même (pas de logiciel de bureau dans l'environnement) : à
  confirmer au premier essai ; repli : STL par couleur.
- Le 3MF et les STL par couleur sont assemblés dans le worker (aucun maillage sur le thread
  principal).
- Écarts à la maquette : pas de lien « Gérer les filaments » dans les propriétés (le panneau est à un
  clic dans l'en-tête) ; poids « ≈ g » calculé sur un remplissage plein.

## 2026-12-01 — Calculs simultanés dans le worker (1.2.1)

- **Constat** : le worker traite plusieurs demandes à la fois (pièce, objets, vérifications) ; elles
  s'entrelacent à chaque `await` (police, image). Une primitive construite deux fois en parallèle
  était remplacée dans le cache, qui libérait l'original encore utilisé ; un cache dépassé pendant un
  calcul (plus de 150 primitives, plus de 120 pièces laser) avait le même effet.
- **Correctif** : une construction en cours n'est lancée qu'une fois (les autres demandes attendent
  la même promesse) et chaque calcul travaille sur sa propre copie, faite au moment où il lit le
  cache (`translate([0, 0, 0])`, qui partage la géométrie sans la recopier). Cache des pièces porté
  à 24 entrées (une scène compte au plus 20 pièces). Tests de non-régression dans
  `engine.test.ts` et `laser.test.ts`.
- Écarté : une file d'attente qui sérialise tout le worker (plus simple, mais l'aperçu attendrait
  chaque vérification).

## 2026-11-27 — Découpe laser (1.2.0)

- **Besoin** : préparer, dans la continuité de Forge3D, des fichiers pour les lasers CO2 d'un fablab
  (contrôleur de type TopWisdom, logiciel du fablab : LightBurn ou équivalent).
- **Le design laser vit dans la Scène** (`Scene.laser`, schéma `shared/laser.ts`) : enregistré,
  annulable et exporté avec le projet comme le reste. L'IA n'y touche pas
  (`sceneSchema.omit({ laser: true })` dans l'outil de la Cloud Function).
- **Repère laser : mm, Y vers le bas**, origine en haut à gauche (convention SVG et des logiciels
  laser). Le passage en 3D (vue « Monté en 3D ») retourne Y puis applique rotation et position de
  l'assemblage.
- **Formats** : SVG en mm avec les couleurs standard (rouge découpe, bleu trait, noir surface) et
  DXF R12 (le plus largement relu) avec un calque par opération. Ordre : gravure de surface, trait,
  découpe, pour que les pièces ne bougent pas avant d'être gravées.
- **Géométrie dans le worker** (manifold `CrossSection`) : textes, logos, formes, trous,
  compensation du trait `offset(trait/2)`, contrôles (chevauchement par aire d'intersection,
  espacement, détails fins par ouverture morphologique). Agencement : placement « en bas à
  gauche » sur rectangles englobants avec rotation de 90°.
- **Boîte à encoches** : nombre impair d'encoches par arête, le fond garde les tenons ; validée par
  un test 3D (union des pièces = somme des volumes = volume de la coque, sans recouvrement).
- **Machine par défaut** « Laser CO2 du fablab » 600 × 400 mm, **à vérifier** sur la plaque de la
  machine : modifiable et mémorisée sur l'appareil.
- **Écarts à la maquette** : pas d'export PDF (SVG et DXF suffisent aux logiciels laser), pas de
  couvercle coulissant (le couvercle posé avec cale couvre l'usage), pas d'estimation de durée (elle
  dépend de la machine et des réglages de puissance), zoom par paliers au lieu du zoom libre.
- Sans projet laser, l'atelier laser s'ouvre sur la boîte à encoches, pour montrer immédiatement un
  exemple complet.

## 2026-11-20 — IA réservée au propriétaire (1.1.0)

- **Besoin** : l'application est publique, mais l'IA consomme la clé Anthropic du propriétaire.
- **Liste blanche par adresse Google** (`AI_ALLOWED_EMAILS`, secret GitHub) écrite par la CI dans
  `functions/.env` au déploiement : l'adresse n'apparaît jamais dans le dépôt. Vérification dans la
  Cloud Function (adresse vérifiée du jeton Firebase), donc impossible à contourner depuis le
  navigateur. **Liste vide = IA fermée à tous** (échec sûr).
- Refus en `permission-denied` avec le détail `reason: 'ai-reserved'`, distinct d'un refus de contenu.
- **Vérification d'accès** `{ check: true }` sur la même fonction, avant toute génération : pas
  d'appel à Claude, pas de quota consommé ; la page IA affiche « IA réservée » ou « non configurée »
  dès la connexion.
- Écarté : liste stockée dans Firestore (modifiable sans redéploiement, mais une étape de plus dans
  la console) ; obligation de connexion pour tout le site (non demandée).

