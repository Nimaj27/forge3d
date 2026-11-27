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
import type { MeshData } from './types';

const enginesPromise = (async () => {
  const wasm = await Module({ locateFile: () => wasmUrl });
  wasm.setup();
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
