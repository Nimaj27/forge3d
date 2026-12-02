import { describe, expect, it } from 'vitest';
import { parseScene } from '../../shared/scene';
import { colorChecks } from '../editor/colorChecks';
import type { PartEvaluation } from '../geometry/types';
import { colorSplit, DEFAULT_AMS_SLOTS, filamentGrams, MAX_SLOTS, nearestSlot, sanitizeSlots } from './filaments';
import { PRINTERS } from './printers';

const slots = DEFAULT_AMS_SLOTS.map((s) => ({ ...s }));
const ams = { enabled: true, slots };
const x2d = PRINTERS.find((p) => p.id === 'bambu-x2d')!;

function scene(part: Record<string, unknown>) {
  return parseScene({ version: 1, printer: { id: 'bambu-x2d', bed: x2d.bed }, parts: [{ id: 'p', name: 'Plaque', objects: [{ id: 'a', kind: 'box', params: {} }], ...part }] });
}

function evaluation(width: number): Record<string, PartEvaluation> {
  const b = { min: [0, 0, 0] as [number, number, number], max: [width, 20, 5] as [number, number, number] };
  return { p: { partId: 'p', hash: 'h', status: 'ok', mesh: null, bounds: b, printBounds: b, printMatrix: [], volume: 1, triangleCount: 1, warnings: [], durationMs: 0 } };
}

describe('filaments du module multicolore', () => {
  it('X2D : volume de la fiche technique, plus étroit avec les deux buses', () => {
    expect(x2d.bed).toEqual([256, 256, 260]);
    expect(x2d.dualNozzleBed).toEqual([235.5, 256, 256]);
  });

  it('emplacement le plus proche d’une couleur', () => {
    expect(nearestSlot(slots, '#D7263D')).toBe(2);
    expect(nearestSlot(slots, '#d4a72c')).toBe(4);
    expect(nearestSlot(slots, '#C0392B')).toBe(2); // rouge voisin
    expect(nearestSlot(slots, '#000000')).toBe(3);
  });

  it('réglages mémorisés nettoyés', () => {
    expect(sanitizeSlots(undefined)).toHaveLength(4);
    const clean = sanitizeSlots([{ color: 'rouge', name: '', material: 'BOIS' as never }]);
    expect(clean[0]).toEqual({ color: '#F2F2EE', name: 'Filament 1', material: 'PLA' });
    expect(sanitizeSlots(Array.from({ length: 30 }, () => ({ color: '#123456', name: 'x', material: 'PETG' as const })))).toHaveLength(MAX_SLOTS);
  });

  it('poids de filament', () => {
    expect(filamentGrams(10_000, 'PLA')).toBeCloseTo(12.4, 6);
    expect(filamentGrams(10_000, 'PETG')).toBeCloseTo(12.7, 6);
  });

  it('découpage : rien sans AMS, par élément, ou par hauteur avec un emplacement par tranche', () => {
    expect(colorSplit(scene({ colorMode: 'objects' }), scene({ colorMode: 'objects' }).parts[0], { ...ams, enabled: false })).toBeUndefined();
    const byObject = scene({ colorMode: 'objects' });
    expect(colorSplit(byObject, byObject.parts[0], ams)).toEqual({ mode: 'objects' });
    const plain = scene({});
    expect(colorSplit(plain, plain.parts[0], ams)).toBeUndefined();
    // changement à 4 mm (calé sur la couche suivante : 4,2) ; couleurs alternées des bobines
    const height = scene({ colorChanges: [4] });
    expect(colorSplit(height, height.parts[0], ams)).toEqual({ mode: 'height', breaks: [4], slots: [1, 2] });
    // couleurs choisies avant l'AMS : emplacement le plus proche
    const chosen = scene({ colorChanges: [4], colors: ['#9A9DA2', '#D6A838'] });
    expect(colorSplit(chosen, chosen.parts[0], ams)).toMatchObject({ slots: [1, 4] });
  });
});

describe('vérifications multicolores', () => {
  it('emplacement absent de l’AMS : erreur', () => {
    const s = scene({ colorMode: 'objects', objects: [{ id: 'a', kind: 'box', params: {}, filament: 6 }] });
    const checks = colorChecks(s, ams, x2d, evaluation(100), {});
    expect(checks[0]).toEqual({ level: 'error', message: 'Emplacement 6 utilisé, mais l’AMS n’en a que 4' });
  });

  it('deux buses de la X2D : largeur limitée à 235,5 mm', () => {
    const s = scene({ colorMode: 'objects', objects: [{ id: 'a', kind: 'box', params: {} }, { id: 'b', kind: 'box', params: {}, filament: 2 }] });
    const narrow = colorChecks(s, ams, x2d, evaluation(150), {});
    expect(narrow.map((c) => c.level)).toEqual(['ok', 'ok']);
    expect(narrow[0].message).toBe('2 couleurs, toutes dans l’AMS (emplacements 1 et 2)');
    const wide = colorChecks(s, ams, x2d, evaluation(240), {});
    expect(wide[1].level).toBe('warn');
    expect(wide[1].message).toContain('plus large que 235,5');
  });

  it('sans AMS : aucune vérification ajoutée', () => {
    expect(colorChecks(scene({}), { ...ams, enabled: false }, x2d, evaluation(100), {})).toEqual([]);
  });
});
