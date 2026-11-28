/**
 * Design de découpe laser (Atelier › Laser) : planche, matériau, réglages du laser et pièces 2D.
 *
 * Coordonnées en millimètres, axe Y vers le BAS (comme le SVG et l'origine en haut à gauche des
 * lasers). Le design est rangé dans `Scene.laser` : il est sauvegardé, exporté en .forge3d.json et
 * annulable comme le reste de la Scène.
 */
import { z } from 'zod';
import { FONT_IDS } from './fonts';

const coord = z.number().min(-10_000).max(10_000);
export const point2Schema = z.tuple([coord, coord]);
const vec3 = z.tuple([coord, coord, coord]);
const angle3 = z.tuple([z.number().min(-3600).max(3600), z.number().min(-3600).max(3600), z.number().min(-3600).max(3600)]);

/** Polygone fermé (le dernier point rejoint le premier). */
export const polygonSchema = z.array(point2Schema).min(3).max(20_000);
/** Tracé gravé au trait, ouvert ou fermé. */
export const polylineSchema = z.object({
  points: z.array(point2Schema).min(2).max(20_000),
  closed: z.boolean().default(false),
});

/** Opérations du laser, dans l'ordre où elles doivent être exécutées (la découpe en dernier). */
export const LASER_OPS = ['engrave', 'score', 'cut'] as const;
export type LaserOp = (typeof LASER_OPS)[number];

/**
 * Convention de couleurs reconnue par les logiciels laser (LightBurn…) : un calque par couleur.
 * `dxfColor` : couleur AutoCAD (1 rouge, 5 bleu, 7 noir/blanc).
 */
export const LASER_OP_INFO: Record<LaserOp, { label: string; short: string; color: string; dxfColor: number; layer: string }> = {
  cut: { label: 'Découpe', short: 'rouge', color: '#FF0000', dxfColor: 1, layer: 'DECOUPE' },
  score: { label: 'Gravure au trait', short: 'bleu', color: '#0000FF', dxfColor: 5, layer: 'GRAVURE_TRAIT' },
  engrave: { label: 'Gravure de surface', short: 'noir', color: '#000000', dxfColor: 7, layer: 'GRAVURE_SURFACE' },
};

export const MATERIAL_IDS = ['contreplaque', 'mdf', 'acrylique', 'carton'] as const;
export type MaterialId = (typeof MATERIAL_IDS)[number];

/** Matériaux proposés : couleur d'aperçu et épaisseur habituelle. */
export const MATERIALS: Record<MaterialId, { label: string; color: string; thickness: number }> = {
  contreplaque: { label: 'Contreplaqué peuplier', color: '#D8B98E', thickness: 3 },
  mdf: { label: 'MDF', color: '#B98E62', thickness: 3 },
  acrylique: { label: 'Acrylique (plexiglas)', color: '#A9D6E5', thickness: 3 },
  carton: { label: 'Carton', color: '#C9AB7C', thickness: 2 },
};

/** Texte converti en contours par le moteur (police embarquée). */
export const laserTextSchema = z.object({
  kind: z.literal('text'),
  id: z.string().min(1).max(64),
  text: z.string().max(300),
  font: z.enum(FONT_IDS).default('moderne'),
  /** Hauteur des majuscules */
  height: z.number().min(1).max(500).default(10),
  op: z.enum(LASER_OPS).default('engrave'),
  /** Centre du bloc de texte, dans le repère de la pièce */
  x: coord.default(0),
  y: coord.default(0),
  align: z.enum(['left', 'center', 'right']).default('center'),
  letterSpacing: z.number().min(-50).max(200).default(0),
  lineSpacing: z.number().min(0.5).max(5).default(1.4),
  /** Épaississement des lettres (détails trop fins pour le laser) */
  thicken: z.number().min(0).max(2).default(0.06),
  /** Contour de découpe autour du texte, à cette distance (porte-clés « prénom ») */
  outline: z.number().min(0).max(50).optional(),
  /** Forme du contour : épouse les lettres, ou rectangle arrondi autour du texte */
  outlineShape: z.enum(['contour', 'rect']).default('contour'),
  /** Anneau d'accroche à gauche du contour (diamètre extérieur, diamètre du trou) */
  ring: z.object({ outer: z.number().min(4).max(60), hole: z.number().min(1).max(40) }).optional(),
});

/** Logo ou dessin seuillé (noir / blanc), gravé ou découpé. */
export const laserImageSchema = z.object({
  kind: z.literal('image'),
  id: z.string().min(1).max(64),
  /** Image en data URL */
  src: z.string().max(4_000_000),
  width: z.number().min(1).max(3000).default(60),
  threshold: z.number().min(0).max(255).default(128),
  invert: z.boolean().default(false),
  op: z.enum(['engrave', 'cut']).default('engrave'),
  x: coord.default(0),
  y: coord.default(0),
});

/** Forme simple modifiable : rectangle aux coins arrondis ou ellipse, centrée en (x, y). */
export const laserShapeSchema = z.object({
  kind: z.literal('shape'),
  id: z.string().min(1).max(64),
  shape: z.enum(['rect', 'ellipse']).default('rect'),
  width: z.number().min(0.5).max(3000).default(50),
  height: z.number().min(0.5).max(3000).default(30),
  corner: z.number().min(0).max(500).default(0),
  op: z.enum(LASER_OPS).default('cut'),
  x: coord.default(0),
  y: coord.default(0),
});

export const laserItemSchema = z.discriminatedUnion('kind', [laserTextSchema, laserImageSchema, laserShapeSchema]);

export const laserPieceSchema = z.object({
  id: z.string().min(1).max(64),
  name: z.string().max(120).default('Pièce'),
  /** « template » : recréée avec les réglages du modèle ; « user » : ajoutée à la main */
  origin: z.enum(['template', 'user']).default('user'),
  /** Contours découpés (pair-impair : un contour intérieur est un trou) */
  cut: z.array(polygonSchema).max(2000).default([]),
  /** Trous retirés après réunion avec les contours des textes */
  holes: z.array(polygonSchema).max(2000).default([]),
  score: z.array(polylineSchema).max(5000).default([]),
  /** Zones gravées en surface (pair-impair) */
  engrave: z.array(polygonSchema).max(5000).default([]),
  items: z.array(laserItemSchema).max(100).default([]),
  /** Coin haut-gauche du rectangle englobant, sur la planche ; absent : agencement automatique */
  position: point2Schema.optional(),
  /** Rotation en degrés (sens horaire à l'écran) */
  rotation: z.number().min(-360).max(360).default(0),
  /**
   * Assemblage pour la vue « Monté en 3D » : la pièce est posée dans le plan XY (X à droite,
   * Y = −y du dessin, épaisseur vers +Z), tournée (X puis Y puis Z) puis déplacée.
   */
  assembly: z.object({ position: vec3, rotation: angle3 }).optional(),
});

export const laserDesignSchema = z.object({
  version: z.literal(1).default(1),
  name: z.string().max(120).default('Design laser'),
  sheet: z
    .object({ width: z.number().min(20).max(3000).default(400), height: z.number().min(20).max(3000).default(300) })
    .default({ width: 400, height: 300 }),
  material: z.enum(MATERIAL_IDS).default('contreplaque'),
  /** Épaisseur du matériau (encoches des assemblages) */
  thickness: z.number().min(0.5).max(20).default(3),
  /** Largeur du trait laser (matière brûlée) */
  kerf: z.number().min(0).max(1).default(0.15),
  /** Élargit les pièces d'un demi-trait pour qu'elles gardent leurs cotes (assemblages serrés) */
  kerfCompensation: z.boolean().default(true),
  /** Espace minimal entre deux pièces sur la planche */
  spacing: z.number().min(0).max(50).default(5),
  /** Épaississement ajouté à tous les textes (correction « Épaissir les textes ») */
  textThicken: z.number().min(0).max(1).default(0),
  pieces: z.array(laserPieceSchema).max(300).default([]),
  /** Modèle paramétrique d'origine */
  template: z
    .object({
      id: z.string().max(64),
      params: z.record(z.string(), z.unknown()),
    })
    .optional(),
});

export type Point2 = z.output<typeof point2Schema>;
export type Polygon2 = Point2[];
export type Polyline = z.output<typeof polylineSchema>;
export type LaserText = z.output<typeof laserTextSchema>;
export type LaserImage = z.output<typeof laserImageSchema>;
export type LaserShape = z.output<typeof laserShapeSchema>;
export type LaserItem = z.output<typeof laserItemSchema>;
export type LaserPiece = z.output<typeof laserPieceSchema>;
export type LaserPieceInput = z.input<typeof laserPieceSchema>;
export type LaserDesign = z.output<typeof laserDesignSchema>;

export function parseLaserDesign(input: unknown): LaserDesign {
  return laserDesignSchema.parse(input);
}

/** Design vide : planche 400 × 300 de contreplaqué 3 mm. */
export function emptyLaserDesign(): LaserDesign {
  return laserDesignSchema.parse({});
}
