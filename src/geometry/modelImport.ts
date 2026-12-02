/**
 * Import de modèles 3D (STL binaire ou ASCII, 3MF) : lecture, soudure des sommets, réparation
 * (faces retournées, trous bouchés), unités et recentrage. Exécuté dans le worker (et dans les tests).
 *
 * Deux étapes : `inspectModel` lit et répare, et donne un résumé (objets, tailles, couleurs, unités
 * probables) ; `finishImport` applique l'échelle choisie et rend les maillages définitifs, chacun recentré
 * sur le centre de la base de son objet (convention de Forge3D).
 */
import JSZip from 'jszip';
import type { Manifold, ManifoldToplevel } from 'manifold-3d';
import type { Vec3 } from '../../shared/scene';
import { hashBytes } from './cache';
import { readBinaryStl } from './stl';

export const MAX_IMPORT_TRIANGLES = 2_000_000;

interface IndexedMesh {
  vertices: Float32Array;
  triangles: Uint32Array;
}

export interface RepairReport {
  /** Triangles dégénérés ou en double retirés */
  removed: number;
  /** Faces retournées pour une orientation cohérente */
  flipped: number;
  /** Trous bouchés */
  holes: number;
}

interface ParsedPart {
  name: string;
  /** Emplacement de filament indiqué par le fichier (3MF de Bambu Studio) */
  slot?: number;
  /** Couleur indiquée par le fichier */
  color?: string;
  mesh: IndexedMesh;
}

interface ParsedObject {
  name: string;
  parts: ParsedPart[];
}

export interface ImportSummary {
  token: string;
  format: 'stl' | '3mf';
  fileName: string;
  /** Unités lues dans le fichier (3MF) ; un STL n'en a pas : millimètres supposés */
  unitNote: string;
  objects: {
    name: string;
    /** Taille en mm (unités du fichier appliquées) */
    size: Vec3;
    triangles: number;
    parts: { name: string; slot?: number; color?: string }[];
  }[];
  /** Taille de l'ensemble (mm) */
  size: Vec3;
  repair: RepairReport;
  /** Échelles proposées quand la taille paraît fausse (fichier en cm, en pouces…) */
  suggestions: { factor: number; label: string }[];
  warnings: string[];
}

export interface ImportedPartMesh {
  name: string;
  slot?: number;
  color?: string;
  assetId: string;
  vertices: Float32Array;
  triangles: Uint32Array;
}

export interface ImportedObjectMesh {
  name: string;
  /** Centre de la base de l'objet dans le fichier (mm), pour garder la disposition d'origine */
  origin: Vec3;
  size: Vec3;
  parts: ImportedPartMesh[];
}

// ---------------------------------------------------------------------------------------------
// Lecture

function baseName(fileName: string): string {
  return fileName.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim() || 'Modèle importé';
}

/** STL ASCII → soupe de triangles (9 nombres par triangle). */
function readAsciiStl(text: string): Float32Array {
  const re = /vertex\s+([-+0-9.eE]+)\s+([-+0-9.eE]+)\s+([-+0-9.eE]+)/g;
  const values: number[] = [];
  for (const m of text.matchAll(re)) values.push(Number(m[1]), Number(m[2]), Number(m[3]));
  if (!values.length || values.length % 9) throw new Error('STL illisible : aucun triangle trouvé.');
  return new Float32Array(values);
}

export function readStl(data: ArrayBuffer): Float32Array {
  if (data.byteLength >= 84) {
    const n = new DataView(data).getUint32(80, true);
    if (84 + n * 50 === data.byteLength) return readBinaryStl(data);
  }
  const head = new TextDecoder().decode(new Uint8Array(data, 0, Math.min(data.byteLength, 512)));
  if (/^\s*solid/i.test(head)) return readAsciiStl(new TextDecoder().decode(data));
  throw new Error('Ce fichier n’est pas un STL valide.');
}

/** Soude les sommets confondus (au 1/10 000 de mm près) d'une soupe ou d'un maillage indexé. */
export function weld(vertices: Float32Array, triangles?: Uint32Array): IndexedMesh {
  const tris = triangles ?? Uint32Array.from({ length: vertices.length / 3 }, (_, i) => i);
  const map = new Map<string, number>();
  const remap = new Uint32Array(vertices.length / 3);
  const out: number[] = [];
  for (let i = 0; i < vertices.length / 3; i++) {
    const x = vertices[i * 3];
    const y = vertices[i * 3 + 1];
    const z = vertices[i * 3 + 2];
    const key = `${Math.round(x * 1e4)},${Math.round(y * 1e4)},${Math.round(z * 1e4)}`;
    let idx = map.get(key);
    if (idx === undefined) {
      idx = out.length / 3;
      map.set(key, idx);
      out.push(x, y, z);
    }
    remap[i] = idx;
  }
  const t = new Uint32Array(tris.length);
  for (let i = 0; i < tris.length; i++) t[i] = remap[tris[i]];
  return { vertices: new Float32Array(out), triangles: t };
}

const UNIT_SCALE: Record<string, number> = { micron: 0.001, millimeter: 1, centimeter: 10, inch: 25.4, foot: 304.8, meter: 1000 };
const UNIT_LABEL: Record<string, string> = {
  micron: 'microns',
  millimeter: 'millimètres',
  centimeter: 'centimètres',
  inch: 'pouces',
  foot: 'pieds',
  meter: 'mètres',
};

function attrs(s: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of s.matchAll(/([\w:.-]+)\s*=\s*"([^"]*)"/g)) out[m[1]] = m[2];
  return out;
}

function decodeXml(s: string): string {
  return s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
}

type Mat = number[]; // 3MF : 12 nombres, point × M (ligne)
const IDENTITY: Mat = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0];

function parseMat(s: string | undefined): Mat {
  if (!s) return IDENTITY;
  const v = s.trim().split(/\s+/).map(Number);
  return v.length === 12 && v.every(Number.isFinite) ? v : IDENTITY;
}

/** a puis b */
function compose(a: Mat, b: Mat): Mat {
  const r = new Array(12).fill(0);
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 3; j++) {
      let v = i === 3 ? b[9 + j] : 0;
      for (let k = 0; k < 3; k++) v += a[i * 3 + k] * b[k * 3 + j];
      r[i * 3 + j] = v;
    }
  return r;
}

function transformed(mesh: IndexedMesh, m: Mat, scale: number): IndexedMesh {
  const v = new Float32Array(mesh.vertices.length);
  for (let i = 0; i < v.length; i += 3) {
    const x = mesh.vertices[i];
    const y = mesh.vertices[i + 1];
    const z = mesh.vertices[i + 2];
    v[i] = (x * m[0] + y * m[3] + z * m[6] + m[9]) * scale;
    v[i + 1] = (x * m[1] + y * m[4] + z * m[7] + m[10]) * scale;
    v[i + 2] = (x * m[2] + y * m[5] + z * m[8] + m[11]) * scale;
  }
  return { vertices: v, triangles: mesh.triangles };
}

interface ModelFile {
  unit: string;
  meshes: Map<string, { name?: string; pid?: string; pindex?: string; mesh?: IndexedMesh; components?: { objectid: string; transform: Mat; path?: string }[] }>;
  items: { objectid: string; transform: Mat }[];
  colors: Map<string, string[]>;
}

function parseModelXml(xml: string): ModelFile {
  const unit = attrs(xml.match(/<(?:\w+:)?model\b([^>]*)>/)?.[1] ?? '').unit ?? 'millimeter';
  const colors = new Map<string, string[]>();
  for (const m of xml.matchAll(/<(?:\w+:)?basematerials\b([^>]*)>([\s\S]*?)<\/(?:\w+:)?basematerials>/g)) {
    const id = attrs(m[1]).id;
    colors.set(id, [...m[2].matchAll(/<(?:\w+:)?base\b([^>]*)\/?>/g)].map((b) => (attrs(b[1]).displaycolor ?? '').slice(0, 7)));
  }
  for (const m of xml.matchAll(/<(?:\w+:)?colorgroup\b([^>]*)>([\s\S]*?)<\/(?:\w+:)?colorgroup>/g)) {
    const id = attrs(m[1]).id;
    colors.set(id, [...m[2].matchAll(/<(?:\w+:)?color\b([^>]*)\/?>/g)].map((b) => (attrs(b[1]).color ?? '').slice(0, 7)));
  }
  const meshes: ModelFile['meshes'] = new Map();
  for (const m of xml.matchAll(/<(?:\w+:)?object\b([^>]*)>([\s\S]*?)<\/(?:\w+:)?object>/g)) {
    const a = attrs(m[1]);
    const body = m[2];
    const entry: NonNullable<ReturnType<ModelFile['meshes']['get']>> = { name: a.name ? decodeXml(a.name) : undefined, pid: a.pid, pindex: a.pindex };
    if (/<(?:\w+:)?mesh\b/.test(body)) {
      const verts: number[] = [];
      for (const v of body.matchAll(/<(?:\w+:)?vertex\b([^>]*?)\/?>/g)) {
        const va = attrs(v[1]);
        verts.push(Number(va.x), Number(va.y), Number(va.z));
      }
      const tris: number[] = [];
      for (const t of body.matchAll(/<(?:\w+:)?triangle\b([^>]*?)\/?>/g)) {
        const ta = attrs(t[1]);
        tris.push(Number(ta.v1), Number(ta.v2), Number(ta.v3));
      }
      if (tris.length > MAX_IMPORT_TRIANGLES * 3) throw new Error('Fichier trop lourd : plus de 2 millions de triangles.');
      entry.mesh = { vertices: new Float32Array(verts), triangles: new Uint32Array(tris) };
    }
    const comps = [...body.matchAll(/<(?:\w+:)?component\b([^>]*?)\/?>/g)].map((c) => {
      const ca = attrs(c[1]);
      return { objectid: ca.objectid, transform: parseMat(ca.transform), path: ca['p:path'] ?? ca.path };
    });
    if (comps.length) entry.components = comps;
    meshes.set(a.id, entry);
  }
  const items = [...xml.matchAll(/<(?:\w+:)?item\b([^>]*?)\/?>/g)].map((m) => {
    const a = attrs(m[1]);
    return { objectid: a.objectid, transform: parseMat(a.transform) };
  });
  return { unit, meshes, items, colors };
}

/** Réglages de Bambu Studio : nom et emplacement de filament de chaque objet et de chaque partie. */
function parseModelSettings(xml: string): Map<string, { name?: string; slot?: number; parts: Map<string, { name?: string; slot?: number }> }> {
  const out = new Map<string, { name?: string; slot?: number; parts: Map<string, { name?: string; slot?: number }> }>();
  const meta = (s: string, key: string) => s.match(new RegExp(`<metadata\\s+key="${key}"\\s+value="([^"]*)"`))?.[1];
  for (const m of xml.matchAll(/<object\s+id="([^"]+)"[^>]*>([\s\S]*?)<\/object>/g)) {
    const body = m[2];
    const head = body.split(/<part\b/)[0];
    const parts = new Map<string, { name?: string; slot?: number }>();
    for (const p of body.matchAll(/<part\s+id="([^"]+)"[^>]*>([\s\S]*?)<\/part>/g)) {
      const slot = Number(meta(p[2], 'extruder'));
      parts.set(p[1], { name: decodeXml(meta(p[2], 'name') ?? '') || undefined, slot: slot > 0 ? slot : undefined });
    }
    const slot = Number(meta(head, 'extruder'));
    out.set(m[1], { name: decodeXml(meta(head, 'name') ?? '') || undefined, slot: slot > 0 ? slot : undefined, parts });
  }
  return out;
}

async function read3mf(data: ArrayBuffer, fileName: string): Promise<{ objects: ParsedObject[]; unit: string }> {
  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(data);
  } catch {
    throw new Error('Ce fichier n’est pas un 3MF valide (archive illisible).');
  }
  const rels = (await zip.file('_rels/.rels')?.async('string')) ?? '';
  const mainPath = (rels.match(/Target="\/?([^"]+\.model)"/)?.[1] ?? '3D/3dmodel.model').replace(/^\//, '');
  const mainXml = await zip.file(mainPath)?.async('string');
  if (!mainXml) throw new Error('3MF incomplet : modèle 3D introuvable.');
  const files = new Map<string, ModelFile>([[mainPath, parseModelXml(mainXml)]]);
  const fileOf = async (path: string | undefined): Promise<ModelFile | undefined> => {
    const key = (path ?? mainPath).replace(/^\//, '');
    if (!files.has(key)) {
      const xml = await zip.file(key)?.async('string');
      if (!xml) return undefined;
      files.set(key, parseModelXml(xml));
    }
    return files.get(key);
  };
  const settingsXml = await zip.file('Metadata/model_settings.config')?.async('string');
  const settings = settingsXml ? parseModelSettings(settingsXml) : new Map();
  let filamentColors: string[] = [];
  try {
    const project = JSON.parse((await zip.file('Metadata/project_settings.config')?.async('string')) ?? '{}') as { filament_colour?: string[] };
    filamentColors = (project.filament_colour ?? []).map((c) => c.slice(0, 7));
  } catch {
    /* réglages illisibles : couleurs ignorées */
  }
  const main = files.get(mainPath)!;
  const colorOf = (file: ModelFile, pid?: string, pindex?: string) => (pid !== undefined ? file.colors.get(pid)?.[Number(pindex ?? 0)] : undefined) || undefined;

  const objects: ParsedObject[] = [];
  for (const item of main.items) {
    const top = main.meshes.get(item.objectid);
    if (!top) continue;
    const objSettings = settings.get(item.objectid);
    const parts: ParsedPart[] = [];
    // composants (éventuellement dans d'autres fichiers du 3MF, comme ceux de Bambu Studio), un niveau ou plus
    const walk = async (file: ModelFile, id: string, m: Mat, depth: number, inherited?: { name?: string }) => {
      const o = file.meshes.get(id);
      if (!o || depth > 8) return;
      if (o.mesh) {
        const ps = objSettings?.parts.get(id);
        const slot = ps?.slot ?? objSettings?.slot;
        parts.push({
          name: ps?.name ?? o.name ?? (depth === 0 ? objSettings?.name : undefined) ?? inherited?.name ?? `Partie ${parts.length + 1}`,
          slot,
          color: (slot ? filamentColors[slot - 1] : undefined) ?? colorOf(file, o.pid, o.pindex),
          mesh: transformed(o.mesh, m, 1),
        });
      }
      for (const c of o.components ?? []) {
        const sub = await fileOf(c.path ?? undefined);
        if (sub) await walk(sub, c.objectid, compose(c.transform, m), depth + 1, { name: o.name });
      }
    };
    await walk(main, item.objectid, item.transform, 0);
    if (parts.length) objects.push({ name: objSettings?.name ?? top.name ?? baseName(fileName), parts });
  }
  if (!objects.length) throw new Error('Aucun objet imprimable dans ce 3MF.');
  return { objects, unit: main.unit };
}

// ---------------------------------------------------------------------------------------------
// Réparation

function tryManifold(wasm: ManifoldToplevel, mesh: IndexedMesh): Manifold | null {
  try {
    const m = new wasm.Mesh({ numProp: 3, vertProperties: mesh.vertices, triVerts: mesh.triangles });
    m.merge();
    const mf = new wasm.Manifold(m);
    if (mf.status() !== 'NoError' || mf.isEmpty()) {
      mf.delete();
      return null;
    }
    return mf;
  } catch {
    return null;
  }
}

/** Retire les triangles dégénérés et en double. */
function clean(mesh: IndexedMesh): { mesh: IndexedMesh; removed: number } {
  const t = mesh.triangles;
  const seen = new Set<string>();
  const out: number[] = [];
  for (let i = 0; i < t.length; i += 3) {
    const a = t[i];
    const b = t[i + 1];
    const c = t[i + 2];
    if (a === b || b === c || a === c) continue;
    const key = [a, b, c].sort((x, y) => x - y).join(',');
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(a, b, c);
  }
  return { mesh: { vertices: mesh.vertices, triangles: new Uint32Array(out) }, removed: (t.length - out.length) / 3 };
}

/** Oriente les triangles de façon cohérente (voisins de sens opposés), volume positif. */
function orient(mesh: IndexedMesh): number {
  const t = mesh.triangles;
  const n = t.length / 3;
  const edges = new Map<string, number[]>();
  const key = (a: number, b: number) => (a < b ? `${a},${b}` : `${b},${a}`);
  for (let i = 0; i < n; i++)
    for (let k = 0; k < 3; k++) {
      const e = key(t[i * 3 + k], t[i * 3 + ((k + 1) % 3)]);
      const l = edges.get(e);
      if (l) l.push(i);
      else edges.set(e, [i]);
    }
  const hasDirected = (tri: number, a: number, b: number) => {
    for (let k = 0; k < 3; k++) if (t[tri * 3 + k] === a && t[tri * 3 + ((k + 1) % 3)] === b) return true;
    return false;
  };
  const flip = (tri: number) => {
    const tmp = t[tri * 3 + 1];
    t[tri * 3 + 1] = t[tri * 3 + 2];
    t[tri * 3 + 2] = tmp;
  };
  const v = mesh.vertices;
  const visited = new Uint8Array(n);
  let flipped = 0;
  for (let start = 0; start < n; start++) {
    if (visited[start]) continue;
    const component: number[] = [start];
    visited[start] = 1;
    for (let qi = 0; qi < component.length; qi++) {
      const tri = component[qi];
      for (let k = 0; k < 3; k++) {
        const a = t[tri * 3 + k];
        const b = t[tri * 3 + ((k + 1) % 3)];
        const list = edges.get(key(a, b))!;
        if (list.length !== 2) continue;
        const other = list[0] === tri ? list[1] : list[0];
        if (visited[other]) continue;
        if (hasDirected(other, a, b)) {
          flip(other);
          flipped++;
        }
        visited[other] = 1;
        component.push(other);
      }
    }
    let vol = 0;
    for (const tri of component) {
      const [a, b, c] = [t[tri * 3], t[tri * 3 + 1], t[tri * 3 + 2]];
      const ax = v[a * 3], ay = v[a * 3 + 1], az = v[a * 3 + 2];
      const bx = v[b * 3], by = v[b * 3 + 1], bz = v[b * 3 + 2];
      const cx = v[c * 3], cy = v[c * 3 + 1], cz = v[c * 3 + 2];
      vol += ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx);
    }
    if (vol < 0) {
      for (const tri of component) flip(tri);
      flipped += component.length;
    }
  }
  return flipped;
}

/** Bouche les trous (boucles d'arêtes libres) par un éventail autour de leur centre. */
function fillHoles(mesh: IndexedMesh): { mesh: IndexedMesh; holes: number } {
  const t = mesh.triangles;
  const directed = new Set<string>();
  for (let i = 0; i < t.length; i += 3) for (let k = 0; k < 3; k++) directed.add(`${t[i + k]},${t[i + ((k + 1) % 3)]}`);
  // arête libre a→b : le trou se parcourt b→a
  const next = new Map<number, number>();
  for (let i = 0; i < t.length; i += 3)
    for (let k = 0; k < 3; k++) {
      const a = t[i + k];
      const b = t[i + ((k + 1) % 3)];
      if (!directed.has(`${b},${a}`)) next.set(b, a);
    }
  const verts = Array.from(mesh.vertices);
  const tris = Array.from(t);
  let holes = 0;
  while (next.size) {
    const start = next.keys().next().value as number;
    const loop: number[] = [];
    let cur: number | undefined = start;
    while (cur !== undefined && next.has(cur) && loop.length < 100_000) {
      loop.push(cur);
      const n: number = next.get(cur)!;
      next.delete(cur);
      cur = n;
      if (cur === start) break;
    }
    if (loop.length < 3 || cur !== start) continue;
    let cx = 0, cy = 0, cz = 0;
    for (const i of loop) {
      cx += verts[i * 3];
      cy += verts[i * 3 + 1];
      cz += verts[i * 3 + 2];
    }
    const c = verts.length / 3;
    verts.push(cx / loop.length, cy / loop.length, cz / loop.length);
    for (let i = 0; i < loop.length; i++) tris.push(loop[i], loop[(i + 1) % loop.length], c);
    holes++;
  }
  return { mesh: { vertices: new Float32Array(verts), triangles: new Uint32Array(tris) }, holes };
}

/** Répare un maillage (soudé) jusqu'à en faire un solide fermé ; lève une erreur si c'est impossible. */
export function repairMesh(wasm: ManifoldToplevel, input: IndexedMesh): { mesh: IndexedMesh; report: RepairReport } {
  const report: RepairReport = { removed: 0, flipped: 0, holes: 0 };
  const cleaned = clean(input);
  report.removed = cleaned.removed;
  let mesh = cleaned.mesh;
  let mf = tryManifold(wasm, mesh);
  if (!mf || mf.volume() < 0) {
    mf?.delete();
    mesh = { vertices: mesh.vertices, triangles: mesh.triangles.slice() };
    report.flipped = orient(mesh);
    const filled = fillHoles(mesh);
    report.holes = filled.holes;
    mesh = filled.mesh;
    mf = tryManifold(wasm, mesh);
  }
  if (!mf) throw new Error('Maillage trop abîmé pour être réparé automatiquement : réparez-le d’abord dans votre logiciel (Bambu Studio : clic droit › Réparer).');
  try {
    const out = mf.getMesh();
    return { mesh: { vertices: new Float32Array(out.vertProperties), triangles: new Uint32Array(out.triVerts) }, report };
  } finally {
    mf.delete();
  }
}

// ---------------------------------------------------------------------------------------------
// Sessions d'import

function bounds(meshes: readonly IndexedMesh[]): { min: Vec3; max: Vec3 } {
  const min: Vec3 = [Infinity, Infinity, Infinity];
  const max: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (const m of meshes)
    for (let i = 0; i < m.vertices.length; i += 3)
      for (let a = 0; a < 3; a++) {
        min[a] = Math.min(min[a], m.vertices[i + a]);
        max[a] = Math.max(max[a], m.vertices[i + a]);
      }
  return { min, max };
}

const sizeOf = (b: { min: Vec3; max: Vec3 }): Vec3 => [b.max[0] - b.min[0], b.max[1] - b.min[1], b.max[2] - b.min[2]];

interface Session {
  summary: ImportSummary;
  objects: ParsedObject[];
}

const sessions = new Map<string, Session>();
let counter = 0;

/** Lit et répare un fichier ; garde le résultat pour `finishImport`. */
export async function inspectModel(wasm: ManifoldToplevel, fileName: string, data: ArrayBuffer): Promise<ImportSummary> {
  const lower = fileName.toLowerCase();
  const format: 'stl' | '3mf' = lower.endsWith('.3mf') ? '3mf' : 'stl';
  if (!lower.endsWith('.3mf') && !lower.endsWith('.stl')) throw new Error('Formats acceptés : STL et 3MF.');
  const warnings: string[] = [];
  let objects: ParsedObject[];
  let unitNote: string;
  if (format === 'stl') {
    const soup = readStl(data);
    if (soup.length / 9 > MAX_IMPORT_TRIANGLES) throw new Error('Fichier trop lourd : plus de 2 millions de triangles.');
    objects = [{ name: baseName(fileName), parts: [{ name: baseName(fileName), mesh: weld(soup) }] }];
    unitNote = 'millimètres (un STL n’indique pas ses unités)';
  } else {
    const r = await read3mf(data, fileName);
    const scale = UNIT_SCALE[r.unit] ?? 1;
    objects = r.objects.map((o) => ({ ...o, parts: o.parts.map((p) => ({ ...p, mesh: weld(transformed(p.mesh, IDENTITY, scale).vertices, p.mesh.triangles) })) }));
    unitNote = `${UNIT_LABEL[r.unit] ?? 'millimètres'} (lues dans le fichier)`;
  }
  const repair: RepairReport = { removed: 0, flipped: 0, holes: 0 };
  for (const o of objects)
    for (const p of o.parts) {
      const r = repairMesh(wasm, p.mesh);
      p.mesh = r.mesh;
      repair.removed += r.report.removed;
      repair.flipped += r.report.flipped;
      repair.holes += r.report.holes;
    }
  const all = bounds(objects.flatMap((o) => o.parts.map((p) => p.mesh)));
  const size = sizeOf(all);
  const maxDim = Math.max(...size);
  const suggestions: ImportSummary['suggestions'] = [];
  if (format === 'stl' && maxDim < 10) {
    suggestions.push({ factor: 10, label: 'centimètres' }, { factor: 25.4, label: 'pouces' });
    if (maxDim < 1) suggestions.push({ factor: 1000, label: 'mètres' });
  }
  const token = `import-${++counter}`;
  const summary: ImportSummary = {
    token,
    format,
    fileName,
    unitNote,
    objects: objects.map((o) => ({
      name: o.name,
      size: sizeOf(bounds(o.parts.map((p) => p.mesh))),
      triangles: o.parts.reduce((n, p) => n + p.mesh.triangles.length / 3, 0),
      parts: o.parts.map((p) => ({ name: p.name, slot: p.slot, color: p.color })),
    })),
    size,
    repair,
    suggestions,
    warnings,
  };
  sessions.set(token, { summary, objects });
  // on ne garde que les derniers imports en attente
  while (sessions.size > 3) sessions.delete(sessions.keys().next().value as string);
  return summary;
}

/** Applique l'échelle et rend les maillages définitifs, chaque objet recentré sur le centre de sa base. */
export function finishImport(token: string, scale: number): ImportedObjectMesh[] {
  const session = sessions.get(token);
  if (!session) throw new Error('Import expiré : choisissez à nouveau le fichier.');
  sessions.delete(token);
  const k = Number.isFinite(scale) && scale > 0 ? scale : 1;
  return session.objects.map((o) => {
    const scaled = o.parts.map((p) => transformed(p.mesh, IDENTITY, k));
    const b = bounds(scaled);
    const origin: Vec3 = [(b.min[0] + b.max[0]) / 2, (b.min[1] + b.max[1]) / 2, b.min[2]];
    return {
      name: o.name,
      origin,
      size: sizeOf(b),
      parts: o.parts.map((p, i) => {
        const v = scaled[i].vertices;
        for (let j = 0; j < v.length; j += 3) {
          v[j] -= origin[0];
          v[j + 1] -= origin[1];
          v[j + 2] -= origin[2];
        }
        const triangles = scaled[i].triangles.slice();
        return {
          name: p.name,
          slot: p.slot,
          color: p.color,
          assetId: hashBytes(new Uint8Array(v.buffer), new Uint8Array(triangles.buffer)),
          vertices: v,
          triangles,
        };
      }),
    };
  });
}
