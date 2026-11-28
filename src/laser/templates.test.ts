import { describe, expect, it } from 'vitest';
import { parseLaserDesign, type LaserDesign, type Point2 } from '../../shared/laser';
import { getNodeEngine, getNodeLaserEngine } from '../geometry/nodeEngine';
import { laserAssemblyScene } from './assembly';
import { boiteEncoches, type BoiteParams } from './templates/boite';
import { applyLaserTemplate, LASER_TEMPLATE_IDS } from './templates';
import { emptyLaserDesign } from '../../shared/laser';

const PRINTER = { id: 'ff-5m-pro', bed: [220, 220, 220] as [number, number, number] };

/** Aire nette (contours extérieurs moins trous) de polygones issus du moteur. */
function netArea(polys: readonly Point2[][]): number {
  let a = 0;
  for (const poly of polys)
    for (let i = 0; i < poly.length; i++) {
      const [x1, y1] = poly[i];
      const [x2, y2] = poly[(i + 1) % poly.length];
      a += x1 * y2 - x2 * y1;
    }
  return Math.abs(a / 2);
}

async function assembled(design: LaserDesign) {
  const laser = await getNodeLaserEngine();
  const prepared = await laser.prepare(design);
  const scene = laserAssemblyScene(design, prepared, PRINTER)!;
  const engine = await getNodeEngine();
  const ev = await engine.evaluatePart(scene.parts[0]);
  expect(ev.status).toBe('ok');
  const sumOfPieces = prepared.pieces.reduce((s, p) => s + netArea(p.localCut) * design.thickness, 0);
  return { prepared, volume: ev.volume, sumOfPieces, bounds: ev.bounds! };
}

function boxDesign(params: Partial<BoiteParams>, thickness = 3): LaserDesign {
  const p = { ...boiteEncoches.defaults, ...params };
  return parseLaserDesign({ thickness, kerfCompensation: false, pieces: boiteEncoches.build(p, { thickness, kerf: 0.15 }) });
}

describe('boîte à encoches', () => {
  it('sans couvercle : les encoches s’emboîtent exactement (coque pleine, aucun chevauchement)', async () => {
    const L = 120;
    const W = 80;
    const H = 60;
    const t = 3;
    const { volume, sumOfPieces, bounds } = await assembled(boxDesign({ longueur: L, largeur: W, hauteur: H, couvercle: 'aucun' }, t));
    const shell = L * W * H - (L - 2 * t) * (W - 2 * t) * (H - t);
    expect(volume).toBeCloseTo(sumOfPieces, 0); // aucune matière comptée deux fois
    expect(volume).toBeCloseTo(shell, 0); // aucun vide aux coins ni le long des arêtes
    expect(bounds.min.map((v) => Math.round(v * 100) / 100)).toEqual([0, 0, 0]);
    expect(bounds.max.map((v) => Math.round(v * 100) / 100)).toEqual([L, W, H]);
  });

  it('autres dimensions et matériau de 4 mm, couvercle et cale : toujours sans chevauchement', async () => {
    const { volume, sumOfPieces, bounds } = await assembled(
      boxDesign({ longueur: 157, largeur: 93, hauteur: 71, encoche: 13, couvercle: 'pose', prise: true }, 4),
    );
    expect(volume).toBeCloseTo(sumOfPieces, 0);
    expect(bounds.max[2]).toBeCloseTo(71 + 4, 2); // couvercle posé sur les parois
  });

  it('les 7 pièces tiennent sur la planche 400 × 300 par défaut, sans erreur', async () => {
    const laser = await getNodeLaserEngine();
    const design = parseLaserDesign({ pieces: boiteEncoches.build(boiteEncoches.defaults, { thickness: 3, kerf: 0.15 }) });
    const r = await laser.prepare(design);
    expect(r.pieces).toHaveLength(7);
    expect(r.checks.filter((c) => c.level === 'error')).toEqual([]);
    expect(r.checks.find((c) => c.id === 'sheet')?.level).toBe('ok');
  });
});

describe('modèles laser', () => {
  it.each(LASER_TEMPLATE_IDS)('%s : réglages par défaut → pièces sur la planche, sans erreur', async (id) => {
    const laser = await getNodeLaserEngine();
    const design = applyLaserTemplate(emptyLaserDesign(), id);
    expect(design.template?.id).toBe(id);
    const r = await laser.prepare(design);
    expect(r.pieces.length).toBeGreaterThan(0);
    expect(r.warnings).toEqual([]);
    expect(r.checks.filter((c) => c.level === 'error').map((c) => `${c.message} ${c.detail ?? ''}`)).toEqual([]);
    for (const p of r.pieces) expect(p.cut.length + p.engrave.length, p.name).toBeGreaterThan(0);
  });

  it('porte-clés plat : contour autour du prénom et anneau percé, dans les deux formes', async () => {
    const laser = await getNodeLaserEngine();
    for (const forme of ['prenom', 'arrondi']) {
      const r = await laser.prepare(applyLaserTemplate(emptyLaserDesign(), 'porte-cles-plat', { texte: 'NOÉ', forme }));
      const piece = r.pieces[0];
      expect(piece.cut.length, forme).toBeGreaterThanOrEqual(2); // contour + trou de l'anneau
      expect(netArea(piece.cut)).toBeGreaterThan(200);
      expect(piece.engrave.length).toBeGreaterThan(0);
    }
  });

  it('marque-place : le tenon remplit exactement la fente du pied (vue montée)', async () => {
    const t = 3;
    const design = applyLaserTemplate(parseLaserDesign({ thickness: t, kerfCompensation: false }), 'marque-place', { quantite: 2 });
    const { volume, sumOfPieces, bounds } = await assembled(design);
    expect(volume).toBeCloseTo(sumOfPieces, 0);
    expect(bounds.min[2]).toBeCloseTo(0, 3); // le tenon descend jusqu'à la table, pas plus bas
  });

  it('décorations : le trou d’accroche reste à l’intérieur de chaque forme', async () => {
    const laser = await getNodeLaserEngine();
    for (const forme of ['etoile', 'sapin', 'coeur', 'boule']) {
      const r = await laser.prepare(applyLaserTemplate(emptyLaserDesign(), 'decoration', { forme, quantite: 1 }));
      expect(r.pieces[0].cut.length, forme).toBe(2); // contour extérieur + trou
      expect(r.checks.find((c) => c.id === 'thin')?.level, forme).toBe('ok');
    }
  });
});
