/**
 * Continuité avec le reste de Forge3D : pièces laser créées à partir d'un croquis 2D, d'un fichier
 * SVG / DXF, d'une image, d'une pièce 3D (contour vu de dessus ou tranches), ou de zéro (texte, forme).
 */
import type { LaserPieceInput, Point2 } from '../../shared/laser';
import { newId, type Vec2 } from '../../shared/scene';
import { shapePolygon, type SketchShape } from '../sketch/model';

type NewPiece = Omit<LaserPieceInput, 'id'> & { id: string };

/** Polygones Y vers le haut (croquis, 3D) → dessin laser, Y vers le bas. */
export function flipY(polys: readonly (readonly Vec2[])[]): Point2[][] {
  return polys.filter((p) => p.length >= 3).map((p) => p.map(([x, y]) => [x, -y] as Point2));
}

export function textPiece(): NewPiece {
  return {
    id: newId('l'),
    name: 'Texte',
    items: [{ kind: 'text', id: newId('t'), text: 'Texte', font: 'moderne', height: 12, op: 'engrave' }],
  };
}

export function shapePiece(shape: 'rect' | 'ellipse'): NewPiece {
  return {
    id: newId('l'),
    name: shape === 'rect' ? 'Rectangle' : 'Cercle',
    items: [{ kind: 'shape', id: newId('f'), shape, width: shape === 'rect' ? 60 : 50, height: shape === 'rect' ? 40 : 50, corner: shape === 'rect' ? 4 : 0, op: 'cut' }],
  };
}

export function imagePiece(src: string, name = 'Image gravée'): NewPiece {
  return { id: newId('l'), name, items: [{ kind: 'image', id: newId('i'), src, width: 60, op: 'engrave' }] };
}

/** Croquis 2D (ou dessin importé) : les contours deviennent la découpe (contour intérieur = trou). */
export function sketchPiece(shapes: readonly SketchShape[], name: string): NewPiece | null {
  const polys = shapes.map((s) => shapePolygon(s)).filter((p) => p.length >= 3);
  if (!polys.length) return null;
  return { id: newId('l'), name, cut: flipY(polys) };
}

/** Silhouette vue de dessus d'une pièce 3D. */
export function contourPiece(contour: Vec2[][], name: string): NewPiece | null {
  const cut = flipY(contour);
  return cut.length ? { id: newId('l'), name: `Contour de ${name}`, cut } : null;
}

/**
 * Tranches d'une pièce 3D, à découper puis empiler : chaque tranche porte, gravé au trait, le
 * contour de la suivante pour guider le collage.
 */
export function slicePieces(slices: Vec2[][][], name: string): NewPiece[] {
  const n = slices.length;
  const out: NewPiece[] = [];
  slices.forEach((slice, i) => {
    const cut = flipY(slice);
    if (!cut.length) return;
    const next = i + 1 < n ? flipY(slices[i + 1]) : [];
    out.push({
      id: newId('l'),
      name: `${name} — tranche ${i + 1}/${n}`,
      cut,
      score: next.map((points) => ({ points, closed: true })),
    });
  });
  return out;
}
