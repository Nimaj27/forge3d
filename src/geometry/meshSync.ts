/**
 * Envoie au worker les maillages importés du projet (une seule fois chacun) : à l'ouverture d'un projet,
 * après un import, après annuler/rétablir. Le worker les attend s'ils arrivent après la demande de calcul.
 */
import * as Comlink from 'comlink';
import type { Scene } from '../../shared/scene';
import { base64ToFloat32, base64ToUint32 } from '../lib/base64';
import { useSceneStore } from '../store/sceneStore';
import { geometry } from './client';

const sent = new Set<string>();

export function syncMeshAssets(scene: Scene): void {
  for (const [id, asset] of Object.entries(scene.assets?.meshes ?? {})) {
    if (sent.has(id)) continue;
    sent.add(id);
    const vertices = base64ToFloat32(asset.vertices);
    const triangles = base64ToUint32(asset.triangles);
    void geometry().putMesh(id, Comlink.transfer({ vertices, triangles }, [vertices.buffer, triangles.buffer]));
  }
}

/** Maillage déjà présent dans le worker (il vient d'y être importé) : inutile de le renvoyer. */
export function markMeshSent(id: string): void {
  sent.add(id);
}

let started = false;

/** Suit la scène courante (appelé au démarrage de l'application). */
export function startMeshSync(): void {
  if (started) return;
  started = true;
  syncMeshAssets(useSceneStore.getState().scene);
  useSceneStore.subscribe((s) => syncMeshAssets(s.scene));
}
