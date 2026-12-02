/**
 * Maillages importés (STL, 3MF) dans le worker : le thread principal les envoie une fois (`putMesh`),
 * le moteur les retrouve par leur empreinte et en fait un solide Manifold.
 */
import type { Manifold, ManifoldToplevel } from 'manifold-3d';

export interface MeshArrays {
  /** x, y, z par sommet (mm) */
  vertices: Float32Array;
  /** 3 indices par triangle */
  triangles: Uint32Array;
}

export class MeshRegistry {
  private meshes = new Map<string, MeshArrays>();
  private waiting = new Map<string, ((m: MeshArrays | null) => void)[]>();

  put(id: string, mesh: MeshArrays): void {
    this.meshes.set(id, mesh);
    for (const resolve of this.waiting.get(id) ?? []) resolve(mesh);
    this.waiting.delete(id);
  }

  has(id: string): boolean {
    return this.meshes.has(id);
  }

  /** Attend le maillage s'il n'est pas encore arrivé (projet en cours d'ouverture). */
  get(id: string, timeoutMs = 20_000): Promise<MeshArrays | null> {
    const m = this.meshes.get(id);
    if (m) return Promise.resolve(m);
    return new Promise((resolve) => {
      const list = this.waiting.get(id) ?? [];
      list.push(resolve);
      this.waiting.set(id, list);
      setTimeout(() => {
        const l = this.waiting.get(id);
        if (!l?.includes(resolve)) return;
        this.waiting.set(id, l.filter((r) => r !== resolve));
        resolve(null);
      }, timeoutMs);
    });
  }
}

/** Solide d'un maillage soudé et réparé à l'import. */
export function meshToManifold(wasm: ManifoldToplevel, mesh: MeshArrays): Manifold {
  const m = new wasm.Mesh({ numProp: 3, vertProperties: mesh.vertices, triVerts: mesh.triangles });
  m.merge();
  return new wasm.Manifold(m);
}
