/**
 * Fichier 3MF multicolore pour Bambu Studio (et OrcaSlicer) : chaque pièce devient un objet composé
 * d'une partie par couleur, et chaque partie est reliée à son emplacement de filament (AMS).
 *
 * - `3D/3dmodel.model` (3MF de base) : un maillage par partie, regroupés par un objet à composants,
 *   et des `basematerials` pour les logiciels qui lisent les couleurs du 3MF standard.
 * - `Metadata/model_settings.config` : emplacement (« extruder ») de chaque partie, lu par Bambu Studio
 *   et OrcaSlicer (les couleurs du 3MF standard y sont ignorées).
 * Pas de `project_settings.config` : Bambu Studio ouvre le fichier comme « géométrie et couleurs » et
 * garde ses propres réglages d'imprimante et de filaments.
 */
import JSZip from 'jszip';
import type { Vec3 } from '../../shared/scene';

export interface ThreeMfRegion {
  /** Nom de la partie (« Plaque — Rouge ») */
  name: string;
  /** Emplacement de filament (1…) */
  slot: number;
  /** Couleur #RRGGBB */
  color: string;
  /** x, y, z par sommet (mm, orientation d'impression) */
  vertices: Float32Array;
  triangles: Uint32Array;
}

export interface ThreeMfPart {
  name: string;
  regions: ThreeMfRegion[];
}

export interface ThreeMfInput {
  title: string;
  parts: ThreeMfPart[];
  /** Plateau (mm) : les pièces y sont posées côte à côte, centrées */
  bed: Vec3;
}

const CORE_NS = 'http://schemas.microsoft.com/3dmanufacturing/core/2015/02';
const GAP = 10;

export function escapeXml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

/** Nombre XML (point décimal, 4 décimales au plus). */
function num(v: number): string {
  const r = Math.round(v * 1e4) / 1e4;
  return Object.is(r, -0) ? '0' : String(r);
}

function bounds(regions: readonly ThreeMfRegion[]): { min: Vec3; max: Vec3 } {
  const min: Vec3 = [Infinity, Infinity, Infinity];
  const max: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (const r of regions)
    for (let i = 0; i < r.vertices.length; i += 3)
      for (let a = 0; a < 3; a++) {
        min[a] = Math.min(min[a], r.vertices[i + a]);
        max[a] = Math.max(max[a], r.vertices[i + a]);
      }
  return { min, max };
}

interface Layout {
  /** Identifiant de l'objet assemblé de chaque pièce */
  objectIds: number[];
  /** Identifiants des parties (objets maillés) de chaque pièce */
  partIds: number[][];
}

function layout(parts: readonly ThreeMfPart[]): Layout {
  let next = 2; // 1 = basematerials
  const partIds: number[][] = [];
  const objectIds: number[] = [];
  for (const p of parts) {
    partIds.push(p.regions.map(() => next++));
    objectIds.push(next++);
  }
  return { objectIds, partIds };
}

/** Contenu de `3D/3dmodel.model`. */
export function modelXml(input: ThreeMfInput): string {
  const { parts, bed } = input;
  const ids = layout(parts);
  const slots = [...new Set(parts.flatMap((p) => p.regions.map((r) => r.slot)))].sort((a, b) => a - b);
  const colorOf = new Map(parts.flatMap((p) => p.regions.map((r) => [r.slot, r.color] as const)));
  const out: string[] = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<model unit="millimeter" xml:lang="fr-FR" xmlns="${CORE_NS}">`,
    ' <metadata name="Application">Forge3D</metadata>',
    ` <metadata name="Title">${escapeXml(input.title)}</metadata>`,
    ' <resources>',
    '  <basematerials id="1">',
    ...slots.map((s) => `   <base name="Filament ${s}" displaycolor="${(colorOf.get(s) ?? '#9A9DA2').toUpperCase()}FF"/>`),
    '  </basematerials>',
  ];
  parts.forEach((p, pi) => {
    p.regions.forEach((r, ri) => {
      out.push(`  <object id="${ids.partIds[pi][ri]}" type="model" name="${escapeXml(r.name)}" pid="1" pindex="${slots.indexOf(r.slot)}">`, '   <mesh>', '    <vertices>');
      const v = r.vertices;
      for (let i = 0; i < v.length; i += 3) out.push(`     <vertex x="${num(v[i])}" y="${num(v[i + 1])}" z="${num(v[i + 2])}"/>`);
      out.push('    </vertices>', '    <triangles>');
      const t = r.triangles;
      for (let i = 0; i < t.length; i += 3) out.push(`     <triangle v1="${t[i]}" v2="${t[i + 1]}" v3="${t[i + 2]}"/>`);
      out.push('    </triangles>', '   </mesh>', '  </object>');
    });
    out.push(`  <object id="${ids.objectIds[pi]}" type="model" name="${escapeXml(p.name)}">`, '   <components>');
    for (const id of ids.partIds[pi]) out.push(`    <component objectid="${id}"/>`);
    out.push('   </components>', '  </object>');
  });
  out.push(' </resources>', ' <build>');
  // pièces côte à côte le long de X, l'ensemble centré sur le plateau, posé à z = 0
  const boxes = parts.map((p) => bounds(p.regions));
  const total = boxes.reduce((w, b) => w + (b.max[0] - b.min[0]), 0) + GAP * Math.max(0, parts.length - 1);
  let x = bed[0] / 2 - total / 2;
  parts.forEach((_, pi) => {
    const b = boxes[pi];
    const tx = x - b.min[0];
    const ty = bed[1] / 2 - (b.min[1] + b.max[1]) / 2;
    const tz = -b.min[2];
    out.push(`  <item objectid="${ids.objectIds[pi]}" transform="1 0 0 0 1 0 0 0 1 ${num(tx)} ${num(ty)} ${num(tz)}" printable="1"/>`);
    x += b.max[0] - b.min[0] + GAP;
  });
  out.push(' </build>', '</model>', '');
  return out.join('\n');
}

/** Contenu de `Metadata/model_settings.config` (emplacement de filament de chaque partie). */
export function modelSettingsXml(input: ThreeMfInput): string {
  const ids = layout(input.parts);
  const out = ['<?xml version="1.0" encoding="UTF-8"?>', '<config>'];
  input.parts.forEach((p, pi) => {
    out.push(`  <object id="${ids.objectIds[pi]}">`, `    <metadata key="name" value="${escapeXml(p.name)}"/>`, `    <metadata key="extruder" value="${p.regions[0]?.slot ?? 1}"/>`);
    p.regions.forEach((r, ri) => {
      out.push(
        `    <part id="${ids.partIds[pi][ri]}" subtype="normal_part">`,
        `      <metadata key="name" value="${escapeXml(r.name)}"/>`,
        `      <metadata key="extruder" value="${r.slot}"/>`,
        '    </part>',
      );
    });
    out.push('  </object>');
  });
  out.push('</config>', '');
  return out.join('\n');
}

const CONTENT_TYPES = `<?xml version="1.0" encoding="UTF-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
 <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
 <Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/>
</Types>
`;

const RELS = `<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
 <Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/>
</Relationships>
`;

/** Archive 3MF complète. */
export async function buildThreeMf(input: ThreeMfInput): Promise<ArrayBuffer> {
  if (!input.parts.length || input.parts.some((p) => !p.regions.length)) throw new Error('Rien à exporter : la scène est vide.');
  const zip = new JSZip();
  zip.file('[Content_Types].xml', CONTENT_TYPES);
  zip.file('_rels/.rels', RELS);
  zip.file('3D/3dmodel.model', modelXml(input));
  zip.file('Metadata/model_settings.config', modelSettingsXml(input));
  return zip.generateAsync({ type: 'arraybuffer', compression: 'DEFLATE', compressionOptions: { level: 6 } });
}
