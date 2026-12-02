/**
 * Import d'un fichier STL ou 3MF dans la Scène (thread principal) : la lecture, la réparation et le
 * recentrage se font dans le worker ; ici, les maillages deviennent des ressources du projet (base64) et
 * des éléments « maillage importé », avec leur filament quand un module multicolore est activé.
 */
import * as Comlink from 'comlink';
import { newId, type Part, type Scene, type SceneObject, type Vec3 } from '../../shared/scene';
import { geometry } from '../geometry/client';
import { markMeshSent } from '../geometry/meshSync';
import type { ImportSummary } from '../geometry/modelImport';
import { arrayToBase64 } from '../lib/base64';
import { nearestSlot, type AmsSlot } from '../lib/filaments';
import { createObject, uniqueName } from '../scene/factory';
import { flattenObjects } from '../scene/ops';
import { useSceneStore } from '../store/sceneStore';

export const IMPORT_ACCEPT = '.stl,.3mf,model/stl,model/3mf,application/vnd.ms-pki.stl';

export function isModelFile(file: File): boolean {
  return /\.(stl|3mf)$/i.test(file.name);
}

/** Lit et répare le fichier (dans le worker). */
export async function inspectFile(file: File): Promise<ImportSummary> {
  if (file.size > 150 * 1024 * 1024) throw new Error('Fichier trop lourd (plus de 150 Mo).');
  const data = await file.arrayBuffer();
  return geometry().inspectModel(file.name, Comlink.transfer(data, [data]));
}

/** Couleurs distinctes du fichier (une par emplacement indiqué ou par couleur). */
export interface FileColor {
  key: string;
  /** Emplacement du fichier (3MF de Bambu Studio) */
  slot?: number;
  color?: string;
  parts: string[];
}

export function fileColors(summary: ImportSummary): FileColor[] {
  const map = new Map<string, FileColor>();
  for (const o of summary.objects)
    for (const p of o.parts) {
      if (p.slot === undefined && !p.color) continue;
      const key = p.slot !== undefined ? `s${p.slot}` : `c${p.color}`;
      const e = map.get(key) ?? { key, slot: p.slot, color: p.color, parts: [] };
      if (!e.parts.includes(p.name)) e.parts.push(p.name);
      map.set(key, e);
    }
  return [...map.values()].sort((a, b) => (a.slot ?? 99) - (b.slot ?? 99));
}

/** Emplacement de l'AMS proposé pour une couleur du fichier : même couleur, sinon la plus proche. */
export function defaultSlotFor(c: FileColor, slots: readonly AmsSlot[]): number {
  if (c.color) return nearestSlot(slots, c.color);
  return Math.min(Math.max(1, c.slot ?? 1), Math.max(1, slots.length));
}

export interface ImportChoices {
  scale: number;
  /** Objets du fichier à garder */
  selected: boolean[];
  /** Une pièce par objet, ou tout dans la pièce active */
  mode: 'parts' | 'single';
  /** Couleur du fichier (clé de `fileColors`) → emplacement de l'AMS ; absent : pas de filament */
  slotMap?: Record<string, number>;
}

/** Termine l'import et ajoute les éléments à la Scène (annulable). Renvoie le nombre d'éléments ajoutés. */
export async function applyImport(summary: ImportSummary, choices: ImportChoices): Promise<number> {
  const objects = (await geometry().finishImport(summary.token, choices.scale)).filter((_, i) => choices.selected[i] !== false);
  if (!objects.length) return 0;
  const assets: Record<string, { name: string; vertices: string; triangles: string }> = {};
  const elementsOf = (o: (typeof objects)[number], offset: Vec3, taken: string[]): SceneObject[] =>
    o.parts.map((p) => {
      markMeshSent(p.assetId);
      assets[p.assetId] ??= { name: p.name, vertices: arrayToBase64(p.vertices), triangles: arrayToBase64(p.triangles) };
      const key = p.slot !== undefined ? `s${p.slot}` : p.color ? `c${p.color}` : '';
      const filament = choices.slotMap && key ? choices.slotMap[key] : undefined;
      const name = uniqueName((o.parts.length > 1 ? p.name : o.name).slice(0, 60) || 'Modèle importé', taken);
      taken.push(name);
      const obj = createObject('mesh', { name, position: offset, params: { asset: p.assetId, source: summary.fileName.slice(0, 200) } });
      return filament ? { ...obj, filament } : obj;
    });
  const multiColor = (list: SceneObject[]) => new Set(list.map((o) => o.filament ?? 1)).size > 1;
  let firstId = '';
  let targetPart = '';

  useSceneStore.getState().update((scene: Scene) => {
    let parts = scene.parts;
    if (choices.mode === 'parts' && objects.length > 1) {
      // une pièce par objet ; la pièce vide de départ est remplacée
      const keep = parts.filter((p) => p.objects.length);
      const created: Part[] = objects.map((o) => {
        const elements = elementsOf(o, [0, 0, 0], []);
        return {
          id: newId('p'),
          name: uniqueName(o.name.slice(0, 60), [...keep.map((p) => p.name)]),
          objects: elements,
          ...(multiColor(elements) ? { colorMode: 'objects' as const } : {}),
        };
      });
      parts = [...keep, ...created];
      firstId = created[0].objects[0]?.id ?? '';
      targetPart = created[0].id;
    } else {
      // tout dans la pièce active, disposition d'origine gardée, l'ensemble centré
      const active = parts.find((p) => p.id === useSceneStore.getState().activePartId) ?? parts[0];
      const minX = Math.min(...objects.map((o) => o.origin[0] - o.size[0] / 2));
      const maxX = Math.max(...objects.map((o) => o.origin[0] + o.size[0] / 2));
      const minY = Math.min(...objects.map((o) => o.origin[1] - o.size[1] / 2));
      const maxY = Math.max(...objects.map((o) => o.origin[1] + o.size[1] / 2));
      const minZ = Math.min(...objects.map((o) => o.origin[2]));
      const center: Vec3 = [(minX + maxX) / 2, (minY + maxY) / 2, minZ];
      const taken = flattenObjects(active.objects).map((x) => x.object.name);
      const elements = objects.flatMap((o) =>
        elementsOf(o, [o.origin[0] - center[0], o.origin[1] - center[1], o.origin[2] - center[2]].map((v) => Math.round(v * 1000) / 1000) as Vec3, taken),
      );
      const all = [...active.objects, ...elements];
      parts = parts.map((p) => (p.id === active.id ? { ...p, objects: all, ...(multiColor(all) ? { colorMode: 'objects' as const } : {}) } : p));
      firstId = elements[0]?.id ?? '';
      targetPart = active.id;
    }
    return {
      ...scene,
      // un modèle paramétrique reconstruit sa scène : on le détache pour garder l'import
      template: undefined,
      parts,
      assets: { meshes: { ...(scene.assets?.meshes ?? {}), ...assets } },
    };
  });
  if (firstId) useSceneStore.getState().select([firstId]);
  else if (targetPart) useSceneStore.getState().setActivePart(targetPart);
  return objects.reduce((n, o) => n + o.parts.length, 0);
}
