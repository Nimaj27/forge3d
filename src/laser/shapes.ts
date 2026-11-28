/** Formes 2D des modèles laser (mm, Y vers le bas, polygones fermés). */
import type { Point2 } from '../../shared/laser';

export function rect(w: number, h: number, x = 0, y = 0): Point2[] {
  return [
    [x, y],
    [x + w, y],
    [x + w, y + h],
    [x, y + h],
  ];
}

/** Rectangle aux coins arrondis (rayon limité à la moitié du petit côté). */
export function roundedRect(w: number, h: number, r: number, x = 0, y = 0, segments = 8): Point2[] {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2));
  if (rr < 0.01) return rect(w, h, x, y);
  const pts: Point2[] = [];
  const corner = (cx: number, cy: number, start: number) => {
    for (let i = 0; i <= segments; i++) {
      const a = start + (i / segments) * (Math.PI / 2);
      pts.push([cx + rr * Math.cos(a), cy + rr * Math.sin(a)]);
    }
  };
  // sens horaire à l'écran (Y vers le bas) : haut-gauche, haut-droite, bas-droite, bas-gauche
  corner(x + rr, y + rr, Math.PI);
  corner(x + w - rr, y + rr, -Math.PI / 2);
  corner(x + w - rr, y + h - rr, 0);
  corner(x + rr, y + h - rr, Math.PI / 2);
  return pts;
}

export function circle(cx: number, cy: number, r: number, segments = 64): Point2[] {
  const pts: Point2[] = [];
  for (let i = 0; i < segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
  }
  return pts;
}

/** Polygone régulier à `n` côtés, une pointe en haut. */
export function regularPolygon(cx: number, cy: number, r: number, n: number): Point2[] {
  const pts: Point2[] = [];
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + (i / n) * Math.PI * 2;
    pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
  }
  return pts;
}

/** Étoile à `branches` branches, pointe en haut. */
export function star(cx: number, cy: number, outer: number, inner: number, branches = 5): Point2[] {
  const pts: Point2[] = [];
  for (let i = 0; i < branches * 2; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = -Math.PI / 2 + (i / (branches * 2)) * Math.PI * 2;
    pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
  }
  return pts;
}

/** Cœur de largeur `size` environ, centré, pointe en bas. */
export function heart(cx: number, cy: number, size: number, segments = 96): Point2[] {
  const raw: Point2[] = [];
  for (let i = 0; i < segments; i++) {
    const t = (i / segments) * Math.PI * 2;
    const x = 16 * Math.sin(t) ** 3;
    const y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
    raw.push([x, -y]);
  }
  const b = boundsOf([raw]);
  const k = size / (b.max[0] - b.min[0]);
  const mx = (b.min[0] + b.max[0]) / 2;
  const my = (b.min[1] + b.max[1]) / 2;
  return raw.map(([x, y]) => [cx + (x - mx) * k, cy + (y - my) * k]);
}

/** Sapin à trois étages avec tronc, de hauteur `size`, centré. */
export function tree(cx: number, cy: number, size: number): Point2[] {
  const h = size;
  const w = size * 0.8;
  const top = cy - h / 2;
  const trunkH = h * 0.12;
  const crown = h - trunkH;
  const tiers = [0.34, 0.67, 1].map((f) => top + crown * f);
  const widths = [0.5, 0.75, 1].map((f) => (w / 2) * f);
  const notch = [0.3, 0.5].map((f) => (w / 2) * f);
  const trunk = w * 0.08;
  const bottom = cy + h / 2;
  return [
    [cx, top],
    [cx + widths[0], tiers[0]],
    [cx + notch[0], tiers[0]],
    [cx + widths[1], tiers[1]],
    [cx + notch[1], tiers[1]],
    [cx + widths[2], tiers[2]],
    [cx + trunk, tiers[2]],
    [cx + trunk, bottom],
    [cx - trunk, bottom],
    [cx - trunk, tiers[2]],
    [cx - widths[2], tiers[2]],
    [cx - notch[1], tiers[1]],
    [cx - widths[1], tiers[1]],
    [cx - notch[0], tiers[0]],
    [cx - widths[0], tiers[0]],
  ];
}

export function boundsOf(polys: readonly (readonly Point2[])[]): { min: Point2; max: Point2 } {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of polys)
    for (const [x, y] of p) {
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
    }
  return { min: [minX, minY], max: [maxX, maxY] };
}

/** Aire d'un polygone (valeur absolue). */
export function polygonArea(poly: readonly Point2[]): number {
  let a = 0;
  for (let i = 0; i < poly.length; i++) {
    const [x1, y1] = poly[i];
    const [x2, y2] = poly[(i + 1) % poly.length];
    a += x1 * y2 - x2 * y1;
  }
  return Math.abs(a) / 2;
}
