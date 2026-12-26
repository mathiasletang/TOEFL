/**
 * Procedural silver knot of the Today cover: an elliptical tube swept along a trefoil, drawn with a
 * small software rasterizer on a 2D canvas. No image and no WebGL; the mesh and the reflection map
 * are computed once and shared by every canvas.
 */
type V3 = [number, number, number];

const TAU = Math.PI * 2;
const { sin, cos } = Math;
const RINGS = 204;
const SIDES = 48;
const COUNT = RINGS * SIDES;
/** Per vertex: position (3), normal (3), baked occlusion, position around the tube (0–1). */
const MESH_STRIDE = 8;
/** Per projected vertex: x, y, z, reflection u, reflection v, occlusion, position around the tube. */
const STRIDE = 7;

const unit = ([x, y, z]: V3): V3 => {
  const n = Math.hypot(x, y, z);
  return [x / n, y / n, z / n];
};
const cross = ([x, y, z]: V3, [a, b, c]: V3): V3 => [y * c - z * b, z * a - x * c, x * b - y * a];
const knot = (t: number): V3 => [(2 + 0.94 * cos(3 * t)) * cos(2 * t), (2 + 0.94 * cos(3 * t)) * sin(2 * t), 1.08 * sin(3 * t)];

let mesh: Float32Array | null = null;
function knotMesh(): Float32Array {
  if (mesh) return mesh;
  const samples = Array.from({ length: 64 }, (_, i) => knot((TAU * i) / 64));
  const out = new Float32Array(COUNT * MESH_STRIDE);
  for (let i = 0; i < RINGS; i++) {
    const t = (TAU * i) / RINGS;
    const p = knot(t);
    const a = knot(t + 0.001);
    const b = knot(t - 0.001);
    const T = unit([a[0] - b[0], a[1] - b[1], a[2] - b[2]]);
    const U = unit(cross(T, [0, 0, 1]));
    const V = cross(T, U);
    const r = 0.689 + 0.065 * cos(t * 3 - 0.4);
    for (let j = 0; j < SIDES; j++) {
      const angle = (TAU * j) / SIDES;
      const ca = cos(angle);
      const sa = sin(angle);
      const nx = U[0] * ca + V[0] * sa;
      const ny = U[1] * ca + V[1] * sa;
      const nz = U[2] * ca + V[2] * sa;
      const x = p[0] + r * nx;
      const y = p[1] + r * ny;
      const z = p[2] + r * nz;
      // Soft occlusion: how much of the knot faces this point.
      let shade = 0;
      for (const q of samples) {
        const dx = q[0] - x;
        const dy = q[1] - y;
        const dz = q[2] - z;
        const l = dx * dx + dy * dy + dz * dz;
        shade += Math.max(0, dx * nx + dy * ny + dz * nz) / (l * l + 0.025);
      }
      out.set([x, y, z, nx, ny, nz, 0.23 + 0.77 * Math.exp(-shade * 0.39), j / SIDES], (i * SIDES + j) * MESH_STRIDE);
    }
  }
  return (mesh = out);
}

/** Studio reflection map, sampled by surface normal so the highlights stay in place while the knot turns. */
let map: Float32Array | null = null;
function silver(): Float32Array {
  if (map) return map;
  const out = new Float32Array(512 * 512);
  const light = (v: number, w: number) => Math.exp((-v * v) / (w * w));
  for (let i = 0; i < out.length; i++) {
    const x = ((i % 512) - 256) / 255;
    const y = ((i >> 9) - 256) / 255;
    const z = Math.sqrt(Math.max(0, 1 - x * x - y * y));
    const u = 2 * x * z;
    const v = 2 * y * z;
    const h = 2 * z * z - 1;
    let a = 0.095 + 0.115 * (y + 1) + 0.06 * u + 0.08 * h;
    a += 0.61 * light(v - 0.48 + u * 0.44 + 0.26 * h, 0.46);
    a += 0.48 * light(v - 0.42 + u * 0.44 + 0.26 * h, 0.11);
    a += 0.34 * light(v - 0.83 - u * 0.19, 0.22);
    a += 0.43 * light(v + 0.7 - u * 0.35, 0.27) + 0.56 * light(v + 0.73 - u * 0.35, 0.055);
    a += 0.5 * light(u - 0.76 + 0.13 * h, 0.145) + 0.26 * light(u + 0.87 - 0.18 * v, 0.16);
    a *= 1 - 0.84 * light(v + 0.18 + u * 0.39 - h * 0.15, 0.22);
    a *= 1 - 0.82 * light(u + 0.64 + 0.25 * v, 0.08);
    a += 0.6 * light(z, 0.18);
    out[i] = Math.min(1.13, a);
  }
  return (map = out);
}

export type RenderKnot = (yaw: number, pitch: number, roll: number) => void;

export function createKnot(canvas: HTMLCanvasElement): RenderKnot {
  const ctx = canvas.getContext("2d", { alpha: true });
  if (!ctx) return () => {};
  const vertices = knotMesh();
  const mat = silver();
  const pts = new Float32Array(COUNT * STRIDE);
  let size = 0;
  let image: ImageData | null = null;
  let pixels = new Uint32Array(0);
  let depth = new Float32Array(0);

  /** Rasterizes a front-facing triangle with a depth test and interpolated reflection coordinates. */
  const tri = (a: number, b: number, c: number) => {
    const x = pts[a]!;
    const y = pts[a + 1]!;
    const bx = pts[b]! - x;
    const by = pts[b + 1]! - y;
    const cx = pts[c]! - x;
    const cy = pts[c + 1]! - y;
    const area = bx * cy - cx * by;
    if (area <= 0.0001) return;
    const L = Math.max(0, Math.ceil(x + Math.min(0, bx, cx)));
    const R = Math.min(size - 1, Math.floor(x + Math.max(0, bx, cx)));
    const T = Math.max(0, Math.ceil(y + Math.min(0, by, cy)));
    const B = Math.min(size - 1, Math.floor(y + Math.max(0, by, cy)));
    const za = pts[a + 2]!, zb = pts[b + 2]!, zc = pts[c + 2]!;
    const ua = pts[a + 3]!, ub = pts[b + 3]!, uc = pts[c + 3]!;
    const va = pts[a + 4]!, vb = pts[b + 4]!, vc = pts[c + 4]!;
    const oa = pts[a + 5]!, ob = pts[b + 5]!, oc = pts[c + 5]!;
    const ka = pts[a + 6]!, kb = pts[b + 6]!, kc = pts[c + 6]!;
    const wrap = Math.max(ka, kb, kc) - Math.min(ka, kb, kc) > 0.5;
    const ra = wrap && !ka ? 1 : ka;
    const rb = wrap && !kb ? 1 : kb;
    const rc = wrap && !kc ? 1 : kc;
    for (let j = T; j <= B; j++) {
      let f = ((L - x) * cy - (j - y) * cx) / area;
      let g = (bx * (j - y) - by * (L - x)) / area;
      for (let i = L; i <= R; i++, f += cy / area, g -= by / area) {
        const t = 1 - f - g;
        if (t < -0.00001 || f < -0.00001 || g < -0.00001) continue;
        const index = j * size + i;
        const z = t * za + f * zb + g * zc;
        if (z <= depth[index]!) continue;
        depth[index] = z;
        const u = (t * ua + f * ub + g * uc) | 0;
        const v = (t * va + f * vb + g * vc) | 0;
        const occlusion = t * oa + f * ob + g * oc;
        const band = (t * ra + f * rb + g * rc) * 52;
        const d = band - (band | 0);
        const ribs = 1 - 0.23 * Math.max(0, 1 - d * 3.4) + 0.065 * Math.max(0, 1 - Math.abs(d - 0.4) * 5);
        const gray = Math.min(255, 8 + 227 * mat[(v << 9) + u]! * occlusion * ribs) | 0;
        pixels[index] = 0xff000000 | (gray << 16) | (gray << 8) | gray;
      }
    }
  };

  return (yaw, pitch, roll) => {
    const target = Math.min(1100, Math.round(canvas.clientWidth * 1.85));
    if (!target) return;
    if (target !== size || !image) {
      canvas.width = canvas.height = size = target;
      image = ctx.createImageData(size, size);
      pixels = new Uint32Array(image.data.buffer);
      depth = new Float32Array(size * size);
    }
    pixels.fill(0);
    depth.fill(-10);
    const A = cos(yaw), B = sin(yaw), C = cos(pitch), D = sin(pitch), E = cos(roll), F = sin(roll);
    const a = E * A - F * D * B, b = -F * C, c = E * B + F * D * A;
    const d = F * A + E * D * B, e = E * C, f = F * B - E * D * A;
    const g = -C * B, h = D, j = C * A;
    const scale = size / 7.53;
    let minx = size, miny = size, maxx = 0, maxy = 0;
    for (let i = 0; i < COUNT; i++) {
      const k = i * STRIDE;
      const m = i * MESH_STRIDE;
      const x = vertices[m]!, y = vertices[m + 1]!, z = vertices[m + 2]!;
      const nx = vertices[m + 3]!, ny = vertices[m + 4]!, nz = vertices[m + 5]!;
      const X = scale * (a * x + b * y + c * z);
      const Y = -scale * (d * x + e * y + f * z);
      pts[k] = X;
      pts[k + 1] = Y;
      pts[k + 2] = g * x + h * y + j * z;
      pts[k + 3] = 256 + 254 * (a * nx + b * ny + c * nz);
      pts[k + 4] = 256 + 254 * (d * nx + e * ny + f * nz);
      pts[k + 5] = vertices[m + 6]!;
      pts[k + 6] = vertices[m + 7]!;
      minx = Math.min(minx, X);
      maxx = Math.max(maxx, X);
      miny = Math.min(miny, Y);
      maxy = Math.max(maxy, Y);
    }
    const ox = (size - minx - maxx) / 2;
    const oy = (size - miny - maxy) / 2;
    for (let k = 0; k < pts.length; k += STRIDE) {
      pts[k]! += ox;
      pts[k + 1]! += oy;
    }
    for (let i = 0; i < RINGS; i++) {
      const near = i * SIDES * STRIDE;
      const far = ((i + 1) % RINGS) * SIDES * STRIDE;
      for (let s = 0; s < SIDES; s++) {
        const l = s * STRIDE;
        const r = ((s + 1) % SIDES) * STRIDE;
        tri(near + l, far + l, near + r);
        tri(near + r, far + l, far + r);
      }
    }
    ctx.putImageData(image, 0, 0);
  };
}
