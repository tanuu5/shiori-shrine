// 小さな行列の計算。3×3 は長さ 9 の配列（行ごと）、点は長さ 3 の配列。角度は度。
// もとは 3Dキャラの シオリ/src/pose.py（同じ名前・同じ決まり）。
export const D2R = Math.PI / 180;
export const EYE = [1, 0, 0, 0, 1, 0, 0, 0, 1];
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scale = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
export const lerp3 = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = (a) => Math.hypot(a[0], a[1], a[2]);
export const unit = (a) => scale(a, 1 / Math.max(len(a), 1e-12));
/** a から、単位ベクトル d の向きの成分を抜く */
export const square = (a, d) => { const k = dot(a, d); return [a[0] - d[0] * k, a[1] - d[1] * k, a[2] - d[2] * k]; };
export const clamp = (v, a, b) => Math.min(Math.max(v, a), b);
export const ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const smoother = (t) => { t = clamp(t, 0, 1); return t * t * t * (t * (6 * t - 15) + 10); };

export function mul(A, B) {
  const o = new Array(9);
  for (let i = 0; i < 9; i += 3) {
    const a = A[i], b = A[i + 1], c = A[i + 2];
    o[i] = a * B[0] + b * B[3] + c * B[6];
    o[i + 1] = a * B[1] + b * B[4] + c * B[7];
    o[i + 2] = a * B[2] + b * B[5] + c * B[8];
  }
  return o;
}
export const mulV = (A, v) => [A[0] * v[0] + A[1] * v[1] + A[2] * v[2], A[3] * v[0] + A[4] * v[1] + A[5] * v[2], A[6] * v[0] + A[7] * v[1] + A[8] * v[2]];
export const T = (A) => [A[0], A[3], A[6], A[1], A[4], A[7], A[2], A[5], A[8]];
/** 3 本の列から */
export const columns = (a, b, c) => [a[0], b[0], c[0], a[1], b[1], c[1], a[2], b[2], c[2]];
export const column = (A, k) => [A[k], A[k + 3], A[k + 6]];

export function rot(axis, deg) {
  const [x, y, z] = unit(axis), c = Math.cos(deg * D2R), s = Math.sin(deg * D2R), t = 1 - c;
  return [c + x * x * t, x * y * t - z * s, x * z * t + y * s, y * x * t + z * s, c + y * y * t, y * z * t - x * s, z * x * t - y * s, z * y * t + x * s, c + z * z * t];
}
export const rotX = (d) => { const c = Math.cos(d * D2R), s = Math.sin(d * D2R); return [1, 0, 0, 0, c, -s, 0, s, c]; };
export const rotY = (d) => { const c = Math.cos(d * D2R), s = Math.sin(d * D2R); return [c, 0, s, 0, 1, 0, -s, 0, c]; };
export const rotZ = (d) => { const c = Math.cos(d * D2R), s = Math.sin(d * D2R); return [c, -s, 0, s, c, 0, 0, 0, 1]; };
/** 横に傾け、前へ曲げ、向きを変える */
export const euler = (pitch = 0, yaw = 0, roll = 0) => mul(rotZ(yaw), mul(rotX(pitch), rotY(roll)));

/** 列が u、u に直角にした n、その 2 つに直角な向き */
export function frame(u, n) {
  u = unit(u);
  n = unit(square(n, u));
  return columns(u, n, cross(u, n));
}
/** 向き a を b へ移す、いちばん小さな回転 */
export function between(a, b) {
  a = unit(a); b = unit(b);
  const v = cross(a, b), c = dot(a, b);
  if (c < -0.9999) {
    const q = unit(cross(a, Math.abs(a[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0]));
    return [2 * q[0] * q[0] - 1, 2 * q[0] * q[1], 2 * q[0] * q[2], 2 * q[1] * q[0], 2 * q[1] * q[1] - 1, 2 * q[1] * q[2], 2 * q[2] * q[0], 2 * q[2] * q[1], 2 * q[2] * q[2] - 1];
  }
  const k = 1 / (1 + c), [x, y, z] = v;
  return [1 - (y * y + z * z) * k, -z + x * y * k, y + x * z * k, z + x * y * k, 1 - (x * x + z * z) * k, -x + y * z * k, -y + x * z * k, x + y * z * k, 1 - (x * x + y * y) * k];
}
/** R が軸のまわりに回っている角度 */
export function twistAbout(R, axis) {
  const a = unit(axis), q0 = Math.sqrt(Math.max(1 + R[0] + R[4] + R[8], 1e-12)) / 2;
  const w = [R[7] - R[5], R[2] - R[6], R[3] - R[1]], v = q0 > 1e-4 ? scale(w, 1 / (4 * q0)) : a;
  return 2 * Math.atan2(dot(v, a), q0) / D2R;
}
export function slerp(A, B, k) {
  const R = mul(B, T(A)), a = Math.acos(clamp((R[0] + R[4] + R[8] - 1) / 2, -1, 1)) / D2R;
  if (a < 1e-3) return A;
  let x = [R[7] - R[5], R[2] - R[6], R[3] - R[1]];
  if (len(x) < 1e-6) x = [0, 0, 1];
  return mul(rot(x, a * k), A);
}
