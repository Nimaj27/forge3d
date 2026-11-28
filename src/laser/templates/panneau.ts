/** Panneau gravé : plaque aux coins arrondis, texte gravé, cadre au trait, trous de fixation. */
import { z } from 'zod';
import { FONT_IDS, type FontId } from '../../../shared/fonts';
import { circle, roundedRect } from '../shapes';
import { fitTextHeight, type LaserTemplateDef } from './types';

export interface PanneauParams extends Record<string, unknown> {
  largeur: number;
  hauteur: number;
  coins: number;
  cadre: boolean;
  texte: string;
  police: FontId;
  hauteurLettres: number;
  trous: 'aucun' | 'deux' | 'quatre';
  diametreTrous: number;
}

function layout(p: PanneauParams) {
  const r = p.diametreTrous / 2;
  const e = Math.max(8, r + 5);
  // le cadre passe à l'intérieur des trous
  const ix = p.trous === 'aucun' ? 6 : 2 * e;
  const iy = p.trous === 'quatre' ? 2 * e : 6;
  return { r, e, ix, iy };
}

export const panneauGrave: LaserTemplateDef<PanneauParams> = {
  id: 'panneau-grave',
  name: 'Panneau gravé',
  description: 'Texte, cadre, trous de fixation',
  keywords: 'plaque porte nom enseigne panneau',
  also3d: 'plaque',
  defaults: { largeur: 200, hauteur: 80, coins: 8, cadre: true, texte: 'Bienvenue', police: 'classique', hauteurLettres: 16, trous: 'deux', diametreTrous: 4 },
  schema: z.object({
    largeur: z.number().min(40).max(590),
    hauteur: z.number().min(20).max(390),
    coins: z.number().min(0).max(40),
    cadre: z.boolean(),
    texte: z.string().max(120),
    police: z.enum(FONT_IDS),
    hauteurLettres: z.number().min(3).max(120),
    trous: z.enum(['aucun', 'deux', 'quatre']),
    diametreTrous: z.number().min(2).max(10),
  }),
  sections: [
    { id: 'panneau', label: 'Panneau' },
    { id: 'texte', label: 'Texte' },
    { id: 'fixation', label: 'Fixation' },
  ],
  fields: [
    { key: 'largeur', label: 'Largeur', type: 'slider', section: 'panneau', min: 40, max: 590, step: 1, unit: 'mm' },
    { key: 'hauteur', label: 'Hauteur', type: 'slider', section: 'panneau', min: 20, max: 390, step: 1, unit: 'mm' },
    { key: 'coins', label: 'Coins arrondis', type: 'slider', section: 'panneau', min: 0, max: 40, step: 1, unit: 'mm' },
    { key: 'cadre', label: 'Cadre gravé au trait', type: 'toggle', section: 'panneau' },
    { key: 'texte', label: 'Texte (1 à 3 lignes)', type: 'textarea', section: 'texte' },
    { key: 'police', label: 'Police', type: 'font', section: 'texte' },
    { key: 'hauteurLettres', label: 'Hauteur des lettres', type: 'slider', section: 'texte', min: 3, max: 120, step: 0.5, unit: 'mm' },
    {
      key: 'trous',
      label: 'Trous de fixation',
      type: 'select',
      section: 'fixation',
      options: [
        { value: 'aucun', label: 'Aucun' },
        { value: 'deux', label: '2 trous' },
        { value: 'quatre', label: '4 trous (coins)' },
      ],
    },
    { key: 'diametreTrous', label: 'Ø des trous', type: 'slider', section: 'fixation', min: 2, max: 10, step: 0.5, unit: 'mm', showIf: (p) => p.trous !== 'aucun' },
  ],
  build(p) {
    const w = p.largeur;
    const h = p.hauteur;
    const { r, e, ix, iy } = layout(p);
    const holes =
      p.trous === 'deux'
        ? [circle(e, h / 2, r, 32), circle(w - e, h / 2, r, 32)]
        : p.trous === 'quatre'
          ? [circle(e, e, r, 32), circle(w - e, e, r, 32), circle(w - e, h - e, r, 32), circle(e, h - e, r, 32)]
          : [];
    const fw = w - 2 * ix;
    const fh = h - 2 * iy;
    const score = p.cadre && fw > 10 && fh > 10 ? [{ points: roundedRect(fw, fh, Math.max(1, p.coins - Math.min(ix, iy) / 2), ix, iy), closed: true }] : [];
    return [
      {
        id: 'panneau',
        name: 'Panneau',
        origin: 'template',
        cut: [roundedRect(w, h, p.coins)],
        holes,
        score,
        items: p.texte.trim() ? [{ kind: 'text', id: 'texte-panneau', text: p.texte, font: p.police, height: p.hauteurLettres, op: 'engrave', x: w / 2, y: h / 2 }] : [],
      },
    ];
  },
  extraChecks(p) {
    if (!p.texte.trim()) return [];
    const { ix, iy } = layout(p);
    const fits = fitTextHeight(p.texte, p.police, p.largeur - 2 * ix - 6, p.hauteur - 2 * iy - 6, 0.1, 999);
    return p.hauteurLettres > fits * 1.05
      ? [{ level: 'warn', message: 'Le texte risque de déborder du cadre : réduisez la hauteur des lettres' }]
      : [{ level: 'ok', message: 'Le texte tient dans le panneau' }];
  },
};
