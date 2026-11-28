/**
 * Agencement automatique des pièces sur la planche.
 *
 * Heuristique « bas-gauche » sur les rectangles englobants : chaque pièce (de la plus grande à la
 * plus petite) prend la première place libre en partant du haut-gauche, droite ou tournée d'un quart
 * de tour, en gardant l'espacement demandé entre pièces et avec le bord de la planche.
 * Les pièces qui ne tiennent pas sont rangées à droite de la planche (signalées par les vérifications).
 */

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface PackItem {
  id: string;
  w: number;
  h: number;
}

export interface Placement {
  x: number;
  y: number;
  /** Tournée d'un quart de tour par rapport à sa taille d'origine */
  rotated: boolean;
}

const EPS = 1e-6;

function overlaps(a: Rect, b: Rect, gap: number): boolean {
  return a.x < b.x + b.w + gap - EPS && b.x < a.x + a.w + gap - EPS && a.y < b.y + b.h + gap - EPS && b.y < a.y + a.h + gap - EPS;
}

export function packRects(
  items: readonly PackItem[],
  sheet: { width: number; height: number },
  spacing: number,
  fixed: readonly Rect[] = [],
): Map<string, Placement> {
  const margin = spacing;
  const placed: Rect[] = fixed.map((r) => ({ ...r }));
  const out = new Map<string, Placement>();
  const order = [...items].sort((a, b) => Math.max(b.w, b.h) - Math.max(a.w, a.h) || b.w * b.h - a.w * a.h || a.id.localeCompare(b.id));
  let overflowX = sheet.width + spacing;

  for (const it of order) {
    const xs = new Set<number>([margin]);
    const ys = new Set<number>([margin]);
    for (const p of placed) {
      xs.add(p.x + p.w + spacing);
      ys.add(p.y + p.h + spacing);
    }
    let best: (Placement & { w: number; h: number }) | null = null;
    for (const rotated of [false, true]) {
      if (rotated && Math.abs(it.w - it.h) < EPS) continue;
      const w = rotated ? it.h : it.w;
      const h = rotated ? it.w : it.h;
      for (const y of ys) {
        if (y + h > sheet.height - margin + EPS) continue;
        for (const x of xs) {
          if (x + w > sheet.width - margin + EPS) continue;
          if (best && (y > best.y + EPS || (Math.abs(y - best.y) <= EPS && x >= best.x - EPS))) continue;
          const r = { x, y, w, h };
          if (placed.some((p) => overlaps(r, p, spacing))) continue;
          best = { x, y, rotated, w, h };
        }
      }
    }
    if (best) {
      placed.push({ x: best.x, y: best.y, w: best.w, h: best.h });
      out.set(it.id, { x: best.x, y: best.y, rotated: best.rotated });
    } else {
      out.set(it.id, { x: overflowX, y: margin, rotated: false });
      overflowX += it.w + spacing;
    }
  }
  return out;
}
