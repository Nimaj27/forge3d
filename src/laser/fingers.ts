/**
 * Assemblages à encoches (« finger joints ») pour les boîtes découpées au laser.
 *
 * Chaque panneau est un rectangle aux dimensions extérieures. Le long d'un bord assemblé, une
 * bande de la profondeur du matériau est découpée en `n` segments (n impair) : un panneau garde les
 * segments pairs, son voisin les impairs, si bien que chaque morceau de la bande appartient à un
 * seul des deux. Dans un coin de panneau, la matière reste seulement si les deux bords la gardent.
 */
import type { Point2 } from '../../shared/laser';

/** Bord d'un panneau : plat (`null`) ou à encoches (`keepEven` : le panneau garde les segments pairs). */
export type FingerEdge = null | { n: number; keepEven: boolean };

/** Nombre impair de segments d'environ `finger` mm sur la longueur `len` (au moins 3). */
export function fingerCount(len: number, finger: number): number {
  const ideal = len / Math.max(0.1, finger);
  let n = Math.round(ideal);
  if (n % 2 === 0) n += ideal >= n ? 1 : -1;
  return Math.max(3, n);
}

function depth(edge: FingerEdge, i: number, t: number): number {
  if (!edge) return 0;
  const kept = edge.keepEven ? i % 2 === 0 : i % 2 === 1;
  return kept ? 0 : t;
}

/**
 * Contour d'un panneau w × h (Y vers le bas) dont les bords [haut, droite, bas, gauche] portent des
 * encoches de profondeur `t`. Parcours dans le sens horaire à l'écran.
 */
export function fingerPanel(w: number, h: number, t: number, edges: readonly [FingerEdge, FingerEdge, FingerEdge, FingerEdge]): Point2[] {
  const lens = [w, h, w, h];
  const frames: { o: Point2; d: Point2; n: Point2 }[] = [
    { o: [0, 0], d: [1, 0], n: [0, 1] },
    { o: [w, 0], d: [0, 1], n: [-1, 0] },
    { o: [w, h], d: [-1, 0], n: [0, -1] },
    { o: [0, h], d: [0, -1], n: [1, 0] },
  ];
  const pts: Point2[] = [];
  const push = (k: number, u: number, v: number) => {
    const f = frames[k];
    const p: Point2 = [f.o[0] + f.d[0] * u + f.n[0] * v, f.o[1] + f.d[1] * u + f.n[1] * v];
    const last = pts[pts.length - 1];
    if (!last || Math.abs(last[0] - p[0]) > 1e-9 || Math.abs(last[1] - p[1]) > 1e-9) pts.push(p);
  };
  for (let k = 0; k < 4; k++) {
    const e = edges[k];
    const prev = edges[(k + 3) % 4];
    const nSeg = e ? e.n : 1;
    const seg = lens[k] / nSeg;
    // coin de départ : retrait du bord précédent (son dernier segment) et du premier segment de ce bord
    push(k, prev ? depth(prev, prev.n - 1, t) : 0, depth(e, 0, t));
    for (let i = 1; i < nSeg; i++) {
      const a = depth(e, i - 1, t);
      const b = depth(e, i, t);
      if (a !== b) {
        push(k, i * seg, a);
        push(k, i * seg, b);
      }
    }
  }
  // supprime un éventuel doublon entre le dernier et le premier point
  const first = pts[0];
  const last = pts[pts.length - 1];
  if (pts.length > 1 && Math.abs(first[0] - last[0]) < 1e-9 && Math.abs(first[1] - last[1]) < 1e-9) pts.pop();
  return pts;
}
