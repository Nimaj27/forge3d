/// <reference lib="webworker" />
/**
 * Web Worker géométrique : toute la géométrie (manifold-3d WASM) est calculée ici,
 * jamais sur le thread principal. Exposé via Comlink.
 */
import * as Comlink from 'comlink';
import Module from 'manifold-3d';
import wasmUrl from 'manifold-3d/manifold.wasm?url';
import type { LaserDesign } from '../../shared/laser';
import type { Loop, Part, SceneObject, Vec3 } from '../../shared/scene';
import type { LaserMachine } from '../laser/types';
import { createBuilders } from './builders';
import { createEngine } from './engine';
import { createLaserEngine } from './laser';
import type { ColorSplit, MeshData } from './types';
import type { MeshArrays } from './meshAsset';
import { finishImport, inspectModel } from './modelImport';
import { isPrintable, toTriangleSoup } from './meshCheck';
import { writeBinaryStl } from './stl';
import { buildThreeMf, type ThreeMfPart } from '../lib/threemf';

/** Pièces à exporter en couleurs : découpage de chacune et bobines de l'AMS. */
export interface ColorExportInput {
  title: string;
  parts: { part: Part; split: ColorSplit }[];
  slots: { name: string; color: string }[];
  bed: Vec3;
}

async function colorParts(input: ColorExportInput): Promise<{ parts: ThreeMfPart[]; warnings: string[] }> {
  const engine = await enginePromise;
  const warnings: string[] = [];
  const parts: ThreeMfPart[] = [];
  for (const { part, split } of input.parts) {
    const regions = await engine.exportColorRegions(part, split);
    parts.push({
      name: part.name,
      regions: regions.map((r) => {
        const slot = input.slots[r.filament - 1];
        const name = `${part.name} — ${slot?.name ?? `filament ${r.filament}`}`;
        // une couleur peut compter plusieurs blocs (lettres d'un texte) : seule l'étanchéité compte ici
        if (!isPrintable({ ...r.validation, components: 1 })) warnings.push(`« ${name} » : maillage à vérifier dans le logiciel d’impression.`);
        return { name, slot: r.filament, color: slot?.color ?? '#9A9DA2', vertices: r.vertices, triangles: r.triangles };
      }),
    });
  }
  return { parts, warnings };
}

const wasmPromise = (async () => {
  const wasm = await Module({ locateFile: () => wasmUrl });
  wasm.setup();
  return wasm;
})();

const enginesPromise = (async () => {
  const wasm = await wasmPromise;
  const builders = createBuilders({
      loadFont: async (file) => {
        const res = await fetch(`/fonts/${file}`);
        if (!res.ok) throw new Error(`Police introuvable : ${file}`);
        return res.arrayBuffer();
      },
      decodeImage: async (src, maxSize) => {
        const blob = await (await fetch(src)).blob();
        const bitmap = await createImageBitmap(blob);
        const scale = Math.min(1, maxSize / Math.max(bitmap.width, bitmap.height));
        const w = Math.max(2, Math.round(bitmap.width * scale));
        const h = Math.max(2, Math.round(bitmap.height * scale));
        const canvas = new OffscreenCanvas(w, h);
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Canvas indisponible');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(bitmap, 0, 0, w, h);
        bitmap.close();
        const rgba = ctx.getImageData(0, 0, w, h).data;
        const data = new Uint8Array(w * h);
        for (let i = 0; i < data.length; i++) data[i] = Math.round(0.299 * rgba[i * 4] + 0.587 * rgba[i * 4 + 1] + 0.114 * rgba[i * 4 + 2]);
        return { width: w, height: h, data };
      },
    });
  return {
    engine: createEngine(wasm, builders),
    laser: createLaserEngine(wasm, { fonts: builders.fonts, decodeImage: builders.decodeImage }),
    meshes: builders.meshes,
  };
})();
const enginePromise = enginesPromise.then((e) => e.engine);

function transferables(mesh: MeshData | null | undefined): Transferable[] {
  return mesh ? [mesh.positions.buffer, mesh.normals.buffer, mesh.indices.buffer] : [];
}

const api = {
  async ready(): Promise<boolean> {
    await enginePromise;
    return true;
  },
  /** Import d'un fichier STL ou 3MF : lecture et réparation, résumé pour la fenêtre d'import */
  async inspectModel(fileName: string, data: ArrayBuffer) {
    const wasm = await wasmPromise;
    return inspectModel(wasm, fileName, data);
  },
  /** Fin de l'import : maillages définitifs (gardés aussi dans le registre du worker) */
  async finishImport(token: string, scale: number) {
    const objects = finishImport(token, scale);
    const { meshes } = await enginesPromise;
    for (const o of objects) for (const p of o.parts) meshes.put(p.assetId, { vertices: p.vertices.slice(), triangles: p.triangles.slice() });
    return Comlink.transfer(objects, objects.flatMap((o) => o.parts.flatMap((p) => [p.vertices.buffer, p.triangles.buffer])));
  },
  /** « Poser sur une face » d'un élément */
  async layFlat(obj: SceneObject) {
    return (await enginePromise).layFlat(obj);
  },
  /** Maillage importé du projet (envoyé une fois, retrouvé par son empreinte) */
  async putMesh(id: string, mesh: MeshArrays) {
    (await enginesPromise).meshes.put(id, mesh);
  },
  async evaluatePart(part: Part) {
    const engine = await enginePromise;
    const r = await engine.evaluatePart(part);
    return Comlink.transfer(r, transferables(r.mesh));
  },
  async evaluateObject(obj: SceneObject) {
    const engine = await enginePromise;
    const r = await engine.evaluateObject(obj);
    return Comlink.transfer(r, transferables(r.mesh));
  },
  async analyzePart(part: Part, bed: Vec3) {
    const engine = await enginePromise;
    return engine.analyzePart(part, bed);
  },
  async exportPart(part: Part, fileName: string) {
    const engine = await enginePromise;
    const r = await engine.exportPart(part, fileName);
    return Comlink.transfer(r, [r.data]);
  },
  /** Volumes de chaque couleur (aperçu par élément, poids de filament) */
  async colorRegions(part: Part, split: ColorSplit) {
    const r = await (await enginePromise).colorRegions(part, split);
    return Comlink.transfer(r, r.regions.flatMap((x) => transferables(x.mesh)));
  },
  /** Volumes de chaque couleur prêts pour le 3MF */
  async exportColorRegions(part: Part, split: ColorSplit) {
    const r = await (await enginePromise).exportColorRegions(part, split);
    return Comlink.transfer(r, r.flatMap((x) => [x.vertices.buffer, x.triangles.buffer]));
  },
  /** 3MF multicolore (Bambu Studio) : une partie par couleur, reliée à son emplacement de l'AMS */
  async export3mf(input: ColorExportInput) {
    const { parts, warnings } = await colorParts(input);
    const data = await buildThreeMf({ title: input.title, parts, bed: input.bed });
    const slots = [...new Set(parts.flatMap((p) => p.regions.map((r) => r.slot)))].sort((a, b) => a - b);
    return Comlink.transfer({ data, warnings, slots }, [data]);
  },
  /** Un STL par couleur et par pièce (à charger ensemble comme une seule pièce dans le logiciel) */
  async exportColorStls(input: ColorExportInput) {
    const { parts, warnings } = await colorParts(input);
    const files = parts.flatMap((p) =>
      p.regions.map((r) => ({ name: r.name, slot: r.slot, data: writeBinaryStl(toTriangleSoup(r.vertices, r.triangles, 3)) })),
    );
    return Comlink.transfer({ files, warnings }, files.map((f) => f.data));
  },
  async shellSketch(loops: Loop[], thickness: number, mode: 'revolve' | 'extrude') {
    return (await enginePromise).shellSketch(loops, thickness, mode);
  },
  /** Contour vu de dessus ou tranches d'une pièce 3D (passage au laser) */
  async outlinePart(part: Part, mode: 'contour' | 'tranches', step: number) {
    return (await enginePromise).outlinePart(part, mode, step);
  },
  /** Design laser → géométrie placée, vérifications et statistiques */
  async prepareLaser(design: LaserDesign, machine?: LaserMachine) {
    return (await enginesPromise).laser.prepare(design, machine);
  },
  async clear() {
    const { engine, laser } = await enginesPromise;
    engine.clear();
    laser.clear();
  },
};

export type GeometryWorkerApi = typeof api;

Comlink.expose(api);
