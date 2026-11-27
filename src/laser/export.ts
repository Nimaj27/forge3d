/**
 * Export des designs laser : SVG (un calque par couleur) et DXF R12.
 *
 * La géométrie vient du moteur (déjà placée sur la planche, compensation du trait comprise) :
 * ces fonctions ne font que l'écrire. Ordre des calques : gravure de surface, gravure au trait,
 * découpe en dernier (les pièces ne bougent pas avant d'être gravées).
 */
import { LASER_OP_INFO, type LaserDesign, type LaserOp, type Point2, type Polyline } from '../../shared/laser';
import { safeFileName } from '../lib/download';
import type { LaserPrepared } from './types';

/** Nombre court et stable (micromètre près). */
function n(v: number): string {
  const r = Math.round(v * 1000) / 1000;
  return Object.is(r, -0) ? '0' : String(r);
}

function escapeXml(s: string): string {
  return s.replace(/[<>&"']/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' })[c]!);
}

function pathData(polys: readonly (readonly Point2[])[], closed: boolean): string {
  return polys
    .filter((p) => p.length >= 2)
    .map((p) => `M${p.map(([x, y]) => `${n(x)} ${n(y)}`).join(' L')}${closed ? ' Z' : ''}`)
    .join(' ');
}

function scorePathData(lines: readonly Polyline[]): string {
  return lines
    .filter((l) => l.points.length >= 2)
    .map((l) => `M${l.points.map(([x, y]) => `${n(x)} ${n(y)}`).join(' L')}${l.closed ? ' Z' : ''}`)
    .join(' ');
}

export function laserToSvg(design: LaserDesign, prepared: LaserPrepared): string {
  const { width: W, height: H } = design.sheet;
  const layer = (op: LaserOp, body: string[]) => {
    const info = LASER_OP_INFO[op];
    const style =
      op === 'engrave'
        ? `fill="${info.color}" fill-rule="evenodd" stroke="none"`
        : `fill="none" stroke="${info.color}" stroke-width="0.1" stroke-linejoin="round"`;
    return `  <g id="${info.layer.toLowerCase().replace(/_/g, '-')}" ${style}>\n${body.join('\n')}\n  </g>`;
  };
  const engrave: string[] = [];
  const score: string[] = [];
  const cut: string[] = [];
  for (const p of prepared.pieces) {
    const name = escapeXml(p.name);
    const e = pathData(p.engrave, true);
    if (e) engrave.push(`    <path data-piece="${name}" d="${e}"/>`);
    const s = scorePathData(p.score);
    if (s) score.push(`    <path data-piece="${name}" d="${s}"/>`);
    const c = pathData(p.cut, true);
    if (c) cut.push(`    <path data-piece="${name}" d="${c}"/>`);
  }
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<svg xmlns="http://www.w3.org/2000/svg" width="${n(W)}mm" height="${n(H)}mm" viewBox="0 0 ${n(W)} ${n(H)}">`,
    `  <title>${escapeXml(design.name)} — Forge3D</title>`,
    `  <desc>Unités : mm. Rouge : découpe ; bleu : gravure au trait ; noir : gravure de surface. Largeur du trait compensée : ${design.kerfCompensation ? n(design.kerf) : '0'} mm.</desc>`,
    layer('engrave', engrave),
    layer('score', score),
    layer('cut', cut),
    '</svg>',
    '',
  ].join('\n');
}

/** DXF R12 (AC1009) : polylignes sur les calques DECOUPE, GRAVURE_TRAIT, GRAVURE_SURFACE ; Y vers le haut. */
export function laserToDxf(design: LaserDesign, prepared: LaserPrepared): string {
  const H = design.sheet.height;
  const out: (string | number)[] = [];
  const g = (code: number, value: string | number) => out.push(code, value);

  g(0, 'SECTION');
  g(2, 'HEADER');
  g(9, '$ACADVER');
  g(1, 'AC1009');
  g(9, '$INSUNITS');
  g(70, 4); // millimètres
  g(9, '$EXTMIN');
  g(10, 0);
  g(20, 0);
  g(9, '$EXTMAX');
  g(10, n(design.sheet.width));
  g(20, n(H));
  g(0, 'ENDSEC');

  g(0, 'SECTION');
  g(2, 'TABLES');
  g(0, 'TABLE');
  g(2, 'LTYPE');
  g(70, 1);
  g(0, 'LTYPE');
  g(2, 'CONTINUOUS');
  g(70, 0);
  g(3, 'Solid line');
  g(72, 65);
  g(73, 0);
  g(40, 0);
  g(0, 'ENDTAB');
  g(0, 'TABLE');
  g(2, 'LAYER');
  g(70, 3);
  for (const op of ['engrave', 'score', 'cut'] as LaserOp[]) {
    const info = LASER_OP_INFO[op];
    g(0, 'LAYER');
    g(2, info.layer);
    g(70, 0);
    g(62, info.dxfColor);
    g(6, 'CONTINUOUS');
  }
  g(0, 'ENDTAB');
  g(0, 'ENDSEC');

  g(0, 'SECTION');
  g(2, 'ENTITIES');
  const polyline = (layer: string, points: readonly Point2[], closed: boolean) => {
    if (points.length < 2) return;
    g(0, 'POLYLINE');
    g(8, layer);
    g(66, 1);
    g(10, 0);
    g(20, 0);
    g(30, 0);
    g(70, closed ? 1 : 0);
    for (const [x, y] of points) {
      g(0, 'VERTEX');
      g(8, layer);
      g(10, n(x));
      g(20, n(H - y));
      g(30, 0);
    }
    g(0, 'SEQEND');
    g(8, layer);
  };
  for (const p of prepared.pieces) for (const poly of p.engrave) polyline(LASER_OP_INFO.engrave.layer, poly, true);
  for (const p of prepared.pieces) for (const l of p.score) polyline(LASER_OP_INFO.score.layer, l.points, l.closed);
  for (const p of prepared.pieces) for (const poly of p.cut) polyline(LASER_OP_INFO.cut.layer, poly, true);
  g(0, 'ENDSEC');
  g(0, 'EOF');

  const lines: string[] = [];
  for (let i = 0; i < out.length; i += 2) lines.push(String(out[i]).padStart(3, ' '), String(out[i + 1]));
  return `${lines.join('\r\n')}\r\n`;
}

export function laserFileName(design: LaserDesign, ext: 'svg' | 'dxf'): string {
  return `${safeFileName(design.name, 'design-laser')}.${ext}`;
}
