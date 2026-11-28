/** Modèles paramétriques de découpe laser : (réglages, matériau) → pièces 2D. */
import type { z } from 'zod';
import type { FontId } from '../../../shared/fonts';
import type { LaserPieceInput } from '../../../shared/laser';
import type { ExtraCheck } from '../../components/ChecksPanel';
import type { TemplateField, TemplateSection } from '../../templates/types';

export type LaserTemplateId = 'boite-encoches' | 'panneau-grave' | 'dessous-de-verre' | 'porte-cles-plat' | 'marque-place' | 'decoration';

export interface LaserTemplateContext {
  /** Épaisseur du matériau (mm) */
  thickness: number;
  /** Largeur du trait laser (mm) */
  kerf: number;
}

export interface LaserTemplateDef<P extends Record<string, unknown>> {
  id: LaserTemplateId;
  name: string;
  description: string;
  keywords: string;
  /** Modèle d'impression 3D équivalent (galerie : « Aussi en impression 3D ») */
  also3d?: string;
  defaults: P;
  schema: z.ZodType<P>;
  sections: TemplateSection[];
  fields: TemplateField<P>[];
  build: (params: P, ctx: LaserTemplateContext) => LaserPieceInput[];
  extraChecks?: (params: P, ctx: LaserTemplateContext) => ExtraCheck[];
}

/** Largeur moyenne d'une capitale, en fraction de sa hauteur, par police. */
const CAP_WIDTH: Record<FontId, number> = { classique: 0.95, moderne: 0.74, sport: 0.46, robuste: 0.78 };

/** Hauteur de lettres qui fait tenir `text` dans `maxWidth` × `maxHeight` (estimation). */
export function fitTextHeight(text: string, font: FontId, maxWidth: number, maxHeight: number, min = 3, max = 60): number {
  const lines = text.split('\n').filter((l) => l.trim());
  if (!lines.length) return min;
  const longest = Math.max(...lines.map((l) => [...l].length));
  const byHeight = maxHeight / (lines.length * 1.4 - 0.4);
  const byWidth = maxWidth / Math.max(1, longest * CAP_WIDTH[font]);
  return Math.round(Math.min(max, Math.max(min, Math.min(byHeight, byWidth))) * 10) / 10;
}

/** Nom numéroté d'un exemplaire (« Dessous de verre 2 »), sans numéro s'il n'y en a qu'un. */
export function copyName(base: string, i: number, count: number): string {
  return count > 1 ? `${base} ${i + 1}` : base;
}
