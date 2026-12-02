import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { parseScene } from '../../shared/scene';
import { getNodeEngine } from '../geometry/nodeEngine';
import { colorExportParts } from './exporter';
import { DEFAULT_AMS_SLOTS } from './filaments';
import { buildThreeMf, escapeXml, modelSettingsXml, modelXml, type ThreeMfPart } from './threemf';

const BED: [number, number, number] = [256, 256, 260];

function scene(parts: unknown[]) {
  return parseScene({ version: 1, name: 'Plaque & Co', printer: { id: 'bambu-x2d', bed: BED }, parts });
}

const plaque = {
  id: 'p1',
  name: 'Plaque',
  colorMode: 'objects',
  objects: [
    { id: 'plaque', kind: 'box', params: { size: [60, 20, 3] } },
    { id: 'relief', kind: 'box', filament: 2, transform: { position: [0, 0, 2.5] }, params: { size: [20, 6, 2] } },
  ],
};
const socle = { id: 'p2', name: 'Socle <rond>', colorChanges: [2], objects: [{ id: 'c', kind: 'cylinder', params: { radius: 10, height: 4 } }] };

async function threeMfParts(parts: unknown[]): Promise<ThreeMfPart[]> {
  const engine = await getNodeEngine();
  const s = scene(parts);
  const ams = { enabled: true, slots: DEFAULT_AMS_SLOTS.map((x) => ({ ...x })) };
  const out: ThreeMfPart[] = [];
  for (const { part, split } of colorExportParts(s, ams)) {
    const regions = await engine.exportColorRegions(part, split);
    out.push({ name: part.name, regions: regions.map((r) => ({ name: `${part.name} ${r.filament}`, slot: r.filament, color: ams.slots[r.filament - 1].color, ...r })) });
  }
  return out;
}

describe('export 3MF multicolore (Bambu Studio)', () => {
  it('une pièce par élément + une pièce par hauteur : parties, emplacements et placement', async () => {
    const parts = await threeMfParts([plaque, socle]);
    // plaque : blanc (1) + rouge (2) ; socle : 2 tranches, couleurs alternées des bobines (1 puis 2)
    expect(parts.map((p) => p.regions.map((r) => r.slot))).toEqual([
      [1, 2],
      [1, 2],
    ]);
    const input = { title: 'Plaque & Co', parts, bed: BED };
    const model = modelXml(input);
    const settings = modelSettingsXml(input);

    // ids : basematerials 1, parties 2 et 3, objet 4 ; parties 5 et 6, objet 7
    expect(model).toContain('<component objectid="2"/>');
    expect(model).toContain('<object id="4" type="model" name="Plaque">');
    expect(model).toContain('<object id="7" type="model" name="Socle &lt;rond&gt;">');
    expect(settings).toMatch(/<object id="4">[\s\S]*<part id="3" subtype="normal_part">\s*<metadata key="name" value="Plaque 2"\/>\s*<metadata key="extruder" value="2"\/>/);
    expect(settings).toMatch(/<object id="7">[\s\S]*<part id="6" subtype="normal_part">[\s\S]*value="2"/);
    expect(model).toContain('<base name="Filament 2" displaycolor="#D7263DFF"/>');
    expect(model).toContain('<metadata name="Title">Plaque &amp; Co</metadata>');

    // les deux pièces côte à côte, centrées sur le plateau, posées à z = 0 : 60 + 10 + 20 = 90 mm
    const items = [...model.matchAll(/<item objectid="(\d+)" transform="1 0 0 0 1 0 0 0 1 ([-\d.]+) ([-\d.]+) ([-\d.]+)"/g)];
    expect(items.map((m) => m[1])).toEqual(['4', '7']);
    expect(Number(items[0][2]) - 30).toBeCloseTo(128 - 45, 3); // bord gauche de la plaque
    expect(Number(items[0][3])).toBeCloseTo(128, 3);
    expect(Number(items[0][4])).toBeCloseTo(0, 3);

    // tous les sommets et triangles écrits
    const verts = parts.reduce((n, p) => n + p.regions.reduce((m, r) => m + r.vertices.length / 3, 0), 0);
    expect(model.match(/<vertex /g)?.length).toBe(verts);
  });

  it('archive : fichiers attendus par Bambu Studio', async () => {
    const parts = await threeMfParts([plaque]);
    const data = await buildThreeMf({ title: 'Plaque', parts, bed: BED });
    const zip = await JSZip.loadAsync(data);
    expect(Object.keys(zip.files).filter((f) => !zip.files[f].dir).sort()).toEqual([
      '3D/3dmodel.model',
      'Metadata/model_settings.config',
      '[Content_Types].xml',
      '_rels/.rels',
    ]);
    expect(await zip.file('_rels/.rels')!.async('string')).toContain('Target="/3D/3dmodel.model"');
  });

  it('caractères spéciaux échappés', () => {
    expect(escapeXml(`Léa & "Max" <3 l'été`)).toBe('Léa &amp; &quot;Max&quot; &lt;3 l&apos;été');
  });
});
