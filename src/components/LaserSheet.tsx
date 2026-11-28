/** Planche laser interactive (SVG) : pièces, sélection, déplacement à la souris ou au doigt. */
import { useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { MATERIALS, type LaserDesign, type LaserOp, type Point2 } from '../../shared/laser';
import type { LaserPrepared } from '../laser/types';
import { formatNumber } from '../lib/format';

interface LaserSheetProps {
  design: LaserDesign;
  prepared: LaserPrepared | null;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  /** Fin d'un déplacement : nouveau coin haut-gauche de la pièce (mm) */
  onMove: (id: string, position: Point2) => void;
  visible: Record<LaserOp, boolean>;
  zoom: number;
  label: string;
}

function pathD(polys: readonly (readonly Point2[])[], closed = true): string {
  const r = (v: number) => Math.round(v * 100) / 100;
  return polys.map((p) => `M${p.map(([x, y]) => `${r(x)} ${r(y)}`).join('L')}${closed ? 'Z' : ''}`).join('');
}

export function LaserSheet({ design, prepared, selectedId, onSelect, onMove, visible, zoom, label }: LaserSheetProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [drag, setDrag] = useState<{
    id: string;
    start: Point2;
    dx: number;
    dy: number;
    moved: boolean;
  } | null>(null);
  const { width: W, height: H } = design.sheet;
  const pieces = useMemo(() => prepared?.pieces ?? [], [prepared]);
  const paths = useMemo(
    () =>
      pieces.map((p) => ({
        cut: pathD(p.cut),
        engrave: pathD(p.engrave),
        score: p.score.map((s) => pathD([s.points], s.closed)).join(''),
      })),
    [pieces],
  );
  const box = useMemo(() => {
    let x0 = 0;
    let y0 = 0;
    let x1 = W;
    let y1 = H;
    for (const p of pieces) {
      if (!p.bounds) continue;
      x0 = Math.min(x0, p.bounds.min[0]);
      y0 = Math.min(y0, p.bounds.min[1]);
      x1 = Math.max(x1, p.bounds.max[0]);
      y1 = Math.max(y1, p.bounds.max[1]);
    }
    const m = Math.max(W, H) * 0.04;
    return {
      x: x0 - m,
      y: y0 - 1.6 * m,
      w: x1 - x0 + 2 * m,
      h: y1 - y0 + 2.8 * m,
    };
  }, [pieces, W, H]);
  const fs = Math.max(W, H) * 0.022;

  const toSheet = (e: { clientX: number; clientY: number }): Point2 => {
    const svg = svgRef.current;
    const m = svg?.getScreenCTM();
    if (!svg || !m) return [0, 0];
    const pt = svg.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const p = pt.matrixTransform(m.inverse());
    return [p.x, p.y];
  };

  const startDrag = (e: ReactPointerEvent<SVGGElement>, id: string) => {
    e.stopPropagation();
    if (e.button !== 0) return;
    svgRef.current?.setPointerCapture(e.pointerId);
    onSelect(id);
    setDrag({ id, start: toSheet(e), dx: 0, dy: 0, moved: false });
  };

  const move = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (!drag) return;
    const [x, y] = toSheet(e);
    const dx = Math.round((x - drag.start[0]) * 2) / 2;
    const dy = Math.round((y - drag.start[1]) * 2) / 2;
    setDrag({
      ...drag,
      dx,
      dy,
      moved: drag.moved || Math.abs(dx) + Math.abs(dy) >= 0.5,
    });
  };

  const end = () => {
    if (!drag) return;
    const piece = pieces.find((p) => p.id === drag.id);
    if (drag.moved && piece) onMove(drag.id, [piece.position[0] + drag.dx, piece.position[1] + drag.dy]);
    setDrag(null);
  };

  const material = MATERIALS[design.material];
  return (
    <div className="laser-canvas">
      <svg
        ref={svgRef}
        viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`}
        role="img"
        aria-label={label}
        style={{
          width: `${zoom * 100}%`,
          height: zoom === 1 ? '100%' : 'auto',
        }}
        onPointerDown={() => onSelect(null)}
        onPointerMove={move}
        onPointerUp={end}
        onPointerCancel={() => setDrag(null)}
      >
        <rect x={0} y={0} width={W} height={H} rx={Math.min(W, H) * 0.006} fill={material.color} />
        {pieces.map((p, i) => {
          const selected = p.id === selectedId;
          const d = drag?.id === p.id ? drag : null;
          const b = p.bounds;
          return (
            <g
              key={p.id}
              className={`laser-piece${selected ? ' is-selected' : ''}`}
              transform={d ? `translate(${d.dx} ${d.dy})` : undefined}
              onPointerDown={(e) => startDrag(e, p.id)}
            >
              {b && <rect x={b.min[0]} y={b.min[1]} width={b.max[0] - b.min[0]} height={b.max[1] - b.min[1]} fill="transparent" />}
              {visible.engrave && paths[i].engrave && <path d={paths[i].engrave} className="laser-engrave" fillRule="evenodd" />}
              {visible.score && paths[i].score && <path d={paths[i].score} className="laser-score" />}
              {visible.cut && paths[i].cut && <path d={paths[i].cut} className="laser-cut" fillRule="evenodd" />}
              {selected && b && (
                <>
                  <rect
                    x={b.min[0] - fs * 0.25}
                    y={b.min[1] - fs * 0.25}
                    width={b.max[0] - b.min[0] + fs * 0.5}
                    height={b.max[1] - b.min[1] + fs * 0.5}
                    className="laser-selection"
                  />
                  <text x={(b.min[0] + b.max[0]) / 2} y={b.min[1] - fs * 0.6} fontSize={fs} textAnchor="middle" className="laser-dim">
                    {formatNumber(b.max[0] - b.min[0], 1)} × {formatNumber(b.max[1] - b.min[1], 1)} mm
                  </text>
                </>
              )}
            </g>
          );
        })}
        <circle cx={0} cy={0} r={fs * 0.35} className="laser-origin" />
        <text x={fs * 0.6} y={-fs * 0.5} fontSize={fs * 0.85} className="laser-note">
          Origine du laser
        </text>
        <text x={W} y={H + fs * 1.5} fontSize={fs * 0.85} textAnchor="end" className="laser-note">
          {material.label} {formatNumber(design.thickness, 1)} mm · planche {formatNumber(W, 0)} × {formatNumber(H, 0)} mm
        </text>
      </svg>
    </div>
  );
}
