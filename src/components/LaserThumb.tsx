/** Vignettes des modèles laser (galerie) : planche de bois, découpe en rouge, gravure en bleu et brun. */
import type { ReactNode } from 'react';

const CUT = { stroke: '#D7263D', strokeWidth: 1.8, fill: 'none' } as const;
const SCORE = {
  stroke: '#2F6FE0',
  strokeWidth: 1.3,
  strokeDasharray: '3 2',
  fill: 'none',
} as const;
const INK = '#3B2617';

const DRAWINGS: Record<string, ReactNode> = {
  'boite-encoches': (
    <>
      <path d="M30 30h20v3h20v-3h20v3h20v-3h20v42h-3v10h3v8h-20v-3h-20v3h-20v-3h-20v3h-20v-8h3v-10h-3z" {...CUT} />
      <path d="M140 30h34v30h-34z" {...CUT} />
      <path d="M140 70h34v40h-34z" {...CUT} />
      <path d="M44 52h62" {...SCORE} />
    </>
  ),
  'panneau-grave': (
    <>
      <rect x="30" y="35" width="140" height="70" rx="8" {...CUT} />
      <rect x="40" y="45" width="120" height="50" rx="4" {...SCORE} />
      <rect x="62" y="62" width="76" height="14" rx="2" fill={INK} />
      <circle cx="35.5" cy="70" r="2.5" {...CUT} />
      <circle cx="164.5" cy="70" r="2.5" {...CUT} />
    </>
  ),
  'dessous-de-verre': (
    <>
      <circle cx="70" cy="70" r="42" {...CUT} />
      <circle cx="70" cy="70" r="35" {...SCORE} />
      <path d="M70 46l7 14 15 2-11 10 3 15-14-7-14 7 3-15-11-10 15-2z" fill={INK} />
      <rect x="122" y="32" width="56" height="56" rx="6" {...CUT} />
      <rect x="128" y="38" width="44" height="44" rx="4" {...SCORE} />
    </>
  ),
  'porte-cles-plat': (
    <>
      <path d="M42 50h104a22 22 0 0 1 0 44H42a22 22 0 0 1 0-44z" {...CUT} />
      <circle cx="44" cy="72" r="7" {...CUT} />
      <rect x="68" y="64" width="70" height="16" rx="2" fill={INK} />
    </>
  ),
  'marque-place': (
    <>
      <path d="M30 40h100v40h-35v6h-30v-6h-35z" {...CUT} />
      <rect x="46" y="52" width="68" height="16" rx="2" fill={INK} />
      <rect x="140" y="62" width="40" height="22" rx="4" {...CUT} />
      <rect x="150" y="71" width="20" height="3" {...CUT} />
    </>
  ),
  decoration: (
    <>
      <path d="M60 22l10 20 22 3-16 15 4 22-20-10-20 10 4-22-16-15 22-3z" {...CUT} />
      <circle cx="60" cy="40" r="3" {...CUT} />
      <path d="M140 26l26 40h-12l16 26h-60l16-26h-12z" {...CUT} />
      <circle cx="140" cy="44" r="3" {...CUT} />
    </>
  ),
};

export function LaserThumb({ id }: { id: string }) {
  return (
    <svg viewBox="0 0 200 140" width="100%" height="100%" aria-hidden="true">
      <rect x="10" y="10" width="180" height="120" rx="6" fill="#D8B98E" />
      {DRAWINGS[id]}
    </svg>
  );
}
