/** Registre des modèles laser : catalogue, application à un design, vérifications propres. */
import { parseLaserDesign, type LaserDesign } from '../../../shared/laser';
import type { ExtraCheck } from '../../components/ChecksPanel';
import { boiteEncoches } from './boite';
import { decoration } from './decoration';
import { dessousDeVerre } from './dessous';
import { marquePlace } from './marquePlace';
import { panneauGrave } from './panneau';
import { porteClesPlat } from './porteClesPlat';
import type { LaserTemplateDef, LaserTemplateId } from './types';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyLaserTemplate = LaserTemplateDef<any>;

export const LASER_TEMPLATES: Record<LaserTemplateId, AnyLaserTemplate> = {
  'boite-encoches': boiteEncoches,
  'panneau-grave': panneauGrave,
  'dessous-de-verre': dessousDeVerre,
  'porte-cles-plat': porteClesPlat,
  'marque-place': marquePlace,
  decoration,
};

/** Ordre d'affichage dans la galerie. */
export const LASER_TEMPLATE_IDS: LaserTemplateId[] = ['boite-encoches', 'panneau-grave', 'dessous-de-verre', 'porte-cles-plat', 'marque-place', 'decoration'];

export const LASER_TEMPLATE_CATALOG = LASER_TEMPLATE_IDS.map((id) => {
  const d = LASER_TEMPLATES[id];
  return { id, name: d.name, description: d.description, keywords: d.keywords, also3d: d.also3d };
});

export function getLaserTemplate(id: string | undefined): AnyLaserTemplate | null {
  return id ? ((LASER_TEMPLATES as Record<string, AnyLaserTemplate>)[id] ?? null) : null;
}

/** Réglages complétés et validés (valeurs invalides → valeurs par défaut). */
export function normalizeLaserParams(def: AnyLaserTemplate, params: Record<string, unknown>): Record<string, unknown> {
  const merged = { ...def.defaults, ...params };
  const res = def.schema.safeParse(merged);
  if (res.success) return res.data as Record<string, unknown>;
  const clean: Record<string, unknown> = { ...def.defaults };
  for (const [k, v] of Object.entries(params)) {
    if (def.schema.safeParse({ ...clean, [k]: v }).success) clean[k] = v;
  }
  return clean;
}

/**
 * Applique un modèle au design : ses pièces sont recréées (et rangées automatiquement), les pièces
 * ajoutées à la main sont conservées.
 */
export function applyLaserTemplate(design: LaserDesign, id: string, params: Record<string, unknown> = {}): LaserDesign {
  const def = getLaserTemplate(id);
  if (!def) return design;
  const p = normalizeLaserParams(def, params);
  const pieces = def.build(p, { thickness: design.thickness, kerf: design.kerf }).map((piece) => ({ ...piece, origin: 'template' as const }));
  const userPieces = design.pieces.filter((piece) => piece.origin === 'user');
  return parseLaserDesign({
    ...design,
    name: design.template?.id === id ? design.name : def.name,
    template: { id, params: p },
    pieces: [...pieces, ...userPieces],
  });
}

/** Recrée les pièces du modèle (après un changement d'épaisseur ou de trait). */
export function rebuildLaserTemplate(design: LaserDesign): LaserDesign {
  return design.template ? applyLaserTemplate(design, design.template.id, design.template.params) : design;
}

/** Retire le lien au modèle : ses pièces deviennent des pièces libres. */
export function detachLaserTemplate(design: LaserDesign): LaserDesign {
  return parseLaserDesign({ ...design, template: undefined, pieces: design.pieces.map((p) => ({ ...p, origin: 'user' })) });
}

export function laserTemplateChecks(design: LaserDesign): ExtraCheck[] {
  const def = getLaserTemplate(design.template?.id);
  if (!def?.extraChecks || !design.template) return [];
  return def.extraChecks(normalizeLaserParams(def, design.template.params), { thickness: design.thickness, kerf: design.kerf });
}
