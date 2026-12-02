import { describe, expect, it } from 'vitest';
import type { Vec3 } from '../../shared/scene';
import { alignToDown, eulerXYZ, matrixXYZ, type Mat3 } from './rotation';

const apply = (r: Mat3, v: Vec3): Vec3 => [r[0] * v[0] + r[1] * v[1] + r[2] * v[2], r[3] * v[0] + r[4] * v[1] + r[5] * v[2], r[6] * v[0] + r[7] * v[1] + r[8] * v[2]];

describe('rotations de « Poser sur une face »', () => {
  it('la normale choisie est amenée vers le bas', () => {
    for (const n of [[1, 0, 0], [0, 1, 0], [0, 0, 1], [0, 0, -1], [0.3, -0.5, 0.81], [-1, -1, 0.2]] as Vec3[]) {
      const len = Math.hypot(...n);
      const down = apply(alignToDown(n), n.map((x) => x / len) as Vec3);
      expect(down[0]).toBeCloseTo(0, 9);
      expect(down[1]).toBeCloseTo(0, 9);
      expect(down[2]).toBeCloseTo(-1, 9);
    }
  });

  it('angles d’Euler de la Scène : aller-retour exact', () => {
    for (const angles of [[0, 0, 0], [30, 0, 0], [0, 45, 0], [10, 20, 30], [-75, 60, 120], [170, -30, -45]] as Vec3[]) {
      const r = matrixXYZ(angles);
      const back = matrixXYZ(eulerXYZ(r));
      for (let i = 0; i < 9; i++) expect(back[i]).toBeCloseTo(r[i], 6);
    }
  });
});
