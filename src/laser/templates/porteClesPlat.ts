/** Porte-clés plat : prénom gravé, contour qui suit les lettres (ou plaque arrondie), anneau. */
import { z } from 'zod';
import { FONT_IDS, type FontId } from '../../../shared/fonts';
import { mm } from '../../lib/format';
import { copyName, type LaserTemplateDef } from './types';

export interface PorteClesPlatParams extends Record<string, unknown> {
  texte: string;
  police: FontId;
  hauteurLettres: number;
  forme: 'prenom' | 'arrondi';
  marge: number;
  anneau: number;
  trou: number;
  quantite: number;
}

export const porteClesPlat: LaserTemplateDef<PorteClesPlatParams> = {
  id: 'porte-cles-plat',
  name: 'Porte-clés plat',
  description: 'Prénom découpé ou gravé, anneau',
  keywords: 'clé cle prénom porte-clefs',
  also3d: 'porte-cles',
  defaults: { texte: 'LÉA', police: 'moderne', hauteurLettres: 14, forme: 'prenom', marge: 3, anneau: 12, trou: 5, quantite: 1 },
  schema: z.object({
    texte: z.string().min(1).max(20),
    police: z.enum(FONT_IDS),
    hauteurLettres: z.number().min(6).max(40),
    forme: z.enum(['prenom', 'arrondi']),
    marge: z.number().min(2).max(8),
    anneau: z.number().min(8).max(24),
    trou: z.number().min(3).max(10),
    quantite: z.int().min(1).max(10),
  }),
  sections: [
    { id: 'texte', label: 'Prénom' },
    { id: 'forme', label: 'Forme et anneau' },
  ],
  fields: [
    { key: 'texte', label: 'Prénom', type: 'text', section: 'texte' },
    { key: 'police', label: 'Police', type: 'font', section: 'texte' },
    { key: 'hauteurLettres', label: 'Hauteur des lettres', type: 'slider', section: 'texte', min: 6, max: 40, step: 0.5, unit: 'mm' },
    {
      key: 'forme',
      label: 'Forme',
      type: 'select',
      section: 'forme',
      options: [
        { value: 'prenom', label: 'Suit les lettres' },
        { value: 'arrondi', label: 'Plaque arrondie' },
      ],
    },
    { key: 'marge', label: 'Marge autour des lettres', type: 'slider', section: 'forme', min: 2, max: 8, step: 0.5, unit: 'mm' },
    { key: 'anneau', label: 'Ø de l’anneau', type: 'slider', section: 'forme', min: 8, max: 24, step: 0.5, unit: 'mm' },
    { key: 'trou', label: 'Ø du trou', type: 'slider', section: 'forme', min: 3, max: 10, step: 0.5, unit: 'mm' },
    { key: 'quantite', label: 'Nombre d’exemplaires', type: 'number', section: 'forme', min: 1, max: 10, step: 1, unit: '' },
  ],
  build(p) {
    return Array.from({ length: p.quantite }, (_, i) => ({
      id: `porte-cles-${i + 1}`,
      name: copyName('Porte-clés', i, p.quantite),
      origin: 'template' as const,
      items: [
        {
          kind: 'text' as const,
          id: 'prenom',
          text: p.texte,
          font: p.police,
          height: p.hauteurLettres,
          op: 'engrave' as const,
          x: 0,
          y: 0,
          outline: p.marge,
          outlineShape: p.forme === 'prenom' ? ('contour' as const) : ('rect' as const),
          ring: { outer: p.anneau, hole: p.trou },
        },
      ],
    }));
  },
  extraChecks(p) {
    const wall = (p.anneau - p.trou) / 2;
    return wall < 2
      ? [{ level: 'warn', message: `Anneau fragile : ${mm(wall)} de matière autour du trou (2 mm conseillés)` }]
      : [{ level: 'ok', message: `Anneau solide : ${mm(wall)} de matière autour du trou` }];
  },
};
