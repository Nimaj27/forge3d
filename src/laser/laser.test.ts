import DxfParser from 'dxf-parser';
import { describe, expect, it } from 'vitest';
import { parseLaserDesign, type LaserDesign, type LaserPieceInput, type Point2 } from '../../shared/laser';
import { createBuilders } from '../geometry/builders';
import { createLaserEngine } from '../geometry/laser';
import { decodeImageNode, getNodeLaserEngine, getNodeWasm, loadFontFromDisk } from '../geometry/nodeEngine';
import { laserToDxf, laserToSvg } from './export';
import { packRects } from './layout';

const rect = (w: number, h: number, x = 0, y = 0): Point2[] => [
  [x, y],
  [x + w, y],
  [x + w, y + h],
  [x, y + h],
];

function design(pieces: LaserPieceInput[], extra: Partial<LaserDesign> = {}): LaserDesign {
  return parseLaserDesign({ pieces, ...extra });
}

describe('agencement automatique', () => {
  it('range les 7 pièces d’une boîte sur une planche 400 × 300, sans chevauchement', () => {
    const items = [
      { id: 'fond', w: 120, h: 80 },
      { id: 'couvercle', w: 120, h: 80 },
      { id: 'avant', w: 120, h: 60 },
      { id: 'arriere', w: 120, h: 60 },
      { id: 'gauche', w: 80, h: 60 },
      { id: 'droit', w: 80, h: 60 },
      { id: 'cale', w: 113, h: 73 },
    ];
    const out = packRects(items, { width: 400, height: 300 }, 5);
    const rects = items.map((it) => {
      const p = out.get(it.id)!;
      return { x: p.x, y: p.y, w: p.rotated ? it.h : it.w, h: p.rotated ? it.w : it.h };
    });
    for (const r of rects) {
      expect(r.x).toBeGreaterThanOrEqual(5);
      expect(r.y).toBeGreaterThanOrEqual(5);
      expect(r.x + r.w).toBeLessThanOrEqual(395 + 1e-9);
      expect(r.y + r.h).toBeLessThanOrEqual(295 + 1e-9);
    }
    for (let i = 0; i < rects.length; i++)
      for (let j = i + 1; j < rects.length; j++) {
        const a = rects[i];
        const b = rects[j];
        const apart = a.x + a.w + 5 <= b.x + 1e-9 || b.x + b.w + 5 <= a.x + 1e-9 || a.y + a.h + 5 <= b.y + 1e-9 || b.y + b.h + 5 <= a.y + 1e-9;
        expect(apart, `${items[i].id} / ${items[j].id}`).toBe(true);
      }
  });

  it('tourne une pièce trop large pour la planche, et range à droite celle qui ne tient pas', () => {
    const out = packRects(
      [
        { id: 'long', w: 250, h: 40 },
        { id: 'geant', w: 900, h: 900 },
      ],
      { width: 100, height: 300 },
      5,
    );
    expect(out.get('long')!.rotated).toBe(true);
    expect(out.get('geant')!.x).toBeGreaterThan(100);
  });
});

describe('moteur laser', () => {
  it('compense la largeur du trait : un rectangle de 100 × 50 est découpé à 100,2 × 50,2', async () => {
    const engine = await getNodeLaserEngine();
    const r = await engine.prepare(design([{ id: 'a', name: 'Plaque', cut: [rect(100, 50)] }], { kerf: 0.2 }));
    const b = r.pieces[0].bounds!;
    expect(b.max[0] - b.min[0]).toBeCloseTo(100.2, 3);
    expect(b.max[1] - b.min[1]).toBeCloseTo(50.2, 3);
    expect(b.min).toEqual([5, 5]); // agencement automatique : marge = espacement
    expect(r.stats.cutLength).toBeCloseTo(2 * (100.2 + 50.2), 1);
    expect(r.checks.filter((c) => c.level === 'error')).toEqual([]);
  });

  it('écrit les textes à l’endroit (Y vers le bas) et à la bonne hauteur', async () => {
    const engine = await getNodeLaserEngine();
    const r = await engine.prepare(
      design([{ id: 't', name: 'Texte', items: [{ kind: 'text', id: 'x', text: 'T', height: 20, font: 'moderne', op: 'engrave' }] }], { kerfCompensation: false }),
    );
    const pts = r.pieces[0].engrave.flat();
    const ys = pts.map((p) => p[1]);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    expect(maxY - minY).toBeCloseTo(20 + 2 * 0.06, 0);
    // la barre du T est en haut (Y petit) : les points du haut s'étalent bien plus que ceux du bas
    const spread = (sel: Point2[]) => Math.max(...sel.map((p) => p[0])) - Math.min(...sel.map((p) => p[0]));
    expect(spread(pts.filter((p) => p[1] < minY + 1))).toBeGreaterThan(3 * spread(pts.filter((p) => p[1] > maxY - 1)));
  });

  it('signale chevauchement, sortie de planche, pièces trop proches et détails trop fins', async () => {
    const engine = await getNodeLaserEngine();
    const overlap = await engine.prepare(
      design([
        { id: 'a', name: 'A', cut: [rect(50, 50)], position: [10, 10] },
        { id: 'b', name: 'B', cut: [rect(50, 50)], position: [30, 30] },
      ]),
    );
    expect(overlap.checks.find((c) => c.id === 'overlap')?.level).toBe('error');

    const outside = await engine.prepare(design([{ id: 'a', name: 'A', cut: [rect(50, 50)], position: [380, 10] }]));
    expect(outside.checks.find((c) => c.id === 'sheet')?.level).toBe('error');

    const close = await engine.prepare(
      design([
        { id: 'a', name: 'A', cut: [rect(50, 50)], position: [10, 10] },
        { id: 'b', name: 'B', cut: [rect(50, 50)], position: [62, 10] },
      ]),
    );
    expect(close.checks.find((c) => c.id === 'spacing')?.level).toBe('warn');

    // une languette de 0,5 mm de large au bout d'un carré
    const thin = await engine.prepare(
      design([{ id: 'a', name: 'Languette', cut: [[[0, 0], [30, 0], [30, 14.75], [45, 14.75], [45, 15.25], [30, 15.25], [30, 30], [0, 30]]] }]),
    );
    expect(thin.checks.find((c) => c.id === 'thin')?.level).toBe('warn');

    const solid = await engine.prepare(design([{ id: 'a', name: 'Carré', cut: [rect(30, 30)] }]));
    expect(solid.checks.find((c) => c.id === 'thin')?.level).toBe('ok');
  });

  it('prévient quand la planche dépasse la zone de travail du laser', async () => {
    const engine = await getNodeLaserEngine();
    const r = await engine.prepare(design([{ id: 'a', name: 'A', cut: [rect(20, 20)] }], { sheet: { width: 700, height: 300 } }), {
      name: 'Laser',
      width: 600,
      height: 400,
    });
    expect(r.checks.find((c) => c.id === 'machine')?.level).toBe('error');
  });
});

describe('moteur laser : calculs simultanés et gros designs', () => {
  const freshEngine = async () => {
    const builders = createBuilders({ loadFont: loadFontFromDisk, decodeImage: decodeImageNode });
    return createLaserEngine(await getNodeWasm(), { fonts: builders.fonts, decodeImage: decodeImageNode });
  };

  it('plus de 120 pièces différentes (cache dépassé en cours de calcul)', async () => {
    const engine = await freshEngine();
    const pieces = Array.from({ length: 130 }, (_, i) => ({ id: `p${i}`, name: `P${i}`, cut: [rect(10 + i * 0.1, 10)] }));
    const r = await engine.prepare(design(pieces, { sheet: { width: 1200, height: 1200 } }));
    expect(r.pieces).toHaveLength(130);
    expect(r.pieces.every((p) => p.cut.length === 1)).toBe(true);
  });

  it('deux préparations en même temps sur un cache vide', async () => {
    const engine = await freshEngine();
    const d = design([
      { id: 'a', name: 'A', cut: [rect(60, 30)], items: [{ id: 't', kind: 'text', text: 'AB', op: 'engrave', height: 8, x: 30, y: 15 }] },
      { id: 'b', name: 'B', cut: [rect(40, 40)] },
    ]);
    const [r1, r2] = await Promise.all([engine.prepare(d), engine.prepare(d)]);
    expect(r1.pieces.map((p) => p.cut.length)).toEqual([1, 1]);
    expect(r2.pieces.map((p) => p.engrave.length > 0)).toEqual([true, false]);
  });
});

describe('export SVG et DXF', () => {
  it('SVG en mm avec un calque par opération ; DXF relu avec les bons calques et Y retourné', async () => {
    const engine = await getNodeLaserEngine();
    const d = design(
      [
        {
          id: 'a',
          name: 'Plaque & co',
          cut: [rect(60, 40)],
          score: [{ points: [[5, 5], [55, 5]], closed: false }],
          engrave: [rect(20, 10, 20, 15)],
          position: [10, 20],
        },
      ],
      { kerfCompensation: false },
    );
    const prepared = await engine.prepare(d);
    const svg = laserToSvg(d, prepared);
    expect(svg).toContain('width="400mm" height="300mm" viewBox="0 0 400 300"');
    expect(svg).toContain('id="decoupe" fill="none" stroke="#FF0000"');
    expect(svg).toContain('id="gravure-trait" fill="none" stroke="#0000FF"');
    expect(svg).toContain('id="gravure-surface" fill="#000000"');
    expect(svg).toContain('data-piece="Plaque &amp; co"');
    // découpe en dernier
    expect(svg.indexOf('gravure-surface')).toBeLessThan(svg.indexOf('id="decoupe"'));

    const dxf = new DxfParser().parseSync(laserToDxf(d, prepared))!;
    const polylines = dxf.entities.filter((e) => e.type === 'POLYLINE') as unknown as { layer: string; vertices: { x: number; y: number }[] }[];
    expect(polylines.map((p) => p.layer).sort()).toEqual(['DECOUPE', 'GRAVURE_SURFACE', 'GRAVURE_TRAIT']);
    const cut = polylines.find((p) => p.layer === 'DECOUPE')!;
    const ys = cut.vertices.map((v) => v.y);
    // la plaque occupe y ∈ [20, 60] sur la planche → [240, 280] en DXF (Y vers le haut)
    expect(Math.min(...ys)).toBeCloseTo(240, 3);
    expect(Math.max(...ys)).toBeCloseTo(280, 3);
  });
});
