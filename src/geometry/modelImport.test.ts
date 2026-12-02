import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { parseScene } from '../../shared/scene';
import { buildThreeMf } from '../lib/threemf';
import { createBuilders } from './builders';
import { createEngine } from './engine';
import { meshToManifold } from './meshAsset';
import { toTriangleSoup } from './meshCheck';
import { finishImport, inspectModel } from './modelImport';
import { decodeImageNode, getNodeWasm, loadFontFromDisk } from './nodeEngine';
import { writeBinaryStl } from './stl';

async function cube(size: number) {
  const wasm = await getNodeWasm();
  const m = wasm.Manifold.cube([size, size, size], false).translate([5, 7, 3]);
  const mesh = m.getMesh();
  m.delete();
  return { wasm, vertices: new Float32Array(mesh.vertProperties), triangles: new Uint32Array(mesh.triVerts) };
}

function asciiStl(soup: Float32Array): string {
  const lines = ['solid cube'];
  for (let i = 0; i < soup.length; i += 9) {
    lines.push(' facet normal 0 0 0', '  outer loop');
    for (let k = 0; k < 9; k += 3) lines.push(`   vertex ${soup[i + k]} ${soup[i + k + 1]} ${soup[i + k + 2]}`);
    lines.push('  endloop', ' endfacet');
  }
  lines.push('endsolid cube');
  return lines.join('\n');
}

describe('import STL et 3MF', () => {
  it('STL binaire : un objet, recentré sur le centre de sa base, solide de 20 mm', async () => {
    const { wasm, vertices, triangles } = await cube(20);
    const stl = writeBinaryStl(toTriangleSoup(vertices, triangles, 3));
    const summary = await inspectModel(wasm, 'Mon cube.stl', stl);
    expect(summary.format).toBe('stl');
    expect(summary.objects).toHaveLength(1);
    expect(summary.objects[0].name).toBe('Mon cube');
    expect(summary.size.map((v) => Math.round(v))).toEqual([20, 20, 20]);
    expect(summary.repair).toEqual({ removed: 0, flipped: 0, holes: 0 });
    expect(summary.suggestions).toEqual([]);
    const [obj] = finishImport(summary.token, 1);
    expect(obj.origin.map((v) => Math.round(v))).toEqual([15, 17, 3]);
    const solid = meshToManifold(wasm, obj.parts[0]);
    const b = solid.boundingBox();
    expect([b.min[0], b.min[2], b.max[2]].map((v) => Math.round(v * 1000) / 1000)).toEqual([-10, 0, 20]);
    expect(solid.volume()).toBeCloseTo(8000, 2);
    solid.delete();
    expect(obj.parts[0].assetId).toMatch(/^[0-9a-f]{16}$/);
  });

  it('STL ASCII, trop petit (en cm ou en pouces) : échelles proposées, puis appliquées', async () => {
    const { wasm, vertices, triangles } = await cube(2);
    const text = asciiStl(toTriangleSoup(vertices, triangles, 3));
    const summary = await inspectModel(wasm, 'petit.stl', new TextEncoder().encode(text).buffer);
    expect(summary.suggestions.map((s) => s.factor)).toEqual([10, 25.4]);
    const [obj] = finishImport(summary.token, 25.4);
    expect(obj.size[0]).toBeCloseTo(50.8, 3);
  });

  it('réparation : face retournée et trou bouché', async () => {
    const { wasm, vertices, triangles } = await cube(20);
    const t = Array.from(triangles);
    // retourne le premier triangle et retire le deuxième (trou)
    [t[1], t[2]] = [t[2], t[1]];
    t.splice(3, 3);
    const stl = writeBinaryStl(toTriangleSoup(vertices, new Uint32Array(t), 3));
    const summary = await inspectModel(wasm, 'abime.stl', stl);
    expect(summary.repair.holes).toBeGreaterThanOrEqual(1);
    expect(summary.repair.flipped).toBeGreaterThanOrEqual(1);
    const [obj] = finishImport(summary.token, 1);
    const solid = meshToManifold(wasm, obj.parts[0]);
    expect(solid.volume()).toBeCloseTo(8000, 0);
    solid.delete();
  });

  it('3MF exporté par Forge3D : parties, emplacements et couleurs repris', async () => {
    const { wasm, vertices, triangles } = await cube(20);
    const small = await cube(5);
    const data = await buildThreeMf({
      title: 'Test',
      bed: [256, 256, 260],
      parts: [
        {
          name: 'Plaque',
          regions: [
            { name: 'Plaque — Blanc', slot: 1, color: '#F2F2EE', vertices, triangles },
            { name: 'Plaque — Rouge', slot: 2, color: '#D7263D', vertices: small.vertices, triangles: small.triangles },
          ],
        },
      ],
    });
    const summary = await inspectModel(wasm, 'plaque.3mf', data);
    expect(summary.unitNote).toBe('millimètres (lues dans le fichier)');
    expect(summary.objects).toHaveLength(1);
    expect(summary.objects[0].name).toBe('Plaque');
    expect(summary.objects[0].parts).toEqual([
      { name: 'Plaque — Blanc', slot: 1, color: '#F2F2EE' },
      { name: 'Plaque — Rouge', slot: 2, color: '#D7263D' },
    ]);
  });

  it('3MF de Bambu Studio : composants dans un autre fichier, couleurs des réglages du projet', async () => {
    const { wasm, vertices, triangles } = await cube(10);
    const meshXml = (id: number) =>
      `<object id="${id}" type="model"><mesh><vertices>${Array.from({ length: vertices.length / 3 }, (_, i) => `<vertex x="${vertices[i * 3]}" y="${vertices[i * 3 + 1]}" z="${vertices[i * 3 + 2]}"/>`).join('')}</vertices><triangles>${Array.from({ length: triangles.length / 3 }, (_, i) => `<triangle v1="${triangles[i * 3]}" v2="${triangles[i * 3 + 1]}" v3="${triangles[i * 3 + 2]}"/>`).join('')}</triangles></mesh></object>`;
    const zip = new JSZip();
    zip.file('_rels/.rels', '<Relationships><Relationship Target="/3D/3dmodel.model" Id="rel0"/></Relationships>');
    zip.file(
      '3D/3dmodel.model',
      `<model unit="centimeter" xmlns:p="http://schemas.microsoft.com/3dmanufacturing/production/2015/06"><resources><object id="3" type="model"><components><component p:path="/3D/Objects/object_1.model" objectid="1"/><component p:path="/3D/Objects/object_1.model" objectid="2" transform="1 0 0 0 1 0 0 0 1 0 0 1"/></components></object></resources><build><item objectid="3" transform="1 0 0 0 1 0 0 0 1 10 10 0"/></build></model>`,
    );
    zip.file('3D/Objects/object_1.model', `<model unit="centimeter"><resources>${meshXml(1)}${meshXml(2)}</resources></model>`);
    zip.file(
      'Metadata/model_settings.config',
      `<config><object id="3"><metadata key="name" value="Tour &amp; chapeau"/><metadata key="extruder" value="1"/><part id="1" subtype="normal_part"><metadata key="name" value="Tour"/><metadata key="extruder" value="1"/></part><part id="2" subtype="normal_part"><metadata key="name" value="Chapeau"/><metadata key="extruder" value="3"/></part></object></config>`,
    );
    zip.file('Metadata/project_settings.config', JSON.stringify({ filament_colour: ['#FFFFFF', '#00AE42', '#2E86DE'] }));
    const summary = await inspectModel(wasm, 'tour.3mf', await zip.generateAsync({ type: 'arraybuffer' }));
    expect(summary.unitNote).toBe('centimètres (lues dans le fichier)');
    expect(summary.objects[0].name).toBe('Tour & chapeau');
    expect(summary.objects[0].parts).toEqual([
      { name: 'Tour', slot: 1, color: '#FFFFFF' },
      { name: 'Chapeau', slot: 3, color: '#2E86DE' },
    ]);
    // cubes de 10 cm, le second décalé d'1 cm vers le haut : 100 × 100 × 110 mm
    expect(summary.size.map((v) => Math.round(v))).toEqual([100, 100, 110]);
  });

  it('fichier refusé : format inconnu ou illisible', async () => {
    const wasm = await getNodeWasm();
    await expect(inspectModel(wasm, 'image.png', new ArrayBuffer(10))).rejects.toThrow('Formats acceptés');
    await expect(inspectModel(wasm, 'faux.3mf', new ArrayBuffer(10))).rejects.toThrow('3MF valide');
    await expect(inspectModel(wasm, 'faux.stl', new TextEncoder().encode('bonjour').buffer)).rejects.toThrow('STL valide');
  });

  it('moteur : un maillage importé, percé d’un trou, devient un solide', async () => {
    const { wasm, vertices, triangles } = await cube(20);
    const stl = writeBinaryStl(toTriangleSoup(vertices, triangles, 3));
    const [obj] = finishImport((await inspectModel(wasm, 'cube.stl', stl)).token, 1);
    const builders = createBuilders({ loadFont: loadFontFromDisk, decodeImage: decodeImageNode });
    const engine = createEngine(wasm, builders);
    const part = parseScene({
      version: 1,
      printer: { id: 'bambu-x2d', bed: [256, 256, 260] },
      parts: [
        {
          id: 'p',
          name: 'Cube',
          objects: [
            { id: 'm', kind: 'mesh', params: { asset: obj.parts[0].assetId, source: 'cube.stl' }, transform: { position: [0, 0, 0], rotation: [0, 0, 0], scale: [2, 2, 2] } },
            { id: 't', kind: 'cylinder', mode: 'hole', transform: { position: [0, 0, -1] }, params: { radius: 5, height: 50 } },
          ],
        },
      ],
    }).parts[0];
    // le maillage arrive après la demande de calcul (projet en cours d'ouverture)
    const pending = engine.evaluatePart(part);
    builders.meshes.put(obj.parts[0].assetId, obj.parts[0]);
    const ev = await pending;
    expect(ev.status).toBe('ok');
    expect(ev.bounds?.max[2]).toBeCloseTo(40, 3);
    expect(ev.volume).toBeLessThan(40 ** 3);
    expect(ev.volume).toBeGreaterThan(40 ** 3 - Math.PI * 25 * 40 - 50);
  });

  it('« Poser sur une face » : un cube importé de travers retrouve une face à plat', async () => {
    const wasm = await getNodeWasm();
    const tilted = wasm.Manifold.cube([20, 20, 20], true).rotate([30, 0, 0]);
    const mesh = tilted.getMesh();
    tilted.delete();
    const stl = writeBinaryStl(toTriangleSoup(new Float32Array(mesh.vertProperties), new Uint32Array(mesh.triVerts), 3));
    const [obj] = finishImport((await inspectModel(wasm, 'penche.stl', stl)).token, 1);
    const builders = createBuilders({ loadFont: loadFontFromDisk, decodeImage: decodeImageNode });
    builders.meshes.put(obj.parts[0].assetId, obj.parts[0]);
    const engine = createEngine(wasm, builders);
    const object = parseScene({
      version: 1,
      printer: { id: 'bambu-x2d', bed: [256, 256, 260] },
      parts: [{ id: 'p', objects: [{ id: 'm', kind: 'mesh', params: { asset: obj.parts[0].assetId } }] }],
    }).parts[0].objects[0];
    const flat = await engine.layFlat(object);
    expect(flat).not.toBeNull();
    // une fois tourné, le cube a retrouvé sa hauteur de 20 mm et repose sur le plateau
    const part = parseScene({
      version: 1,
      printer: { id: 'bambu-x2d', bed: [256, 256, 260] },
      parts: [{ id: 'p', objects: [{ ...object, transform: { position: [0, 0, flat!.z], rotation: flat!.rotation } }] }],
    }).parts[0];
    const ev = await engine.evaluatePart(part);
    expect(ev.bounds!.max[2] - ev.bounds!.min[2]).toBeCloseTo(20, 3);
    expect(ev.bounds!.min[2]).toBeCloseTo(0, 3);
  });
});

describe('IA et modèles importés', () => {
  it('la scène envoyée à l’IA ne contient ni maillage ni ressource', async () => {
    const { sceneForAi } = await import('../../shared/scene');
    const scene = parseScene({
      version: 1,
      printer: { id: 'bambu-x2d', bed: [256, 256, 260] },
      parts: [
        {
          id: 'p',
          objects: [
            { id: 'm', kind: 'mesh', params: { asset: '0123456789abcdef' } },
            { id: 'g', kind: 'group', params: {}, children: [{ id: 'm2', kind: 'mesh', params: { asset: '0123456789abcdef' } }, { id: 'b', kind: 'box', params: {} }] },
          ],
        },
      ],
      assets: { meshes: { '0123456789abcdef': { name: 'x', vertices: 'AAAA', triangles: 'AAAA' } } },
    });
    const ai = sceneForAi(scene);
    expect(ai.assets).toBeUndefined();
    expect(JSON.stringify(ai)).not.toContain('"mesh"');
    expect(ai.parts[0].objects).toHaveLength(1);
  });
});
