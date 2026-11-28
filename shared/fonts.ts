/** Polices embarquées (public/fonts), partagées par la Scène 3D et le design laser. */

export const FONT_IDS = ['classique', 'moderne', 'sport', 'robuste'] as const;
export type FontId = (typeof FONT_IDS)[number];

/** Libellé affiché et fichier TTF de chaque police. */
export const FONT_INFO: Record<FontId, { label: string; file: string }> = {
  classique: { label: 'Cinzel Black (classique)', file: 'Cinzel-Black.ttf' },
  moderne: { label: 'Inter Bold (moderne)', file: 'Inter-Bold.ttf' },
  sport: { label: 'Bebas Neue (sport)', file: 'BebasNeue-Regular.ttf' },
  robuste: { label: 'Roboto Slab Bold (robuste)', file: 'RobotoSlab-Bold.ttf' },
};
