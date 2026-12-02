/**
 * Moteur géométrique Forge3D (manifold-3d). Indépendant de l'environnement :
 * utilisé par le Web Worker du navigateur et par les tests Node.
 */
import type { CrossSection, Manifold, ManifoldToplevel } from 'manifold-3d';
import type { Loop, Part, SceneObject, Vec2, Vec3 } from '../../shared/scene';
import { shellLoops } from './sketchOps';
import { checkBed, checkFlat, checkManifold, checkOverhang, checkThin, findThinZ, measureOverhangs } from './analysis';
import { Arena, hashValue, LruCache } from './cache';
import { toTriangleSoup, validateTriangleSoup } from './meshCheck';
import { applyTransform, buildPrimitive, type LeafObject, type PrimitiveBuilders } from './primitives';
import { objectFilament } from '../lib/filaments';
import { alignToDown, eulerXYZ } from '../lib/rotation';
import { writeBinaryStl } from './stl';
import type { Bounds, ColorSplit, ExportedFile, ExportedRegion, MeshData, ObjectEvaluation, PartColorRegions, PartEvaluation, PartReport } from './types';

/** Angle au-delà duquel une arête est rendue vive dans l'aperçu (degrés). */
const SHARP_ANGLE = 50;

/** Tolérance de nettoyage du maillage exporté (mm) : supprime les éclats microscopiques. */
const EXPORT_TOLERANCE = 0.001;

interface PartEntry {
  /** Résultat en coordonnées de modélisation */
  manifold: Manifold;
  /** Résultat dans l'orientation d'impression */
  printManifold: Manifold;
  evaluation: Omit<PartEvaluation, 'mesh'>;
  mesh: MeshData;
  report?: PartReport;
  reportBedKey?: string;
  /** Maillage d'export (orientation d'impression, nettoyé), calculé à la demande */
  exportManifold?: Manifold;
}

export interface Engine {
  evaluatePart(part: Part): Promise<PartEvaluation>;
  evaluateObject(obj: SceneObject): Promise<ObjectEvaluation>;
  analyzePart(part: Part, bed: Vec3): Promise<PartReport>;
  exportPart(part: Part, fileName: string): Promise<ExportedFile>;
  /** Volumes de chaque couleur (module multicolore), pour l'aperçu et le poids de filament */
  colorRegions(part: Part, split: ColorSplit): Promise<PartColorRegions>;
  /** « Poser sur une face » : rotation qui pose la plus grande face de l'objet sur le plateau, et hauteur à donner */
  layFlat(obj: SceneObject): Promise<{ rotation: Vec3; z: number } | null>;
  /** Volumes de chaque couleur dans l'orientation d'impression, prêts pour le 3MF */
  exportColorRegions(part: Part, split: ColorSplit): Promise<ExportedRegion[]>;
  /** Creuse un croquis en paroi d'épaisseur constante */
  shellSketch(loops: Loop[], thickness: number, mode: 'revolve' | 'extrude'): Loop[];
  /**
   * Contours 2D d'une pièce (Y vers le haut) pour la découpe laser : silhouette vue de dessus, ou
   * tranches horizontales tous les `step` mm (au milieu de chaque tranche).
   */
  outlinePart(part: Part, mode: 'contour' | 'tranches', step: number): Promise<{ contour: Vec2[][]; slices: Vec2[][][]; height: number } | null>;
  clear(): void;
}

export function createEngine(wasm: ManifoldToplevel, builders: PrimitiveBuilders = {}): Engine {
  const primitives = new LruCache<Manifold>(150, (m) => m.delete());
  const objects = new LruCache<{ manifold: Manifold; mesh: MeshData; bounds: Bounds }>(80, (e) => e.manifold.delete());
  // au moins autant d'entrées que de pièces possibles dans une scène (20)
  const parts = new LruCache<PartEntry>(24, (e) => {
    e.exportManifold?.delete();
    if (e.printManifold !== e.manifold) e.printManifold.delete();
    e.manifold.delete();
  });

  function exportMesh(entry: PartEntry) {
    if (!entry.exportManifold) entry.exportManifold = entry.printManifold.simplify(EXPORT_TOLERANCE);
    return entry.exportManifold.getMesh();
  }

  /*
   * Calculs simultanés : le worker traite plusieurs demandes à la fois (pièce, objets, vérifications),
   * qui s'entrelacent à chaque `await` (chargement d'une police, d'une image). Deux règles évitent
   * qu'un calcul utilise un objet WASM que le cache vient de libérer :
   * 1. une primitive (ou une pièce) en cours de construction n'est construite qu'une fois ; les autres
   *    demandes attendent le même résultat au lieu de le reconstruire puis de remplacer l'original ;
   * 2. chaque calcul travaille sur sa propre copie (`translate([0, 0, 0])`, qui partage la géométrie
   *    sans la recopier), faite au moment même où il lit le cache.
   */
  const pendingPrimitives = new Map<string, Promise<{ built: boolean; warnings: string[] }>>();
  const pendingParts = new Map<string, Promise<PartEvaluation | null>>();
  const MAX_CACHE_RETRIES = 5;

  /** Construit une primitive et la met en cache. */
  async function buildCachedPrimitive(key: string, obj: LeafObject): Promise<{ built: boolean; warnings: string[] }> {
    const warnings: string[] = [];
    const m = await buildPrimitive(wasm, obj, builders, warnings);
    if (!m) return { built: false, warnings };
    const status = m.status();
    if (status !== 'NoError') {
      warnings.push(`Objet « ${obj.name || obj.kind} » : géométrie invalide (${status}).`);
      m.delete();
      return { built: false, warnings };
    }
    primitives.set(key, m);
    return { built: true, warnings };
  }

  /** Primitive (copie appartenant à `arena`), construite une seule fois même si plusieurs calculs la demandent. */
  async function primitive(obj: LeafObject, warnings: string[], arena: Arena): Promise<Manifold | null> {
    const key = `${obj.kind}:${hashValue(obj.params)}`;
    for (let attempt = 0; attempt < MAX_CACHE_RETRIES; attempt++) {
      const cached = primitives.get(key);
      if (cached) return arena.track(cached.translate([0, 0, 0]));
      let pending = pendingPrimitives.get(key);
      if (!pending) {
        pending = buildCachedPrimitive(key, obj).finally(() => pendingPrimitives.delete(key));
        pendingPrimitives.set(key, pending);
      }
      const result = await pending;
      warnings.push(...result.warnings);
      if (!result.built) return null;
      // construite : relue du cache au tour suivant (reconstruite si elle en a été évincée entre-temps)
    }
    throw new Error('Calcul interrompu : mémoire de calcul saturée, réessayez.');
  }

  /** Union des solides puis soustraction des trous (récursif pour les groupes). */
  async function evalObjects(list: readonly SceneObject[], arena: Arena, warnings: string[]): Promise<Manifold | null> {
    const solids: Manifold[] = [];
    const holes: Manifold[] = [];
    for (const o of list) {
      if (o.hidden) continue;
      const m = await evalObject(o, arena, warnings);
      if (!m || m.isEmpty()) continue;
      (o.mode === 'hole' ? holes : solids).push(m);
    }
    if (!solids.length) return null;
    let result = solids.length === 1 ? solids[0] : arena.track(wasm.Manifold.union(solids));
    if (holes.length) {
      const holeUnion = holes.length === 1 ? holes[0] : arena.track(wasm.Manifold.union(holes));
      result = arena.track(result.subtract(holeUnion));
    }
    return result;
  }

  async function evalObject(o: SceneObject, arena: Arena, warnings: string[]): Promise<Manifold | null> {
    const base = o.kind === 'group' ? await evalObjects(o.children, arena, warnings) : await primitive(o, warnings, arena);
    if (!base) return null;
    return applyTransform(base, o.transform, arena);
  }

  /** Pièce en cache, calculée une seule fois même si plusieurs demandes arrivent ensemble. */
  async function partEntry(part: Part): Promise<{ entry: PartEntry | null; evaluation: PartEvaluation }> {
    const hash = hashValue({ o: part.objects, p: part.printOrientation ?? 'asModeled' });
    for (let attempt = 0; attempt < MAX_CACHE_RETRIES; attempt++) {
      const cached = parts.get(hash);
      if (cached) return { entry: cached, evaluation: { ...cached.evaluation, partId: part.id, mesh: cloneMesh(cached.mesh) } };
      let pending = pendingParts.get(hash);
      if (!pending) {
        pending = buildPart(part, hash).finally(() => pendingParts.delete(hash));
        pendingParts.set(hash, pending);
      }
      const failed = await pending;
      if (failed) return { entry: null, evaluation: { ...failed, partId: part.id } };
    }
    throw new Error('Calcul interrompu : mémoire de calcul saturée, réessayez.');
  }

  /** Calcule une pièce et la met en cache ; renvoie l'évaluation seulement en cas d'échec (pièce vide ou invalide). */
  async function buildPart(part: Part, hash: string): Promise<PartEvaluation | null> {
    const t0 = now();
    const arena = new Arena();
    const warnings: string[] = [];
    const empty = (status: 'empty' | 'error', error?: string): PartEvaluation => ({
      partId: part.id,
      hash,
      status,
      error,
      mesh: null,
      bounds: null,
      printMatrix: identity(),
      printBounds: null,
      volume: 0,
      triangleCount: 0,
      warnings,
      durationMs: now() - t0,
    });
    try {
      const result = await evalObjects(part.objects, arena, warnings);
      if (!result || result.isEmpty()) return empty('empty');
      const status = result.status();
      if (status !== 'NoError') return empty('error', `Géométrie invalide (${status})`);

      // Copie possédée par le cache (le résultat appartient à l'arène).
      const manifold = result.translate([0, 0, 0]);
      const bounds = toBounds(manifold.boundingBox());
      const { printManifold, printMatrix } = toPrintOrientation(manifold, part.printOrientation, arena);
      const printBounds = toBounds(printManifold.boundingBox());
      const mesh = extractMesh(manifold, arena);
      const evaluation: Omit<PartEvaluation, 'mesh'> = {
        partId: part.id,
        hash,
        status: 'ok',
        bounds,
        printMatrix,
        printBounds,
        volume: manifold.volume(),
        triangleCount: mesh.indices.length / 3,
        warnings,
        durationMs: now() - t0,
      };
      const entry: PartEntry = { manifold, printManifold, evaluation, mesh };
      parts.set(hash, entry);
      return null;
    } catch (err) {
      return empty('error', errorMessage(err));
    } finally {
      arena.dispose();
    }
  }

  function toPrintOrientation(m: Manifold, orientation: Part['printOrientation'], arena: Arena) {
    if (orientation !== 'flatOnBack') return { printManifold: m, printMatrix: identity() };
    // Couchée sur le dos : rotation de −90° autour de X (le dos, côté +Y, va sur le plateau),
    // puis centrage en XY et pose sur z = 0.
    const rotated = arena.track(m.rotate([-90, 0, 0]));
    const b = rotated.boundingBox();
    const t: Vec3 = [-(b.min[0] + b.max[0]) / 2, -(b.min[1] + b.max[1]) / 2, -b.min[2]];
    const printManifold = rotated.translate(t);
    // Matrice colonne-major : T × Rx(−90°) ; (x, y, z) → (x + tx, z + ty, −y + tz)
    const printMatrix = [1, 0, 0, 0, 0, 0, -1, 0, 0, 1, 0, 0, t[0], t[1], t[2], 1];
    return { printManifold, printMatrix };
  }

  const regionCache = new LruCache<PartColorRegions>(24);

  /**
   * Volumes disjoints de chaque couleur, dans l'espace demandé.
   * - Par élément : chaque objet de premier niveau prend son filament ; là où des objets se recouvrent,
   *   le dernier de la liste l'emporte (un texte encastré dans une plaque garde sa couleur). Les trous
   *   traversent toutes les couleurs, comme pour la pièce entière.
   * - Par hauteur : la pièce, dans l'orientation d'impression, est coupée aux hauteurs des changements.
   */
  async function buildRegions(part: Part, split: ColorSplit, space: 'model' | 'print', arena: Arena, warnings: string[]) {
    const { entry, evaluation } = await partEntry(part);
    if (!entry) return { regions: [] as { filament: number; m: Manifold }[], evaluation };
    const identity = evaluation.printMatrix.every((v, i) => v === (i % 5 === 0 ? 1 : 0));
    const toPrint = (m: Manifold) => (identity ? m : arena.track(m.transform(evaluation.printMatrix as Parameters<Manifold['transform']>[0])));
    const regions: { filament: number; m: Manifold }[] = [];

    if (split.mode === 'height') {
      if (space === 'model') throw new Error('Tranches par hauteur : seulement dans l’orientation d’impression');
      // copie possédée par ce calcul (l'original appartient au cache)
      const whole = arena.track(entry.printManifold.translate([0, 0, 0]));
      const cuts = [Number.NEGATIVE_INFINITY, ...split.breaks, Number.POSITIVE_INFINITY];
      for (let i = 0; i < cuts.length - 1; i++) {
        let m = whole;
        if (Number.isFinite(cuts[i])) m = arena.track(m.trimByPlane([0, 0, 1], cuts[i]));
        if (Number.isFinite(cuts[i + 1])) m = arena.track(m.trimByPlane([0, 0, -1], -cuts[i + 1]));
        if (!m.isEmpty()) regions.push({ filament: split.slots[i] ?? split.slots[split.slots.length - 1] ?? 1, m });
      }
    } else {
      const solids: { filament: number; m: Manifold }[] = [];
      const holes: Manifold[] = [];
      for (const o of part.objects) {
        if (o.hidden) continue;
        const m = await evalObject(o, arena, warnings);
        if (!m || m.isEmpty()) continue;
        if (o.mode === 'hole') holes.push(m);
        else solids.push({ filament: objectFilament(o), m });
      }
      const holeUnion = holes.length ? (holes.length === 1 ? holes[0] : arena.track(wasm.Manifold.union(holes))) : null;
      const byFilament = new Map<number, Manifold[]>();
      let later: Manifold | null = null;
      for (let i = solids.length - 1; i >= 0; i--) {
        const { filament, m } = solids[i];
        const own: Manifold = later ? arena.track(m.subtract(later)) : m;
        later = later ? arena.track(later.add(m)) : m;
        if (own.isEmpty()) continue;
        byFilament.set(filament, [...(byFilament.get(filament) ?? []), own]);
      }
      for (const filament of [...byFilament.keys()].sort((a, b) => a - b)) {
        const list = byFilament.get(filament)!;
        let m = list.length === 1 ? list[0] : arena.track(wasm.Manifold.union(list));
        if (holeUnion) m = arena.track(m.subtract(holeUnion));
        if (m.isEmpty()) continue;
        regions.push({ filament, m: space === 'print' ? toPrint(m) : m });
      }
    }
    // une même couleur peut revenir (tranches 1, 2, 1) : un seul volume par emplacement
    const merged = new Map<number, Manifold[]>();
    for (const r of regions) merged.set(r.filament, [...(merged.get(r.filament) ?? []), r.m]);
    return {
      regions: [...merged.entries()].map(([filament, list]) => ({ filament, m: list.length === 1 ? list[0] : arena.track(wasm.Manifold.union(list)) })),
      evaluation,
    };
  }

  return {
    async colorRegions(part, split) {
      const hash = hashValue({ o: part.objects, p: part.printOrientation ?? 'asModeled', s: split });
      const cached = regionCache.get(hash);
      if (cached) return { ...cached, partId: part.id, regions: cached.regions.map((r) => ({ ...r, mesh: cloneMesh(r.mesh) })) };
      const arena = new Arena();
      const warnings: string[] = [];
      try {
        const { regions, evaluation } = await buildRegions(part, split, split.mode === 'height' ? 'print' : 'model', arena, warnings);
        if (evaluation.status !== 'ok') return { partId: part.id, hash, status: evaluation.status, error: evaluation.error, regions: [] };
        const result: PartColorRegions = {
          partId: part.id,
          hash,
          status: 'ok',
          regions: regions.map((r) => ({ filament: r.filament, volume: r.m.volume(), mesh: extractMesh(r.m, arena) })),
        };
        regionCache.set(hash, result);
        return { ...result, regions: result.regions.map((r) => ({ ...r, mesh: cloneMesh(r.mesh) })) };
      } catch (err) {
        return { partId: part.id, hash, status: 'error', error: errorMessage(err), regions: [] };
      } finally {
        arena.dispose();
      }
    },

    async layFlat(obj) {
      const arena = new Arena();
      try {
        const base = obj.kind === 'group' ? await evalObjects(obj.children, arena, []) : await primitive(obj, [], arena);
        if (!base || base.isEmpty()) return null;
        const s = obj.transform.scale;
        const scaled = s ? arena.track(base.scale(s)) : base;
        const hull = arena.track(scaled.hull());
        const mesh = hull.getMesh();
        const v = mesh.vertProperties;
        const n = mesh.numProp;
        const t = mesh.triVerts;
        // faces de l'enveloppe convexe regroupées par normale : la plus grande surface l'emporte
        const areas = new Map<string, { area: number; normal: Vec3 }>();
        for (let i = 0; i < t.length; i += 3) {
          const [a, b, c] = [t[i] * n, t[i + 1] * n, t[i + 2] * n];
          const u: Vec3 = [v[b] - v[a], v[b + 1] - v[a + 1], v[b + 2] - v[a + 2]];
          const w: Vec3 = [v[c] - v[a], v[c + 1] - v[a + 1], v[c + 2] - v[a + 2]];
          const cr: Vec3 = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
          const len = Math.hypot(...cr);
          if (len < 1e-9) continue;
          const nrm: Vec3 = [cr[0] / len, cr[1] / len, cr[2] / len];
          const key = nrm.map((x) => Math.round(x * 500)).join(',');
          const e = areas.get(key);
          if (e) e.area += len / 2;
          else areas.set(key, { area: len / 2, normal: nrm });
        }
        let best: { area: number; normal: Vec3 } | null = null;
        for (const e of areas.values()) if (!best || e.area > best.area + 1e-6) best = e;
        if (!best) return null;
        const rotation = eulerXYZ(alignToDown(best.normal));
        const rotated = arena.track(scaled.rotate(rotation));
        return { rotation, z: -rotated.boundingBox().min[2] };
      } finally {
        arena.dispose();
      }
    },

    async exportColorRegions(part, split) {
      const arena = new Arena();
      try {
        const { regions } = await buildRegions(part, split, 'print', arena, []);
        if (!regions.length) throw new Error(`La pièce « ${part.name} » est vide.`);
        return regions.map(({ filament, m }) => {
          const clean = arena.track(m.simplify(EXPORT_TOLERANCE));
          const raw = clean.getMesh();
          const vertices = stridePositions(raw.vertProperties, raw.numProp);
          const triangles = new Uint32Array(raw.triVerts);
          return { filament, vertices, triangles, validation: validateTriangleSoup(toTriangleSoup(raw.vertProperties, raw.triVerts, raw.numProp)) };
        });
      } finally {
        arena.dispose();
      }
    },

    async evaluatePart(part) {
      return (await partEntry(part)).evaluation;
    },

    async evaluateObject(obj) {
      const key = hashValue({ ...obj, transform: undefined, mode: undefined, name: undefined, locked: undefined });
      const cached = objects.get(key);
      if (cached) return { objectId: obj.id, status: 'ok', mesh: cloneMesh(cached.mesh), bounds: cached.bounds };
      const arena = new Arena();
      const warnings: string[] = [];
      try {
        const base =
          obj.kind === 'group' ? await evalObjects(obj.children, arena, warnings) : await primitive(obj, warnings, arena);
        if (!base || base.isEmpty())
          return { objectId: obj.id, status: 'empty', error: warnings[0], mesh: null, bounds: null };
        const manifold = base.translate([0, 0, 0]);
        const mesh = extractMesh(manifold, arena);
        const bounds = toBounds(manifold.boundingBox());
        objects.set(key, { manifold, mesh, bounds });
        return { objectId: obj.id, status: 'ok', mesh: cloneMesh(mesh), bounds };
      } catch (err) {
        return { objectId: obj.id, status: 'error', error: errorMessage(err), mesh: null, bounds: null };
      } finally {
        arena.dispose();
      }
    },

    async analyzePart(part, bed) {
      const t0 = now();
      const { entry, evaluation } = await partEntry(part);
      const bedKey = bed.join('x');
      if (entry?.report && entry.reportBedKey === bedKey) return { ...entry.report, partId: part.id };
      if (!entry || !evaluation.printBounds) {
        const report: PartReport = {
          partId: part.id,
          hash: evaluation.hash,
          checks: [checkManifold(null)],
          validation: null,
          printSize: null,
          overhangArea: 0,
          thinZ: [],
          durationMs: now() - t0,
        };
        return report;
      }
      const arena = new Arena();
      try {
        const pb = evaluation.printBounds;
        const size: Vec3 = [pb.max[0] - pb.min[0], pb.max[1] - pb.min[1], pb.max[2] - pb.min[2]];
        const raw = exportMesh(entry);
        const positions = raw.vertProperties;
        const indices = raw.triVerts;
        const validation = validateTriangleSoup(toTriangleSoup(positions, indices, raw.numProp));
        const overhang = measureOverhangs(entry.printManifold, stridePositions(positions, raw.numProp), indices);
        const thinZ = findThinZ(entry.printManifold, pb);
        const report: PartReport = {
          partId: part.id,
          hash: evaluation.hash,
          checks: [
            checkBed(size, bed),
            checkManifold(validation),
            checkThin(thinZ, size),
            checkOverhang(overhang.area, overhang.maxZ),
            checkFlat(pb),
          ],
          validation,
          printSize: size,
          overhangArea: overhang.area,
          thinZ,
          durationMs: now() - t0,
        };
        entry.report = report;
        entry.reportBedKey = bedKey;
        return report;
      } finally {
        arena.dispose();
      }
    },

    async exportPart(part, fileName) {
      const { entry } = await partEntry(part);
      if (!entry) throw new Error(`La pièce « ${part.name} » est vide.`);
      const raw = exportMesh(entry);
      const soup = toTriangleSoup(raw.vertProperties, raw.triVerts, raw.numProp);
      const validation = validateTriangleSoup(soup);
      return { partId: part.id, fileName, data: writeBinaryStl(soup), validation };
    },

    shellSketch(loops, thickness, mode) {
      return shellLoops(wasm, loops, thickness, mode);
    },

    async outlinePart(part, mode, step) {
      const { entry } = await partEntry(part);
      if (!entry) return null;
      const m = entry.manifold;
      const bb = m.boundingBox();
      const height = bb.max[2] - bb.min[2];
      const plain = (cs: CrossSection) => {
        try {
          return cs.toPolygons().map((poly) => poly.map((v) => [v[0], v[1]] as Vec2));
        } finally {
          cs.delete();
        }
      };
      if (mode === 'contour') return { contour: plain(m.project()), slices: [], height };
      const slices: Vec2[][][] = [];
      const count = Math.min(200, Math.max(1, Math.round(height / Math.max(0.2, step))));
      const dz = height / count;
      for (let i = 0; i < count; i++) slices.push(plain(m.slice(bb.min[2] + dz * (i + 0.5))));
      return { contour: [], slices, height };
    },

    clear() {
      regionCache.clear();
      parts.clear();
      objects.clear();
      primitives.clear();
    },
  };

  /** Maillage pour l'aperçu, avec normales lissées sauf sur les arêtes vives. */
  function extractMesh(m: Manifold, arena: Arena): MeshData {
    const withNormals = arena.track(m.calculateNormals(0, SHARP_ANGLE));
    const mesh = withNormals.getMesh(0);
    const n = mesh.numProp;
    const vertCount = mesh.vertProperties.length / n;
    const positions = new Float32Array(vertCount * 3);
    const normals = new Float32Array(vertCount * 3);
    for (let i = 0; i < vertCount; i++) {
      positions[i * 3] = mesh.vertProperties[i * n];
      positions[i * 3 + 1] = mesh.vertProperties[i * n + 1];
      positions[i * 3 + 2] = mesh.vertProperties[i * n + 2];
      normals[i * 3] = mesh.vertProperties[i * n + 3];
      normals[i * 3 + 1] = mesh.vertProperties[i * n + 4];
      normals[i * 3 + 2] = mesh.vertProperties[i * n + 5];
    }
    return { positions, normals, indices: new Uint32Array(mesh.triVerts) };
  }
}

function stridePositions(props: Float32Array, stride: number): Float32Array {
  if (stride === 3) return props;
  const n = props.length / stride;
  const out = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    out[i * 3] = props[i * stride];
    out[i * 3 + 1] = props[i * stride + 1];
    out[i * 3 + 2] = props[i * stride + 2];
  }
  return out;
}

function cloneMesh(m: MeshData): MeshData {
  return { positions: m.positions.slice(), normals: m.normals.slice(), indices: m.indices.slice() };
}

function toBounds(b: { min: number[]; max: number[] }): Bounds {
  return { min: [b.min[0], b.min[1], b.min[2]], max: [b.max[0], b.max[1], b.max[2]] };
}

function identity(): number[] {
  return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
}

function now(): number {
  return typeof performance !== 'undefined' ? performance.now() : Date.now();
}

function errorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  return String(err);
}
