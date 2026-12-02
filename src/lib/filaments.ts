/**
 * Filaments d'un module multicolore (AMS de Bambu Lab, IFS de Flashforge…) : un emplacement par bobine.
 * L'emplacement 1 est le filament par défaut des éléments ; le 3MF relie chaque volume à son emplacement.
 */
import type { Part, Scene, SceneObject } from '../../shared/scene';
import type { ColorSplit } from '../geometry/types';
import { colorBands, pauseHeights } from './layers';

export const FILAMENT_MATERIALS = ['PLA', 'PETG', 'TPU', 'ABS', 'ASA'] as const;
export type FilamentMaterial = (typeof FILAMENT_MATERIALS)[number];

export interface AmsSlot {
  /** Couleur de la bobine (#RRGGBB) */
  color: string;
  name: string;
  material: FilamentMaterial;
}

/** Emplacements par module (AMS 2 Pro, AMS lite, IFS : 4 bobines) */
export const SLOTS_PER_UNIT = 4;
/** Au plus 4 modules */
export const MAX_SLOTS = 16;

export const DEFAULT_AMS_SLOTS: readonly AmsSlot[] = [
  { color: '#F2F2EE', name: 'Blanc', material: 'PLA' },
  { color: '#D7263D', name: 'Rouge', material: 'PLA' },
  { color: '#1E1F22', name: 'Noir', material: 'PLA' },
  { color: '#D4A72C', name: 'Or', material: 'PLA' },
];

/** Masse volumique (g/cm³) pour estimer le poids de filament */
export const MATERIAL_DENSITY: Record<FilamentMaterial, number> = { PLA: 1.24, PETG: 1.27, TPU: 1.21, ABS: 1.04, ASA: 1.07 };

/** Emplacement (1…) d'un objet de premier niveau. */
export function objectFilament(obj: SceneObject): number {
  return obj.filament ?? 1;
}

/** La pièce est-elle colorée par élément ? (seulement avec un module multicolore) */
export function colorsByObject(part: Part, amsEnabled: boolean): boolean {
  return amsEnabled && part.colorMode === 'objects';
}

/** Couleur d'aperçu d'un emplacement (gris neutre s'il n'existe pas). */
export function slotColor(slots: readonly Pick<AmsSlot, 'color'>[], slot: number): string {
  return slots[slot - 1]?.color ?? '#9A9DA2';
}

/** Libellé « 2 Rouge » d'un emplacement. */
export function slotLabel(slots: readonly AmsSlot[], slot: number): string {
  const s = slots[slot - 1];
  return s ? `${slot} ${s.name}` : `${slot}`;
}

function rgb(hex: string): [number, number, number] {
  const v = parseInt(hex.slice(1), 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}

/** Couleur sRGB → CIELAB (D65), pour comparer les couleurs comme l'œil. */
function lab(hex: string): [number, number, number] {
  const lin = rgb(hex.toLowerCase()).map((c) => {
    const v = c / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  const x = (0.4124 * lin[0] + 0.3576 * lin[1] + 0.1805 * lin[2]) / 0.95047;
  const y = 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
  const z = (0.0193 * lin[0] + 0.1192 * lin[1] + 0.9505 * lin[2]) / 1.08883;
  const f = (t: number) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116);
  return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))];
}

/** Écart de couleur perçu (CIELAB) : au-delà d'environ 25, deux couleurs se distinguent nettement. */
export function colorDistance(a: string, b: string): number {
  const [x, y] = [lab(a), lab(b)];
  return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
}

/**
 * Emplacement dont la bobine a la couleur la plus proche (couleurs « par hauteur », choisies librement
 * avant l'AMS) : même couleur → cet emplacement ; sinon la plus proche à l'œil (écart CIELAB).
 */
export function nearestSlot(slots: readonly Pick<AmsSlot, 'color'>[], color: string): number {
  if (!slots.length) return 1;
  const target = lab(color);
  let best = 0;
  let bestD = Infinity;
  slots.forEach((s, i) => {
    const c = lab(s.color);
    const d = (c[0] - target[0]) ** 2 + (c[1] - target[1]) ** 2 + (c[2] - target[2]) ** 2;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  });
  return best + 1;
}

/** Poids estimé (g) d'un volume plein (mm³). */
export function filamentGrams(volumeMm3: number, material: FilamentMaterial = 'PLA'): number {
  return (volumeMm3 / 1000) * MATERIAL_DENSITY[material];
}

/** Nettoie une liste d'emplacements (réglages mémorisés ou importés). */
export function sanitizeSlots(slots: readonly Partial<AmsSlot>[] | undefined): AmsSlot[] {
  const list = (slots ?? []).slice(0, MAX_SLOTS).map((s, i) => ({
    color: /^#[0-9a-fA-F]{6}$/.test(s.color ?? '') ? (s.color as string) : (DEFAULT_AMS_SLOTS[i % SLOTS_PER_UNIT]?.color ?? '#9A9DA2'),
    name: (s.name ?? '').slice(0, 30) || `Filament ${i + 1}`,
    material: FILAMENT_MATERIALS.includes(s.material as FilamentMaterial) ? (s.material as FilamentMaterial) : 'PLA',
  }));
  return list.length ? list : DEFAULT_AMS_SLOTS.map((s) => ({ ...s }));
}

/**
 * Découpage en couleurs d'une pièce avec un module multicolore : par élément, ou par hauteur s'il y a
 * des changements de couleur (chaque tranche va à l'emplacement de la bobine de même couleur).
 */
export function colorSplit(scene: Scene, part: Part, ams: { enabled: boolean; slots: readonly { color: string }[] }): ColorSplit | undefined {
  if (!ams.enabled) return undefined;
  if (colorsByObject(part, true)) return { mode: 'objects' };
  const pauses = pauseHeights(part.colorChanges, scene.firstLayerHeight, scene.layerHeight);
  if (!pauses.length) return undefined;
  const bands = colorBands(pauses, scene.layerHeight, part.colors, ams.slots.map((s) => s.color));
  return { mode: 'height', breaks: bands.slice(1).map((b) => b.from), slots: bands.map((b) => nearestSlot(ams.slots, b.color)) };
}

/** Couleurs d'aperçu des tranches : bobines de l'AMS s'il est activé, sinon couleurs de filament réglées. */
export function bandPalette(filaments: readonly string[], ams: { enabled: boolean; slots: readonly { color: string }[] }): string[] {
  return ams.enabled ? ams.slots.map((s) => s.color) : [...filaments];
}
