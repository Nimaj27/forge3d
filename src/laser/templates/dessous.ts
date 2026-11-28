/** Dessous de verre : rond, carré ou hexagonal, motif gravé, texte, plusieurs exemplaires. */
import { z } from 'zod';
import { FONT_IDS, type FontId } from '../../../shared/fonts';
import type { Point2, Polyline } from '../../../shared/laser';
import { circle, regularPolygon, roundedRect, star } from '../shapes';
import { copyName, fitTextHeight, type LaserTemplateDef } from './types';

export interface DessousParams extends Record<string, unknown> {
  forme: 'rond' | 'carre' | 'hexagone';
  taille: number;
  motif: 'cercles' | 'etoile' | 'aucun';
  texte: string;
  police: FontId;
  quantite: number;
}

export const dessousDeVerre: LaserTemplateDef<DessousParams> = {
  id: 'dessous-de-verre',
  name: 'Dessous de verre',
  description: 'Rond ou carré, motif gravé',
  keywords: 'sous verre sous-tasse coaster table',
  defaults: { forme: 'rond', taille: 95, motif: 'cercles', texte: '', police: 'moderne', quantite: 4 },
  schema: z.object({
    forme: z.enum(['rond', 'carre', 'hexagone']),
    taille: z.number().min(50).max(200),
    motif: z.enum(['cercles', 'etoile', 'aucun']),
    texte: z.string().max(30),
    police: z.enum(FONT_IDS),
    quantite: z.int().min(1).max(12),
  }),
  sections: [
    { id: 'forme', label: 'Forme' },
    { id: 'decor', label: 'Décor' },
  ],
  fields: [
    {
      key: 'forme',
      label: 'Forme',
      type: 'select',
      section: 'forme',
      options: [
        { value: 'rond', label: 'Rond' },
        { value: 'carre', label: 'Carré' },
        { value: 'hexagone', label: 'Hexagonal' },
      ],
    },
    { key: 'taille', label: 'Taille (diamètre ou côté)', type: 'slider', section: 'forme', min: 50, max: 200, step: 1, unit: 'mm' },
    { key: 'quantite', label: 'Nombre d’exemplaires', type: 'number', section: 'forme', min: 1, max: 12, step: 1, unit: '' },
    {
      key: 'motif',
      label: 'Motif',
      type: 'select',
      section: 'decor',
      options: [
        { value: 'cercles', label: 'Cercles gravés au trait' },
        { value: 'etoile', label: 'Étoile gravée' },
        { value: 'aucun', label: 'Aucun' },
      ],
    },
    { key: 'texte', label: 'Texte gravé (prénom…)', type: 'text', section: 'decor' },
    { key: 'police', label: 'Police', type: 'font', section: 'decor', showIf: (p) => !!p.texte.trim() },
  ],
  build(p) {
    const s = p.taille;
    const R = s / 2;
    const c = R;
    const outline: Point2[] =
      p.forme === 'rond' ? circle(c, c, R, 96) : p.forme === 'carre' ? roundedRect(s, s, s * 0.08) : regularPolygon(c, c, R, 6);
    const score: Polyline[] = [];
    if (p.motif === 'cercles') {
      if (p.forme === 'carre') {
        for (const f of [0.07, 0.11]) score.push({ points: roundedRect(s * (1 - 2 * f), s * (1 - 2 * f), s * 0.05, s * f, s * f), closed: true });
      } else {
        const radii = p.forme === 'rond' ? [0.88, 0.82] : [0.78, 0.72];
        for (const k of radii) score.push({ points: circle(c, c, R * k, 96), closed: true });
      }
    }
    const text = p.texte.trim();
    const engrave: Point2[][] = [];
    if (p.motif === 'etoile') engrave.push(text ? star(c, c - 0.32 * R, 0.22 * R, 0.09 * R) : star(c, c, 0.5 * R, 0.2 * R));
    const textY = p.motif === 'etoile' ? c + 0.14 * R : c;
    const textH = fitTextHeight(text, p.police, 1.25 * R, p.motif === 'etoile' ? 0.34 * R : 0.45 * R, 3, 0.3 * R);
    return Array.from({ length: p.quantite }, (_, i) => ({
      id: `dessous-${i + 1}`,
      name: copyName('Dessous de verre', i, p.quantite),
      origin: 'template' as const,
      cut: [outline],
      score,
      engrave,
      items: text ? [{ kind: 'text' as const, id: 'texte', text, font: p.police, height: textH, op: 'engrave' as const, x: c, y: textY }] : [],
    }));
  },
};
