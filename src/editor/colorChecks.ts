/**
 * Vérifications du module multicolore : emplacements de l'AMS disponibles, et largeur imprimable
 * avec les deux buses (Bambu Lab X2D : 235,5 mm au lieu de 256).
 */
import type { Scene } from '../../shared/scene';
import type { ExtraCheck } from '../components/ChecksPanel';
import type { PartColorRegions, PartEvaluation } from '../geometry/types';
import { colorSplit, objectFilament, type AmsSlot } from '../lib/filaments';
import { mm } from '../lib/format';
import type { PrinterProfile } from '../lib/printers';

/** Emplacements utilisés par une pièce. */
function usedSlots(scene: Scene, part: Scene['parts'][number], ams: { enabled: boolean; slots: AmsSlot[] }, regions?: PartColorRegions): number[] {
  const split = colorSplit(scene, part, ams);
  if (split?.mode === 'height') return split.slots;
  if (split?.mode === 'objects') {
    if (regions?.status === 'ok') return regions.regions.map((r) => r.filament);
    return part.objects.filter((o) => !o.hidden && o.mode !== 'hole').map(objectFilament);
  }
  return [1];
}

function frenchList(items: string[]): string {
  return items.length <= 1 ? items.join('') : `${items.slice(0, -1).join(', ')} et ${items[items.length - 1]}`;
}

export function colorChecks(
  scene: Scene,
  ams: { enabled: boolean; slots: AmsSlot[] },
  printer: PrinterProfile,
  evaluations: Record<string, PartEvaluation>,
  colorRegions: Record<string, PartColorRegions>,
): ExtraCheck[] {
  if (!ams.enabled) return [];
  const parts = scene.parts.filter((p) => p.objects.some((o) => !o.hidden));
  if (!parts.length) return [];
  const perPart = parts.map((p) => ({ part: p, slots: [...new Set(usedSlots(scene, p, ams, colorRegions[p.id]))].sort((a, b) => a - b) }));
  const all = [...new Set(perPart.flatMap((x) => x.slots))].sort((a, b) => a - b);
  const out: ExtraCheck[] = [];

  const missing = all.filter((s) => s > ams.slots.length);
  if (missing.length) {
    out.push({
      level: 'error',
      message: `Emplacement${missing.length > 1 ? 's' : ''} ${frenchList(missing.map(String))} utilisé${missing.length > 1 ? 's' : ''}, mais l’AMS n’en a que ${ams.slots.length}`,
    });
  } else if (all.length > 1) {
    out.push({ level: 'ok', message: `${all.length} couleurs, toutes dans l’AMS (emplacements ${frenchList(all.map(String))})` });
  } else {
    out.push({ level: 'ok', message: `Une seule couleur : emplacement ${all[0] ?? 1} de l’AMS` });
  }

  const dual = printer.dualNozzleBed;
  if (dual) {
    const multi = perPart.filter((x) => x.slots.length > 1);
    const tooWide = multi.filter(({ part }) => {
      const pb = evaluations[part.id]?.printBounds;
      return pb && (pb.max[0] - pb.min[0] > dual[0] + 1e-6 || pb.max[1] - pb.min[1] > dual[1] + 1e-6);
    });
    if (tooWide.length) {
      out.push({
        level: 'warn',
        message: `${tooWide.map((x) => x.part.name).join(', ')} : plus large que ${mm(dual[0], 1)}, la limite des deux buses ; gardez toutes les couleurs sur la buse principale`,
      });
    } else if (multi.length) {
      out.push({ level: 'ok', message: `Imprimable avec les deux buses (largeur ≤ ${mm(dual[0], 1)})` });
    }
  }
  return out;
}
