/**
 * Rotations de « Poser sur une face » : matrice qui amène une normale vers le bas (−Z), puis angles
 * d'Euler dans la convention de la Scène (degrés ; rotation autour de X, puis Y, puis Z, axes fixes :
 * R = Rz · Ry · Rx, comme `Manifold.rotate`).
 */
import type { Vec3 } from '../../shared/scene';

export type Mat3 = [number, number, number, number, number, number, number, number, number]; // lignes

/** Rotation (Rodrigues) qui amène le vecteur unitaire `n` sur (0, 0, −1). */
export function alignToDown(n: Vec3): Mat3 {
  const len = Math.hypot(n[0], n[1], n[2]) || 1;
  const [x, y, z] = [n[0] / len, n[1] / len, n[2] / len];
  const c = -z; // cos = n · (0, 0, −1)
  if (c > 1 - 1e-9) return [1, 0, 0, 0, 1, 0, 0, 0, 1];
  if (c < -1 + 1e-9) return [1, 0, 0, 0, -1, 0, 0, 0, -1]; // demi-tour autour de X
  // axe = n × (0, 0, −1) = (−y, x, 0), normalisé
  let ax = -y;
  let ay = x;
  const al = Math.hypot(ax, ay);
  ax /= al;
  ay /= al;
  const s = Math.sqrt(1 - c * c);
  const t = 1 - c;
  return [t * ax * ax + c, t * ax * ay, s * ay, t * ax * ay, t * ay * ay + c, -s * ax, -s * ay, s * ax, c];
}

/** Angles (degrés) tels que R = Rz(γ) · Ry(β) · Rx(α). */
export function eulerXYZ(r: Mat3): Vec3 {
  const deg = (v: number) => Math.round(((v * 180) / Math.PI) * 1e4) / 1e4 || 0;
  const sy = Math.max(-1, Math.min(1, -r[6]));
  const beta = Math.asin(sy);
  if (Math.abs(Math.cos(beta)) > 1e-6) return [deg(Math.atan2(r[7], r[8])), deg(beta), deg(Math.atan2(r[3], r[0]))];
  return [deg(Math.atan2(-r[5], r[4])), deg(beta), 0];
}

/** Matrice de rotation des angles de la Scène. */
export function matrixXYZ([ax, ay, az]: Vec3): Mat3 {
  const [a, b, g] = [ax, ay, az].map((v) => (v * Math.PI) / 180);
  const [ca, sa, cb, sb, cg, sg] = [Math.cos(a), Math.sin(a), Math.cos(b), Math.sin(b), Math.cos(g), Math.sin(g)];
  return [cg * cb, cg * sb * sa - sg * ca, cg * sb * ca + sg * sa, sg * cb, sg * sb * sa + cg * ca, sg * sb * ca - cg * sa, -sb, cb * sa, cb * ca];
}
