/**
 * Moteur laser (exécuté dans le worker, jamais sur le thread principal).
 *
 * Convertit un design laser en géométrie prête à découper : textes et logos en contours, trous,
 * placement sur la planche (manuel ou agencement automatique), compensation de la largeur du trait,
 * vérifications avant découpe et statistiques. Coordonnées en mm, Y vers le bas.
 */
import type { CrossSection, ManifoldToplevel, Vec2 as MVec2 } from 'manifold-3d';
import type { LaserDesign, LaserPiece, Point2, Polyline } from '../../shared/laser';
import type { ImageParams, TextParams } from '../../shared/scene';
import { packRects, type PackItem, type Rect } from '../laser/layout';
import type { Bounds2, LaserCheck, LaserMachine, LaserPrepared, PreparedPiece } from '../laser/types';
import { circle, roundedRect } from '../laser/shapes';
import { formatNumber, mm } from '../lib/format';
import { Arena, hashValue, LruCache } from './cache';
import { logoCrossSection, MAX_IMAGE_PX, type ImageDecoder } from './image';
import { layoutText, textCrossSection, type FontLibrary } from './text';

export interface LaserEngine {
  prepare(design: LaserDesign, machine?: LaserMachine): Promise<LaserPrepared>;
  clear(): void;
}

/** Géométrie d'une pièce dans son propre repère (avant placement). */
interface LocalPiece {
  /** Contour découpé nominal */
  cut: CrossSection | null;
  /** Contour découpé élargi d'un demi-trait (ce que le laser doit suivre) */
  cutComp: CrossSection | null;
  engrave: CrossSection | null;
  score: Polyline[];
  hasText: boolean;
  warnings: string[];
}

const AREA_EPS = 0.01;

function rotatePoint([x, y]: Point2, degrees: number): Point2 {
  const a = (degrees * Math.PI) / 180;
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [x * c - y * s, x * s + y * c];
}

function plainPolygons(cs: CrossSection | null): Point2[][] {
  if (!cs || cs.isEmpty()) return [];
  return cs.toPolygons().map((poly) => poly.map((p) => [p[0], p[1]] as Point2));
}

function perimeter(poly: readonly Point2[], closed = true): number {
  let len = 0;
  const n = poly.length;
  for (let i = 1; i < n; i++) len += Math.hypot(poly[i][0] - poly[i - 1][0], poly[i][1] - poly[i - 1][1]);
  if (closed && n > 2) len += Math.hypot(poly[0][0] - poly[n - 1][0], poly[0][1] - poly[n - 1][1]);
  return len;
}

function mergeBounds(a: Bounds2 | null, b: Bounds2 | null): Bounds2 | null {
  if (!a) return b;
  if (!b) return a;
  return {
    min: [Math.min(a.min[0], b.min[0]), Math.min(a.min[1], b.min[1])],
    max: [Math.max(a.max[0], b.max[0]), Math.max(a.max[1], b.max[1])],
  };
}

function csBounds(cs: CrossSection | null): Bounds2 | null {
  if (!cs || cs.isEmpty()) return null;
  const b = cs.bounds();
  return { min: [b.min[0], b.min[1]], max: [b.max[0], b.max[1]] };
}

function polylineBounds(lines: readonly Polyline[]): Bounds2 | null {
  let out: Bounds2 | null = null;
  for (const l of lines) for (const p of l.points) out = mergeBounds(out, { min: p, max: p });
  return out;
}

function names(pieces: readonly { name: string }[]): string {
  const list = pieces.map((p) => `« ${p.name} »`);
  return list.length > 4 ? `${list.slice(0, 4).join(', ')}…` : list.join(', ');
}

export function createLaserEngine(wasm: ManifoldToplevel, deps: { fonts: FontLibrary; decodeImage?: ImageDecoder }): LaserEngine {
  const { CrossSection } = wasm;
  const cache = new LruCache<LocalPiece>(120, (p) => {
    p.cut?.delete();
    if (p.cutComp && p.cutComp !== p.cut) p.cutComp.delete();
    p.engrave?.delete();
  });

  /** Ajoute `b` à `a` (les deux appartiennent à l'arène). */
  function add(a: CrossSection | null, b: CrossSection, arena: Arena): CrossSection {
    return a ? arena.track(a.add(b)) : b;
  }

  async function buildLocal(piece: LaserPiece, kerf: number, textThicken: number, arena: Arena): Promise<LocalPiece> {
    const warnings: string[] = [];
    let cut = piece.cut.length ? arena.track(new CrossSection(piece.cut as MVec2[][], 'EvenOdd')) : null;
    let engrave = piece.engrave.length ? arena.track(new CrossSection(piece.engrave as MVec2[][], 'EvenOdd')) : null;
    const score: Polyline[] = piece.score.map((l) => ({ points: l.points.map((p) => [p[0], p[1]] as Point2), closed: l.closed }));
    let hasText = false;
    const ringHoles: CrossSection[] = [];

    for (const item of piece.items) {
      if (item.kind === 'text') {
        if (!item.text.trim()) continue;
        hasText = true;
        const font = await deps.fonts.get(item.font);
        const layout = layoutText(font, {
          text: item.text,
          capHeight: item.height,
          align: item.align,
          letterSpacing: item.letterSpacing,
          lineSpacing: item.lineSpacing,
        });
        if (layout.missing.length) warnings.push(`« ${piece.name} » : caractère(s) absent(s) de la police : ${layout.missing.join(' ')}`);
        let cs = textCrossSection(wasm, layout, { thicken: Math.min(2, item.thicken + textThicken) } as TextParams, arena);
        if (!cs) continue;
        // police : Y vers le haut → dessin laser : Y vers le bas
        cs = arena.track(cs.mirror([0, 1]));
        const b = cs.bounds();
        const dx = item.align === 'left' ? -b.min[0] : item.align === 'right' ? -b.max[0] : -(b.min[0] + b.max[0]) / 2;
        const dy = -(b.min[1] + b.max[1]) / 2;
        cs = arena.track(cs.translate([item.x + dx, item.y + dy]));
        if (item.op === 'cut') cut = add(cut, cs, arena);
        else if (item.op === 'engrave') engrave = add(engrave, cs, arena);
        else for (const poly of plainPolygons(cs)) score.push({ points: poly, closed: true });
        if (item.outline && item.outline > 0) {
          const tb = cs.bounds();
          const m = item.outline;
          const shape =
            item.outlineShape === 'rect'
              ? arena.track(
                  arena
                    .track(
                      new CrossSection(
                        [
                          [
                            [tb.min[0], tb.min[1]],
                            [tb.max[0], tb.min[1]],
                            [tb.max[0], tb.max[1]],
                            [tb.min[0], tb.max[1]],
                          ],
                        ],
                        'NonZero',
                      ),
                    )
                    .offset(m, 'Round', 2, 48),
                )
              : arena.track(cs.offset(m, 'Round', 2, 48));
          cut = add(cut, shape, arena);
          if (item.ring) {
            // anneau collé au bord gauche du contour, trou au centre de l'anneau
            const R = item.ring.outer / 2;
            const center: Point2 = [tb.min[0] - m - 0.2 * R, (tb.min[1] + tb.max[1]) / 2];
            cut = add(cut, arena.track(arena.track(CrossSection.circle(R, 48)).translate(center)), arena);
            ringHoles.push(arena.track(arena.track(CrossSection.circle(Math.min(item.ring.hole, item.ring.outer - 2) / 2, 32)).translate(center)));
          }
        }
      } else if (item.kind === 'shape') {
        const poly =
          item.shape === 'ellipse'
            ? circle(0, 0, 1, 96).map(([x, y]) => [item.x + (x * item.width) / 2, item.y + (y * item.height) / 2] as Point2)
            : roundedRect(item.width, item.height, item.corner, item.x - item.width / 2, item.y - item.height / 2);
        if (item.op === 'score') {
          score.push({ points: poly, closed: true });
          continue;
        }
        const cs = arena.track(new CrossSection([poly as MVec2[]], 'NonZero'));
        if (item.op === 'cut') cut = add(cut, cs, arena);
        else engrave = add(engrave, cs, arena);
      } else {
        if (!deps.decodeImage) {
          warnings.push('Image : décodage indisponible.');
          continue;
        }
        let cs: CrossSection | null;
        try {
          const img = await deps.decodeImage(item.src, MAX_IMAGE_PX);
          cs = logoCrossSection(wasm, img, { width: item.width, threshold: item.threshold, invert: item.invert } as ImageParams, arena);
        } catch {
          warnings.push(`« ${piece.name} » : image illisible.`);
          continue;
        }
        if (!cs) {
          warnings.push(`« ${piece.name} » : aucun motif détecté dans l’image avec ce seuil.`);
          continue;
        }
        cs = arena.track(arena.track(cs.mirror([0, 1])).translate([item.x, item.y]));
        if (item.op === 'cut') cut = add(cut, cs, arena);
        else engrave = add(engrave, cs, arena);
      }
    }

    if (cut && piece.holes.length) cut = arena.track(cut.subtract(arena.track(new CrossSection(piece.holes as MVec2[][], 'NonZero'))));
    for (const hole of ringHoles) if (cut) cut = arena.track(cut.subtract(hole));
    if (cut) cut = arena.track(cut.simplify(0.001));
    if (cut?.isEmpty()) cut = null;
    if (engrave?.isEmpty()) engrave = null;
    const cutComp = cut && kerf > 0 ? arena.track(cut.offset(kerf / 2, 'Miter', 2)) : cut;
    return { cut, cutComp, engrave, score, hasText, warnings };
  }

  /*
   * Calculs simultanés (voir engine.ts) : une pièce en cours de construction n'est construite qu'une
   * fois, et chaque calcul travaille sur sa propre copie, faite au moment où il lit le cache, pour que
   * le cache puisse libérer l'original (éviction, plus de 120 pièces) sans casser un calcul en cours.
   */
  const pending = new Map<string, Promise<void>>();

  async function buildCached(key: string, piece: LaserPiece, kerf: number, textThicken: number): Promise<void> {
    const arena = new Arena();
    try {
      const built = await buildLocal(piece, kerf, textThicken, arena);
      // les résultats survivent à l'arène (le cache les libère)
      for (const cs of [built.cut, built.cutComp, built.engrave]) if (cs) arena.release(cs);
      cache.set(key, built);
    } finally {
      arena.dispose();
    }
  }

  function copyLocal(l: LocalPiece, arena: Arena): LocalPiece {
    const cut = l.cut ? arena.track(l.cut.translate([0, 0])) : null;
    const cutComp = !l.cutComp ? null : l.cutComp === l.cut ? cut : arena.track(l.cutComp.translate([0, 0]));
    const engrave = l.engrave ? arena.track(l.engrave.translate([0, 0])) : null;
    return { ...l, cut, cutComp, engrave };
  }

  /** Géométrie locale d'une pièce (indépendante du placement), copie appartenant à `arena`. */
  async function local(piece: LaserPiece, kerf: number, textThicken: number, arena: Arena): Promise<LocalPiece> {
    const key = hashValue({ c: piece.cut, h: piece.holes, s: piece.score, e: piece.engrave, i: piece.items, k: kerf, t: textThicken });
    for (let attempt = 0; attempt < 5; attempt++) {
      const hit = cache.get(key);
      if (hit) return copyLocal(hit, arena);
      let build = pending.get(key);
      if (!build) {
        build = buildCached(key, piece, kerf, textThicken).finally(() => pending.delete(key));
        pending.set(key, build);
      }
      await build;
    }
    throw new Error('Calcul interrompu : mémoire de calcul saturée, réessayez.');
  }

  async function prepare(design: LaserDesign, machine?: LaserMachine): Promise<LaserPrepared> {
    const kerf = design.kerfCompensation ? design.kerf : 0;
    const sheet = design.sheet;
    const arena = new Arena();
    const warnings: string[] = [];
    try {
      const locals = new Map<string, LocalPiece>();
      for (const piece of design.pieces) {
        const l = await local(piece, kerf, design.textThicken, arena);
        locals.set(piece.id, l);
        warnings.push(...l.warnings);
      }

      /** Géométrie tournée (avant translation) et son encombrement. */
      const rotated = (piece: LaserPiece, rotation: number) => {
        const l = locals.get(piece.id)!;
        const cut = l.cutComp ? arena.track(l.cutComp.rotate(rotation)) : null;
        const nominal = l.cut ? arena.track(l.cut.rotate(rotation)) : null;
        const engrave = l.engrave ? arena.track(l.engrave.rotate(rotation)) : null;
        const score = l.score.map((s) => ({ points: s.points.map((p) => rotatePoint(p, rotation)), closed: s.closed }));
        const bounds = mergeBounds(mergeBounds(csBounds(cut), csBounds(engrave)), polylineBounds(score));
        return { cut, nominal, engrave, score, bounds };
      };

      // agencement automatique des pièces sans position
      const fixed: Rect[] = [];
      const toPack: PackItem[] = [];
      for (const piece of design.pieces) {
        const { bounds } = rotated(piece, piece.rotation);
        if (!bounds) continue;
        const w = bounds.max[0] - bounds.min[0];
        const h = bounds.max[1] - bounds.min[1];
        if (piece.position) fixed.push({ x: piece.position[0], y: piece.position[1], w, h });
        else toPack.push({ id: piece.id, w, h });
      }
      const placements = packRects(toPack, sheet, design.spacing, fixed);

      const pieces: PreparedPiece[] = [];
      const footprints: { piece: PreparedPiece; region: CrossSection }[] = [];
      let cutLength = 0;
      let scoreLength = 0;
      let engraveArea = 0;
      let usedArea = 0;

      for (const piece of design.pieces) {
        const l = locals.get(piece.id)!;
        const placement = piece.position ? null : placements.get(piece.id);
        const rotation = piece.rotation + (placement?.rotated ? 90 : 0);
        const geo = rotated(piece, rotation);
        const target: Point2 = piece.position ?? (placement ? [placement.x, placement.y] : [design.spacing, design.spacing]);
        const shift: Point2 = geo.bounds ? [target[0] - geo.bounds.min[0], target[1] - geo.bounds.min[1]] : [0, 0];
        const cut = geo.cut ? arena.track(geo.cut.translate(shift)) : null;
        const nominal = geo.nominal ? arena.track(geo.nominal.translate(shift)) : null;
        const engrave = geo.engrave ? arena.track(geo.engrave.translate(shift)) : null;
        const score = geo.score.map((s) => ({ points: s.points.map((p) => [p[0] + shift[0], p[1] + shift[1]] as Point2), closed: s.closed }));
        const bounds = geo.bounds
          ? { min: [geo.bounds.min[0] + shift[0], geo.bounds.min[1] + shift[1]] as Point2, max: [geo.bounds.max[0] + shift[0], geo.bounds.max[1] + shift[1]] as Point2 }
          : null;

        const prepared: PreparedPiece = {
          id: piece.id,
          name: piece.name,
          origin: piece.origin,
          cut: plainPolygons(cut),
          score,
          engrave: plainPolygons(engrave),
          bounds,
          localCut: plainPolygons(l.cut),
          position: bounds ? bounds.min : target,
          rotation,
          autoPlaced: !piece.position,
        };
        pieces.push(prepared);
        for (const poly of prepared.cut) cutLength += perimeter(poly);
        for (const s of score) scoreLength += perimeter(s.points, s.closed);
        if (engrave) engraveArea += engrave.area();
        if (nominal) usedArea += nominal.area();
        if (bounds) {
          const region =
            cut ??
            arena.track(
              new CrossSection(
                [
                  [
                    [bounds.min[0], bounds.min[1]],
                    [bounds.max[0], bounds.min[1]],
                    [bounds.max[0], bounds.max[1]],
                    [bounds.min[0], bounds.max[1]],
                  ],
                ],
                'NonZero',
              ),
            );
          footprints.push({ piece: prepared, region });
        }
      }

      const checks = runChecks(design, pieces, footprints, locals, machine, arena);
      return {
        pieces,
        checks,
        stats: { pieces: pieces.length, cutLength, scoreLength, engraveArea, usage: usedArea / (sheet.width * sheet.height) },
        warnings,
      };
    } finally {
      arena.dispose();
    }
  }

  function runChecks(
    design: LaserDesign,
    pieces: PreparedPiece[],
    footprints: { piece: PreparedPiece; region: CrossSection }[],
    locals: Map<string, LocalPiece>,
    machine: LaserMachine | undefined,
    arena: Arena,
  ): LaserCheck[] {
    const checks: LaserCheck[] = [];
    const { width: W, height: H } = design.sheet;
    if (!pieces.length) {
      checks.push({ id: 'empty', level: 'error', message: 'Aucune pièce : choisissez un modèle ou ajoutez une forme.' });
      return checks;
    }

    const empty = pieces.filter((p) => !p.bounds);
    if (empty.length) checks.push({ id: 'emptyPiece', level: 'warn', message: `Pièce vide : ${names(empty)}`, pieceIds: empty.map((p) => p.id) });

    // planche
    const outside = pieces.filter((p) => p.bounds && (p.bounds.min[0] < -0.01 || p.bounds.min[1] < -0.01 || p.bounds.max[0] > W + 0.01 || p.bounds.max[1] > H + 0.01));
    if (outside.length) {
      checks.push({
        id: 'sheet',
        level: 'error',
        message: `${outside.length === 1 ? 'Une pièce dépasse' : `${outside.length} pièces dépassent`} de la planche`,
        detail: names(outside),
        fix: outside.some((p) => p.autoPlaced) ? 'growSheet' : 'arrange',
        pieceIds: outside.map((p) => p.id),
      });
    } else {
      checks.push({ id: 'sheet', level: 'ok', message: 'Toutes les pièces tiennent sur la planche' });
    }

    // chevauchements et espacement
    const overlapping = new Set<string>();
    const tooClose = new Set<string>();
    const gap = design.spacing;
    const grown = gap > 0 ? footprints.map((f) => arena.track(f.region.offset(gap / 2 - 0.05, 'Round', 2, 16))) : [];
    for (let i = 0; i < footprints.length; i++) {
      const a = footprints[i].piece.bounds!;
      for (let j = i + 1; j < footprints.length; j++) {
        const b = footprints[j].piece.bounds!;
        if (a.min[0] > b.max[0] + gap || b.min[0] > a.max[0] + gap || a.min[1] > b.max[1] + gap || b.min[1] > a.max[1] + gap) continue;
        const inter = arena.track(footprints[i].region.intersect(footprints[j].region));
        if (inter.area() > AREA_EPS) {
          overlapping.add(footprints[i].piece.id).add(footprints[j].piece.id);
        } else if (gap > 0 && arena.track(grown[i].intersect(grown[j])).area() > AREA_EPS) {
          tooClose.add(footprints[i].piece.id).add(footprints[j].piece.id);
        }
      }
    }
    const byIds = (ids: Set<string>) => pieces.filter((p) => ids.has(p.id));
    if (overlapping.size) {
      checks.push({ id: 'overlap', level: 'error', message: 'Des pièces se chevauchent', detail: names(byIds(overlapping)), fix: 'arrange', pieceIds: [...overlapping] });
    }
    if (tooClose.size) {
      checks.push({
        id: 'spacing',
        level: 'warn',
        message: `Pièces à moins de ${mm(gap)} l’une de l’autre`,
        detail: names(byIds(tooClose)),
        fix: 'arrange',
        pieceIds: [...tooClose],
      });
    } else if (!overlapping.size && pieces.length > 1 && gap > 0) {
      checks.push({ id: 'spacing', level: 'ok', message: `Au moins ${mm(gap)} entre les pièces` });
    }

    // détails trop fins
    const minCut = Math.max(0.8, 3 * design.kerf);
    const minEngrave = Math.max(0.2, design.kerf);
    const thin: string[] = [];
    const thinEngrave: string[] = [];
    let thinText = false;
    for (const p of pieces) {
      const l = locals.get(p.id);
      if (!l) continue;
      if (l.cut && lostByOpening(l.cut, minCut, arena) > 0.5) {
        thin.push(p.id);
        thinText ||= l.hasText;
      }
      if (l.engrave && lostByOpening(l.engrave, minEngrave, arena) > 0.3) {
        thinEngrave.push(p.id);
        thinText ||= l.hasText;
      }
    }
    if (thin.length) {
      checks.push({
        id: 'thin',
        level: 'warn',
        message: `Découpe : détails plus fins que ${mm(minCut)}`,
        detail: `${names(pieces.filter((p) => thin.includes(p.id)))} : ils risquent de casser ou de brûler.`,
        fix: thinText ? 'thickenText' : undefined,
        pieceIds: thin,
      });
    }
    if (thinEngrave.length) {
      checks.push({
        id: 'thinEngrave',
        level: 'warn',
        message: `Gravure : détails plus fins que le trait laser (${formatNumber(minEngrave, 2)} mm)`,
        detail: names(pieces.filter((p) => thinEngrave.includes(p.id))),
        fix: thinText ? 'thickenText' : undefined,
        pieceIds: thinEngrave,
      });
    }
    if (!thin.length && !thinEngrave.length) checks.push({ id: 'thin', level: 'ok', message: `Pas de détail plus fin que ${mm(minCut)} à découper` });

    // zone de travail de la machine
    if (machine) {
      const fits = W <= machine.width + 0.01 && H <= machine.height + 0.01;
      const fitsTurned = W <= machine.height + 0.01 && H <= machine.width + 0.01;
      if (!fits && !fitsTurned) {
        checks.push({
          id: 'machine',
          level: 'error',
          message: `La planche est plus grande que la zone de travail (${formatNumber(machine.width, 0)} × ${formatNumber(machine.height, 0)} mm)`,
        });
      } else if (!fits) {
        checks.push({ id: 'machine', level: 'warn', message: 'La planche ne tient dans le laser que tournée d’un quart de tour' });
      }
    }
    return checks;
  }

  /**
   * Surface perdue par une « ouverture » (érosion puis dilatation) : les parties plus fines que
   * `width`. Joints en onglet à limite élevée : les pointes (étoile, jusqu'à ~12°) sont reconstruites
   * et ne comptent pas comme des détails fragiles ; seules les bandes trop étroites disparaissent.
   */
  function lostByOpening(cs: CrossSection, width: number, arena: Arena): number {
    const eroded = arena.track(cs.offset(-width / 2, 'Miter', 10));
    const opened = arena.track(eroded.offset(width / 2, 'Miter', 10));
    return Math.max(0, cs.area() - opened.area());
  }

  return {
    prepare,
    clear: () => cache.clear(),
  };
}
