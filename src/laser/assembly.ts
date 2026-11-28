/**
 * Vue « Monté en 3D » : une Scène 3D ordinaire construite à partir du design laser, évaluée et
 * affichée par le moteur et l'aperçu existants. Chaque pièce découpée devient un croquis extrudé de
 * l'épaisseur du matériau ; les pièces qui portent un assemblage (`assembly`) sont mises en place,
 * les autres restent à plat, à leur place sur la planche.
 */
import { MATERIALS, type LaserDesign, type Point2 } from '../../shared/laser';
import { parseScene, type Loop, type Scene, type Vec3 } from '../../shared/scene';
import type { LaserPrepared } from './types';

/** Polygone du dessin (Y vers le bas) → contour de croquis 3D (Y vers le haut). */
function toLoop(poly: readonly Point2[]): Loop {
  const [x0, y0] = poly[0];
  return { start: [x0, -y0], segments: poly.slice(1).map(([x, y]) => ({ type: 'line' as const, to: [x, -y] as [number, number] })) };
}

export function laserAssemblyScene(design: LaserDesign, prepared: LaserPrepared, printer: { id: string; bed: Vec3 }): Scene | null {
  const objects: Record<string, unknown>[] = [];
  for (const piece of design.pieces) {
    const prep = prepared.pieces.find((p) => p.id === piece.id);
    if (!prep) continue;
    if (piece.assembly && prep.localCut.length) {
      objects.push({
        id: `${piece.id}-3d`,
        name: piece.name,
        kind: 'sketch',
        mode: 'solid',
        params: { loops: prep.localCut.filter((p) => p.length >= 3).map(toLoop), op: 'extrude', height: design.thickness },
        transform: { position: piece.assembly.position, rotation: piece.assembly.rotation },
      });
    } else if (prep.cut.length) {
      // à plat, à sa place sur la planche (vue de dessus : Y retourné)
      objects.push({
        id: `${piece.id}-3d`,
        name: piece.name,
        kind: 'sketch',
        mode: 'solid',
        params: { loops: prep.cut.filter((p) => p.length >= 3).map(toLoop), op: 'extrude', height: design.thickness },
        transform: { position: [0, design.sheet.height, 0], rotation: [0, 0, 0] },
      });
    }
  }
  if (!objects.length) return null;
  return parseScene({
    version: 1,
    name: design.name,
    unit: 'mm',
    printer,
    parts: [{ id: 'assemblage', name: 'Assemblage', colors: [MATERIALS[design.material].color], objects }],
  });
}
