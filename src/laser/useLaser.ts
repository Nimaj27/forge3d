/**
 * Design laser de la scène courante : lecture, modifications (annulables, comme le reste de la
 * Scène), calcul dans le worker et export.
 */
import { useEffect, useState } from 'react';
import {
  emptyLaserDesign,
  laserPieceSchema,
  MATERIALS,
  parseLaserDesign,
  type LaserDesign,
  type LaserPiece,
  type LaserPieceInput,
  type MaterialId,
  type Point2,
} from '../../shared/laser';
import { newId } from '../../shared/scene';
import { geometry, LatestOnly } from '../geometry/client';
import type { CheckLevel } from '../geometry/types';
import { downloadBlob } from '../lib/download';
import { useSceneStore } from '../store/sceneStore';
import { useSettings } from '../store/settingsStore';
import { laserFileName, laserToDxf, laserToSvg } from './export';
import { applyLaserTemplate, laserTemplateChecks, rebuildLaserTemplate } from './templates';
import type { LaserMachine, LaserPrepared } from './types';

/** Tailles de planche courantes (mm). */
export const SHEET_PRESETS: [number, number][] = [
  [300, 200],
  [400, 300],
  [600, 300],
  [600, 400],
  [800, 600],
];

export function defaultLaserDesign(): LaserDesign {
  return applyLaserTemplate(emptyLaserDesign(), 'boite-encoches');
}

export function useLaserDesign(): LaserDesign | null {
  return useSceneStore((s) => s.scene.laser ?? null);
}

export function useLaserMachine(): LaserMachine {
  return useSettings((s) => s.laserMachine);
}

export function getLaserDesign(): LaserDesign {
  return useSceneStore.getState().scene.laser ?? defaultLaserDesign();
}

/** Modifie le design (une étape d'annulation). */
export function updateLaser(fn: (d: LaserDesign) => LaserDesign): void {
  useSceneStore.getState().update((scene) => ({ ...scene, laser: parseLaserDesign(fn(scene.laser ?? defaultLaserDesign())) }));
}

/** Crée le design laser de la scène s'il n'existe pas encore (boîte à encoches). */
export function ensureLaserDesign(): void {
  if (!useSceneStore.getState().scene.laser) updateLaser((d) => d);
}

/** Ouvre un modèle laser : nouveau design avec les réglages de matériau et de planche actuels. */
export function openLaserTemplate(id: string): void {
  updateLaser((d) => applyLaserTemplate({ ...d, pieces: [], template: undefined }, id));
}

export function setTemplateParams(patch: Record<string, unknown>): void {
  updateLaser((d) => (d.template ? applyLaserTemplate(d, d.template.id, { ...d.template.params, ...patch }) : d));
}

export function setMaterial(material: MaterialId): void {
  updateLaser((d) => rebuildLaserTemplate({ ...d, material, thickness: MATERIALS[material].thickness }));
}

/** Réglages qui changent les pièces du modèle (épaisseur des encoches…) : le modèle est recréé. */
export function setLaserSettings(patch: Partial<Pick<LaserDesign, 'thickness' | 'kerf' | 'kerfCompensation' | 'spacing' | 'textThicken' | 'sheet' | 'name'>>): void {
  updateLaser((d) => {
    const next = { ...d, ...patch };
    return patch.thickness !== undefined && patch.thickness !== d.thickness ? rebuildLaserTemplate(next) : next;
  });
}

/** Nouvelle taille de planche : les pièces sont réagencées automatiquement. */
export function setSheet(width: number, height: number): void {
  updateLaser((d) => ({ ...d, sheet: { width, height }, pieces: d.pieces.map((p) => ({ ...p, position: undefined })) }));
}

export function addLaserPiece(input: Omit<LaserPieceInput, 'id'> & { id?: string }): string {
  const id = input.id ?? newId('l');
  updateLaser((d) => ({ ...d, pieces: [...d.pieces, laserPieceSchema.parse({ ...input, id, origin: 'user' })] }));
  return id;
}

export function addLaserPieces(inputs: (Omit<LaserPieceInput, 'id'> & { id?: string })[]): string[] {
  const ids = inputs.map((i) => i.id ?? newId('l'));
  updateLaser((d) => ({ ...d, pieces: [...d.pieces, ...inputs.map((input, k) => laserPieceSchema.parse({ ...input, id: ids[k], origin: 'user' }))] }));
  return ids;
}

export function updatePiece(id: string, fn: (p: LaserPiece) => LaserPiece): void {
  updateLaser((d) => ({ ...d, pieces: d.pieces.map((p) => (p.id === id ? fn(p) : p)) }));
}

export function removePiece(id: string): void {
  updateLaser((d) => ({ ...d, pieces: d.pieces.filter((p) => p.id !== id) }));
}

export function duplicatePiece(id: string): string | null {
  const src = getLaserDesign().pieces.find((p) => p.id === id);
  if (!src) return null;
  return addLaserPiece({ ...src, id: newId('l'), name: `${src.name} (copie)`, position: undefined, assembly: undefined });
}

/**
 * Fige le placement affiché de toutes les pièces (avant un déplacement manuel), pour que les autres
 * ne soient pas réagencées pendant qu'on en déplace une.
 */
function frozen(d: LaserDesign, prepared: LaserPrepared | null): LaserDesign {
  if (!prepared) return d;
  return {
    ...d,
    pieces: d.pieces.map((p) => {
      if (p.position) return p;
      const prep = prepared.pieces.find((x) => x.id === p.id);
      return prep?.bounds ? { ...p, position: prep.position, rotation: prep.rotation } : p;
    }),
  };
}

export function movePiece(id: string, position: Point2, prepared: LaserPrepared | null): void {
  updateLaser((d) => {
    const f = frozen(d, prepared);
    return { ...f, pieces: f.pieces.map((p) => (p.id === id ? { ...p, position: [round(position[0]), round(position[1])] } : p)) };
  });
}

export function nudgePiece(id: string, dx: number, dy: number, prepared: LaserPrepared | null): void {
  const prep = prepared?.pieces.find((p) => p.id === id);
  const current = getLaserDesign().pieces.find((p) => p.id === id)?.position ?? prep?.position;
  if (current) movePiece(id, [current[0] + dx, current[1] + dy], prepared);
}

export function rotatePiece(id: string, prepared: LaserPrepared | null): void {
  updateLaser((d) => {
    const f = frozen(d, prepared);
    return { ...f, pieces: f.pieces.map((p) => (p.id === id ? { ...p, rotation: (((p.rotation + 90) % 360) + 360) % 360 } : p)) };
  });
}

/** Agencement automatique de toutes les pièces. */
export function arrangeAll(): void {
  updateLaser((d) => ({ ...d, pieces: d.pieces.map((p) => ({ ...p, position: undefined })) }));
}

/** Planche plus grande : la plus petite taille courante qui accueille toutes les pièces (sinon la zone du laser). */
export function growSheet(prepared: LaserPrepared | null, machine: LaserMachine): void {
  const d = getLaserDesign();
  const area = (prepared?.pieces ?? []).reduce((s, p) => s + (p.bounds ? (p.bounds.max[0] - p.bounds.min[0] + d.spacing) * (p.bounds.max[1] - p.bounds.min[1] + d.spacing) : 0), 0);
  const fit = SHEET_PRESETS.find(([w, h]) => w * h > area * 1.25 && (w > d.sheet.width || h > d.sheet.height));
  const [width, height] = fit ?? [machine.width, machine.height];
  updateLaser((x) => ({ ...x, sheet: { width, height }, pieces: x.pieces.map((p) => ({ ...p, position: undefined })) }));
}

export function thickenTexts(): void {
  updateLaser((d) => ({ ...d, textThicken: Math.min(0.6, Math.round((d.textThicken + 0.15) * 100) / 100) }));
}

function round(v: number): number {
  return Math.round(v * 2) / 2;
}

const runner = new LatestOnly((input: { design: LaserDesign; machine: LaserMachine }) => geometry().prepareLaser(input.design, input.machine));

/** Géométrie préparée par le worker (la dernière demande seulement). */
export function useLaserPrepared(design: LaserDesign | null, machine: LaserMachine): { prepared: LaserPrepared | null; busy: boolean } {
  const [state, setState] = useState<{ prepared: LaserPrepared | null; busy: boolean }>({ prepared: null, busy: false });
  useEffect(() => {
    if (!design) return;
    let alive = true;
    setState((s) => ({ ...s, busy: true }));
    void runner.run({ design, machine }).then((r) => {
      if (alive) setState((s) => (r ? { prepared: r, busy: false } : { ...s, busy: false }));
    });
    return () => {
      alive = false;
    };
  }, [design, machine]);
  return state;
}

/** Statut global : « Prêt à découper », « À vérifier », « À corriger ». */
export function laserStatus(prepared: LaserPrepared | null, design: LaserDesign | null): CheckLevel {
  if (!prepared || !design) return 'pending';
  const levels = [...prepared.checks.map((c) => c.level), ...laserTemplateChecks(design).map((c) => c.level), ...(prepared.warnings.length ? ['warn' as const] : [])];
  return levels.includes('error') ? 'error' : levels.includes('warn') ? 'warn' : 'ok';
}

/** Exporte le design à jour en SVG ou en DXF ; renvoie le nom du fichier et le nombre d'erreurs. */
export async function exportLaser(format: 'svg' | 'dxf', machine: LaserMachine): Promise<{ fileName: string; errors: number }> {
  const design = getLaserDesign();
  const prepared = await geometry().prepareLaser(design, machine);
  const text = format === 'svg' ? laserToSvg(design, prepared) : laserToDxf(design, prepared);
  const fileName = laserFileName(design, format);
  downloadBlob(new Blob([text], { type: format === 'svg' ? 'image/svg+xml' : 'application/dxf' }), fileName);
  return { fileName, errors: prepared.checks.filter((c) => c.level === 'error').length };
}
