/** Décoration à suspendre : étoile, sapin, cœur ou boule, trou d'accroche, texte gravé. */
import { z } from 'zod';
import { FONT_IDS, type FontId } from '../../../shared/fonts';
import type { Point2 } from '../../../shared/laser';
import { circle, heart, star, tree } from '../shapes';
import { copyName, fitTextHeight, type LaserTemplateDef } from './types';

export interface DecorationParams extends Record<string, unknown> {
  forme: 'etoile' | 'sapin' | 'coeur' | 'boule';
  taille: number;
  texte: string;
  police: FontId;
  trou: number;
  quantite: number;
}

/** Boule de Noël : disque surmonté d'une attache rectangulaire (un seul contour). */
function bauble(c: number, s: number, hole: number): { outline: Point2[]; hole: Point2; center: Point2; r: number } {
  const r = 0.44 * s;
  const cy = c + 0.06 * s;
  const hw = Math.max(0.11 * s, hole / 2 + 2.5);
  const ch = Math.max(0.13 * s, hole + 5);
  const dy = Math.sqrt(r * r - hw * hw);
  const yJoin = cy - dy;
  const capTop = yJoin - ch;
  const start = -Math.PI / 2 + Math.asin(hw / r);
  const sweep = 2 * Math.PI - 2 * Math.asin(hw / r);
  const outline: Point2[] = [];
  for (let i = 0; i <= 96; i++) {
    const a = start + (i / 96) * sweep;
    outline.push([c + r * Math.cos(a), cy + r * Math.sin(a)]);
  }
  outline.push([c - hw, capTop], [c + hw, capTop]);
  return { outline, hole: [c, capTop + ch * 0.45], center: [c, cy], r };
}

export const decoration: LaserTemplateDef<DecorationParams> = {
  id: 'decoration',
  name: 'Décoration à suspendre',
  description: 'Étoile, sapin, cœur, boule',
  keywords: 'noel sapin étoile ornement suspension cadeau',
  defaults: { forme: 'etoile', taille: 80, texte: '', police: 'moderne', trou: 4, quantite: 4 },
  schema: z.object({
    forme: z.enum(['etoile', 'sapin', 'coeur', 'boule']),
    taille: z.number().min(30).max(200),
    texte: z.string().max(20),
    police: z.enum(FONT_IDS),
    trou: z.number().min(2).max(8),
    quantite: z.int().min(1).max(12),
  }),
  sections: [
    { id: 'forme', label: 'Forme' },
    { id: 'texte', label: 'Texte' },
  ],
  fields: [
    {
      key: 'forme',
      label: 'Forme',
      type: 'select',
      section: 'forme',
      options: [
        { value: 'etoile', label: 'Étoile' },
        { value: 'sapin', label: 'Sapin' },
        { value: 'coeur', label: 'Cœur' },
        { value: 'boule', label: 'Boule' },
      ],
    },
    { key: 'taille', label: 'Taille', type: 'slider', section: 'forme', min: 30, max: 200, step: 1, unit: 'mm' },
    { key: 'trou', label: 'Ø du trou d’accroche', type: 'slider', section: 'forme', min: 2, max: 8, step: 0.5, unit: 'mm' },
    { key: 'quantite', label: 'Nombre d’exemplaires', type: 'number', section: 'forme', min: 1, max: 12, step: 1, unit: '' },
    { key: 'texte', label: 'Texte gravé (prénom, date…)', type: 'text', section: 'texte' },
    { key: 'police', label: 'Police', type: 'font', section: 'texte', showIf: (p) => !!p.texte.trim() },
  ],
  build(p) {
    const s = p.taille;
    const c = s / 2;
    let outline: Point2[];
    let hole: Point2;
    let textAt: Point2;
    let box: [number, number];
    switch (p.forme) {
      case 'sapin':
        outline = tree(c, c, s);
        hole = [c, c - s / 2 + 0.17 * s];
        textAt = [c, c + 0.12 * s];
        box = [0.45 * s, 0.12 * s];
        break;
      case 'coeur':
        outline = heart(c, c, s);
        hole = [c - 0.25 * s, c - 0.27 * s];
        textAt = [c, c - 0.02 * s];
        box = [0.5 * s, 0.16 * s];
        break;
      case 'boule': {
        const b = bauble(c, s, p.trou);
        outline = b.outline;
        hole = b.hole;
        textAt = b.center;
        box = [1.2 * b.r, 0.4 * b.r];
        break;
      }
      default:
        outline = star(c, c, s / 2, 0.2 * s);
        hole = [c, c - 0.08 * s];
        textAt = [c, c + 0.07 * s];
        box = [0.34 * s, 0.12 * s];
    }
    const text = p.texte.trim();
    const textH = fitTextHeight(text, p.police, box[0], box[1], 2.5, 40);
    return Array.from({ length: p.quantite }, (_, i) => ({
      id: `decoration-${i + 1}`,
      name: copyName('Décoration', i, p.quantite),
      origin: 'template' as const,
      cut: [outline],
      holes: [circle(hole[0], hole[1], p.trou / 2, 32)],
      items: text ? [{ kind: 'text' as const, id: 'texte', text, font: p.police, height: textH, op: 'engrave' as const, x: textAt[0], y: textAt[1] }] : [],
    }));
  },
};
