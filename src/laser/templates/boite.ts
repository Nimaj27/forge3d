/**
 * Boîte à encoches : fond, avant, arrière, deux côtés assemblés par encoches (dimensions
 * extérieures), couvercle posé avec une cale qui le maintient, texte gravé.
 */
import { z } from 'zod';
import { FONT_IDS, type FontId } from '../../../shared/fonts';
import type { LaserPieceInput } from '../../../shared/laser';
import { mm } from '../../lib/format';
import { fingerCount, fingerPanel } from '../fingers';
import { circle, rect, roundedRect } from '../shapes';
import { fitTextHeight, type LaserTemplateDef } from './types';

export interface BoiteParams extends Record<string, unknown> {
  longueur: number;
  largeur: number;
  hauteur: number;
  encoche: number;
  prise: boolean;
  couvercle: 'pose' | 'aucun';
  texte: string;
  police: FontId;
  cadre: boolean;
}

/** Jeu entre la cale du couvercle et les parois */
const CALE_JEU = 0.25;

export const boiteEncoches: LaserTemplateDef<BoiteParams> = {
  id: 'boite-encoches',
  name: 'Boîte à encoches',
  description: 'Dimensions, encoches, couvercle',
  keywords: 'boite rangement caisse coffret finger joint',
  defaults: { longueur: 120, largeur: 80, hauteur: 60, encoche: 10, prise: false, couvercle: 'pose', texte: 'ATELIER', police: 'moderne', cadre: true },
  schema: z.object({
    longueur: z.number().min(40).max(380),
    largeur: z.number().min(40).max(280),
    hauteur: z.number().min(20).max(200),
    encoche: z.number().min(4).max(40),
    prise: z.boolean(),
    couvercle: z.enum(['pose', 'aucun']),
    texte: z.string().max(40),
    police: z.enum(FONT_IDS),
    cadre: z.boolean(),
  }),
  sections: [
    { id: 'boite', label: 'Boîte' },
    { id: 'couvercle', label: 'Couvercle' },
  ],
  fields: [
    { key: 'longueur', label: 'Longueur extérieure', type: 'slider', section: 'boite', min: 40, max: 380, step: 1, unit: 'mm' },
    { key: 'largeur', label: 'Largeur extérieure', type: 'slider', section: 'boite', min: 40, max: 280, step: 1, unit: 'mm' },
    { key: 'hauteur', label: 'Hauteur (sans couvercle)', type: 'slider', section: 'boite', min: 20, max: 200, step: 1, unit: 'mm' },
    { key: 'encoche', label: 'Largeur des encoches', type: 'slider', section: 'boite', min: 4, max: 40, step: 0.5, unit: 'mm', help: 'au moins deux fois l’épaisseur du matériau' },
    { key: 'prise', label: 'Encoche de préhension sur l’avant', type: 'toggle', section: 'boite' },
    {
      key: 'couvercle',
      label: 'Couvercle',
      type: 'select',
      section: 'couvercle',
      options: [
        { value: 'pose', label: 'Posé, avec cale' },
        { value: 'aucun', label: 'Aucun (boîte ouverte)' },
      ],
    },
    { key: 'texte', label: 'Texte gravé sur le couvercle', type: 'text', section: 'couvercle', showIf: (p) => p.couvercle === 'pose' },
    { key: 'police', label: 'Police', type: 'font', section: 'couvercle', showIf: (p) => p.couvercle === 'pose' },
    { key: 'cadre', label: 'Cadre gravé au trait', type: 'toggle', section: 'couvercle', showIf: (p) => p.couvercle === 'pose' },
  ],
  build(p, { thickness: t }) {
    const L = p.longueur;
    const W = p.largeur;
    const H = p.hauteur;
    const f = Math.max(p.encoche, 2 * t);
    const nx = fingerCount(L, f);
    const ny = fingerCount(W, f);
    const nz = fingerCount(H, f);
    // le fond garde les segments pairs de ses quatre bords ; les parois gardent les impairs en bas ;
    // aux arêtes verticales, l'avant et l'arrière gardent les pairs, les côtés les impairs
    const fond = fingerPanel(L, W, t, [
      { n: nx, keepEven: true },
      { n: ny, keepEven: true },
      { n: nx, keepEven: true },
      { n: ny, keepEven: true },
    ]);
    const facade = fingerPanel(L, H, t, [null, { n: nz, keepEven: true }, { n: nx, keepEven: false }, { n: nz, keepEven: true }]);
    const cote = fingerPanel(W, H, t, [null, { n: nz, keepEven: false }, { n: ny, keepEven: false }, { n: nz, keepEven: false }]);

    // Assemblage 3D : la pièce est posée dans le plan XY avec Y = −y du dessin, épaisseur vers +Z.
    const pieces: LaserPieceInput[] = [
      { id: 'fond', name: 'Fond', origin: 'template', cut: [fond], assembly: { position: [0, W, 0], rotation: [0, 0, 0] } },
      {
        id: 'avant',
        name: 'Avant',
        origin: 'template',
        cut: [facade],
        holes: p.prise ? [circle(L / 2, 0, Math.min(14, H * 0.3, L * 0.2))] : [],
        assembly: { position: [0, t, H], rotation: [90, 0, 0] },
      },
      { id: 'arriere', name: 'Arrière', origin: 'template', cut: [facade], assembly: { position: [0, W, H], rotation: [90, 0, 0] } },
      { id: 'gauche', name: 'Côté gauche', origin: 'template', cut: [cote], assembly: { position: [0, 0, H], rotation: [90, 0, 90] } },
      { id: 'droit', name: 'Côté droit', origin: 'template', cut: [cote], assembly: { position: [L - t, 0, H], rotation: [90, 0, 90] } },
    ];
    if (p.couvercle === 'pose') {
      const inset = 7;
      const frame = p.cadre && L > 30 && W > 30 ? [{ points: roundedRect(L - 2 * inset, W - 2 * inset, 3, inset, inset), closed: true }] : [];
      const margin = p.cadre ? 2 * inset + 6 : 12;
      pieces.push({
        id: 'couvercle',
        name: 'Couvercle',
        origin: 'template',
        cut: [roundedRect(L, W, 3)],
        score: frame,
        items: p.texte.trim()
          ? [
              {
                kind: 'text',
                id: 'texte-couvercle',
                text: p.texte,
                font: p.police,
                height: fitTextHeight(p.texte, p.police, L - margin, W - margin, 3, 40),
                op: 'engrave',
                x: L / 2,
                y: W / 2,
              },
            ]
          : [],
        assembly: { position: [0, W, H], rotation: [0, 0, 0] },
      });
      const cw = L - 2 * t - 2 * CALE_JEU;
      const ch = W - 2 * t - 2 * CALE_JEU;
      pieces.push({
        id: 'cale',
        name: 'Cale du couvercle',
        origin: 'template',
        cut: [rect(cw, ch)],
        assembly: { position: [t + CALE_JEU, W - t - CALE_JEU, H - t], rotation: [0, 0, 0] },
      });
    }
    return pieces;
  },
  extraChecks(p, { thickness }) {
    if (p.encoche < 2 * thickness)
      return [{ level: 'warn', message: `Encoches élargies à ${mm(2 * thickness)} (deux fois l’épaisseur du matériau)` }];
    return [{ level: 'ok', message: `Encoches de ${mm(p.encoche)} pour un matériau de ${mm(thickness)}` }];
  },
};
