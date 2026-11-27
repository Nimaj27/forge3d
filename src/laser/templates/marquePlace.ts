/** Marque-place : prénom gravé sur une plaque, pied à fente où la plaque s'encastre. */
import { z } from 'zod';
import { FONT_IDS, type FontId } from '../../../shared/fonts';
import type { LaserPieceInput, Point2 } from '../../../shared/laser';
import { mm } from '../../lib/format';
import { rect, roundedRect } from '../shapes';
import { copyName, fitTextHeight, type LaserTemplateDef } from './types';

export interface MarquePlaceParams extends Record<string, unknown> {
  prenom: string;
  police: FontId;
  largeur: number;
  hauteur: number;
  pied: boolean;
  quantite: number;
}

/** Plaque aux coins hauts arrondis, avec un tenon centré sous le bord bas (profondeur = épaisseur). */
function plateWithTab(w: number, h: number, r: number, tab: { width: number; depth: number } | null): Point2[] {
  const pts: Point2[] = [];
  const arc = (cx: number, cy: number, from: number) => {
    for (let i = 0; i <= 8; i++) {
      const a = from + (i / 8) * (Math.PI / 2);
      pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
    }
  };
  arc(r, r, Math.PI);
  arc(w - r, r, -Math.PI / 2);
  pts.push([w, h]);
  if (tab) {
    const a = (w + tab.width) / 2;
    const b = (w - tab.width) / 2;
    pts.push([a, h], [a, h + tab.depth], [b, h + tab.depth], [b, h]);
  }
  pts.push([0, h]);
  return pts;
}

export const marquePlace: LaserTemplateDef<MarquePlaceParams> = {
  id: 'marque-place',
  name: 'Marque-place',
  description: 'Prénom, pied à encastrer',
  keywords: 'table mariage repas invité nom',
  defaults: { prenom: 'Camille', police: 'classique', largeur: 90, hauteur: 35, pied: true, quantite: 1 },
  schema: z.object({
    prenom: z.string().max(30),
    police: z.enum(FONT_IDS),
    largeur: z.number().min(50).max(200),
    hauteur: z.number().min(20).max(100),
    pied: z.boolean(),
    quantite: z.int().min(1).max(12),
  }),
  sections: [
    { id: 'texte', label: 'Prénom' },
    { id: 'plaque', label: 'Plaque et pied' },
  ],
  fields: [
    { key: 'prenom', label: 'Prénom', type: 'text', section: 'texte' },
    { key: 'police', label: 'Police', type: 'font', section: 'texte' },
    { key: 'largeur', label: 'Largeur', type: 'slider', section: 'plaque', min: 50, max: 200, step: 1, unit: 'mm' },
    { key: 'hauteur', label: 'Hauteur', type: 'slider', section: 'plaque', min: 20, max: 100, step: 1, unit: 'mm' },
    { key: 'pied', label: 'Pied à encastrer', type: 'toggle', section: 'plaque' },
    { key: 'quantite', label: 'Nombre d’exemplaires', type: 'number', section: 'plaque', min: 1, max: 12, step: 1, unit: '' },
  ],
  build(p, { thickness: t }) {
    const w = p.largeur;
    const h = p.hauteur;
    const tw = Math.min(30, w * 0.4);
    const fw = Math.max(60, tw + 30);
    const fh = 28;
    const text = p.prenom.trim();
    const textH = fitTextHeight(text, p.police, w * 0.86, h * 0.6, 4, 30);
    const pieces: LaserPieceInput[] = [];
    for (let i = 0; i < p.quantite; i++) {
      // exemplaires côte à côte dans la vue montée : la plaque est souvent plus large que le pied
      const ox = i * (Math.max(fw, w) + 15);
      pieces.push({
        id: `marque-place-${i + 1}`,
        name: copyName('Marque-place', i, p.quantite),
        origin: 'template',
        cut: [plateWithTab(w, h, 4, p.pied ? { width: tw, depth: t } : null)],
        items: text ? [{ kind: 'text', id: 'prenom', text, font: p.police, height: textH, op: 'engrave', x: w / 2, y: h / 2 }] : [],
        // debout dans la fente du pied : le tenon descend jusqu'à la table
        assembly: p.pied ? { position: [ox + fw / 2 - w / 2, (fh + t) / 2, h + t], rotation: [90, 0, 0] } : undefined,
      });
      if (p.pied) {
        pieces.push({
          id: `pied-${i + 1}`,
          name: copyName('Pied', i, p.quantite),
          origin: 'template',
          cut: [roundedRect(fw, fh, 4)],
          holes: [rect(tw, t, (fw - tw) / 2, (fh - t) / 2)],
          assembly: { position: [ox, fh, 0], rotation: [0, 0, 0] },
        });
      }
    }
    return pieces;
  },
  extraChecks(p, { thickness }) {
    return p.pied ? [{ level: 'ok', message: `Fente du pied à l’épaisseur du matériau (${mm(thickness)})` }] : [];
  },
};
