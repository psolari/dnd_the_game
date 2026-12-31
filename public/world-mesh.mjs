const TAU = Math.PI * 2;

export const mix = (first, second, percent) => first + (second - first) * percent;

export function shade(color, factor) {
  return [color[0] * factor, color[1] * factor, color[2] * factor, color[3] ?? 1];
}

export function color(value, fallback = [0.60, 0.40, 0.84]) {
  if (typeof value === 'string' && /^#[\da-f]{6}$/i.test(value)) {
    return [1, 3, 5].map(index => Number.parseInt(value.slice(index, index + 2), 16) / 255);
  }
  return fallback;
}

function normal(a, b, c) {
  const ux = b[0] - a[0];
  const uy = b[1] - a[1];
  const uz = b[2] - a[2];
  const vx = c[0] - a[0];
  const vy = c[1] - a[1];
  const vz = c[2] - a[2];
  const x = uy * vz - uz * vy;
  const y = uz * vx - ux * vz;
  const z = ux * vy - uy * vx;
  const length = Math.hypot(x, y, z) || 1;
  return [x / length, y / length, z / length];
}

export class Mesh {
  values = [];

  triangle(a, b, c, tint, tintB = tint, tintC = tint) {
    const direction = normal(a, b, c);
    this.values.push(...a, ...direction, tint[0], tint[1], tint[2], tint[3] ?? 1,
      ...b, ...direction, tintB[0], tintB[1], tintB[2], tintB[3] ?? 1,
      ...c, ...direction, tintC[0], tintC[1], tintC[2], tintC[3] ?? 1);
  }

  fadeTriangle(center, a, b, tint) {
    const direction = normal(center, a, b);
    const [red, green, blue, alpha] = tint;
    this.values.push(...center, ...direction, red, green, blue, alpha,
      ...a, ...direction, red, green, blue, 0, ...b, ...direction, red, green, blue, 0);
  }

  quad(a, b, c, d, tint, tintB = tint, tintC = tint, tintD = tint) {
    this.triangle(a, b, c, tint, tintB, tintC);
    this.triangle(a, c, d, tint, tintC, tintD);
  }

  box(x, y, z, width, height, depth, tint, yaw = 0, transform) {
    const cosine = Math.cos(yaw);
    const sine = Math.sin(yaw);
    const point = (px, py, pz) => {
      const vertex = [x + px * cosine - pz * sine, y + py, z + px * sine + pz * cosine];
      return transform ? transform(...vertex) : vertex;
    };
    const a = point(-width / 2, 0, -depth / 2);
    const b = point(width / 2, 0, -depth / 2);
    const c = point(width / 2, 0, depth / 2);
    const d = point(-width / 2, 0, depth / 2);
    const e = point(-width / 2, height, -depth / 2);
    const f = point(width / 2, height, -depth / 2);
    const g = point(width / 2, height, depth / 2);
    const h = point(-width / 2, height, depth / 2);
    this.quad(e, h, g, f, tint);
    this.quad(a, e, f, b, tint);
    this.quad(b, f, g, c, tint);
    this.quad(c, g, h, d, tint);
    this.quad(d, h, e, a, tint);
  }

  pillar(x, y, z, lower, upper, height, tint, sides = 6, yaw = 0, ratio = 1, transform) {
    const point = (index, radius, level) => {
      const angle = index * TAU / sides + yaw;
      const vertex = [x + Math.cos(angle) * radius, y + level, z + Math.sin(angle) * radius * ratio];
      return transform ? transform(...vertex) : vertex;
    };
    const top = transform ? transform(x, y + height, z) : [x, y + height, z];
    for (let index = 0; index < sides; index++) {
      const a = point(index, lower, 0);
      const b = point(index + 1, lower, 0);
      const c = point(index + 1, upper, height);
      const d = point(index, upper, height);
      const facet = shade(tint, index % 2 ? 0.95 : 1.04);
      this.quad(a, d, c, b, facet);
      if (upper > 0) this.triangle(top, c, d, facet);
    }
  }

  ring(x, y, z, radius, width, tint, count = 24, ratio = 1) {
    for (let index = 0; index < count; index++) {
      const angle = index * TAU / count;
      const next = (index + 1) * TAU / count;
      const point = (angle, distance) => [
        x + Math.cos(angle) * distance,
        y,
        z + Math.sin(angle) * distance * ratio,
      ];
      this.quad(point(angle, radius), point(angle, radius - width), point(next, radius - width), point(next, radius), tint);
    }
  }

  beam(start, end, radius, tint, sides = 4, transform) {
    const direction = normalize(end.map((value, index) => value - start[index]));
    const axis = Math.abs(direction[1]) < 0.97 ? [0, 1, 0] : [1, 0, 0];
    const right = normalize(cross(direction, axis));
    const up = cross(direction, right);
    const point = (base, index) => {
      const angle = index * TAU / sides;
      const vertex = base.map((value, i) => value + radius * (right[i] * Math.cos(angle) + up[i] * Math.sin(angle)));
      return transform ? transform(...vertex) : vertex;
    };
    for (let index = 0; index < sides; index++) {
      const a = point(start, index);
      const b = point(start, index + 1);
      const c = point(end, index + 1);
      const d = point(end, index);
      this.quad(a, b, c, d, tint);
    }
  }
}

export const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];

export function normalize(values) {
  const length = Math.hypot(...values) || 1;
  return values.map(value => value / length);
}

export function matrixProduct(a, b) {
  const result = new Float32Array(16);
  for (let column = 0; column < 4; column++) {
    for (let row = 0; row < 4; row++) {
      for (let i = 0; i < 4; i++) {
        result[column * 4 + row] += a[i * 4 + row] * b[column * 4 + i];
      }
    }
  }
  return result;
}

export function cameraMatrix(eye, target, aspect, { perspective = true, height = 14, roll = 0 } = {}) {
  const forward = normalize(target.map((value, index) => value - eye[index]));
  const horizontal = normalize(cross(forward, [0, 1, 0]));
  const vertical = cross(horizontal, forward);
  const cosine = Math.cos(roll);
  const sine = Math.sin(roll);
  const right = horizontal.map((value, axis) => value * cosine + vertical[axis] * sine);
  const up = cross(right, forward);
  const dot = axis => -axis.reduce((total, value, index) => total + value * eye[index], 0);
  const view = [
    right[0], up[0], -forward[0], 0,
    right[1], up[1], -forward[1], 0,
    right[2], up[2], -forward[2], 0,
    dot(right), dot(up), -dot(forward), 1,
  ];
  const near = 0.085;
  const far = 150;
  const fov = Math.PI / 3.25;
  const slope = Math.tan(fov / 2);
  const projection = perspective
    ? [1 / (slope * aspect), 0, 0, 0, 0, 1 / slope, 0, 0,
      0, 0, (far + near) / (near - far), -1, 0, 0, 2 * far * near / (near - far), 0]
    : [2 / (aspect * height), 0, 0, 0, 0, 2 / height, 0, 0,
      0, 0, 2 / (near - far), 0, 0, 0, (far + near) / (near - far), 1];
  return { eye, forward, right, up, aspect, slope, height, perspective, matrix: matrixProduct(projection, view) };
}

export function project(camera, point, width, height) {
  const { matrix } = camera;
  const [x, y, z] = point;
  const w = matrix[3] * x + matrix[7] * y + matrix[11] * z + matrix[15];
  if (w <= 0) return null;
  const screenX = (matrix[0] * x + matrix[4] * y + matrix[8] * z + matrix[12]) / w;
  const screenY = (matrix[1] * x + matrix[5] * y + matrix[9] * z + matrix[13]) / w;
  const depth = (matrix[2] * x + matrix[6] * y + matrix[10] * z + matrix[14]) / w;
  if (depth > 1 || depth < -1) return null;
  return { x: (screenX + 1) * width / 2, y: (1 - screenY) * height / 2, depth };
}

export function groundAt(camera, x, y, width, height, floor = 0) {
  const nx = 2 * x / width - 1;
  const ny = 1 - 2 * y / height;
  const { forward, right, up, eye, aspect, slope } = camera;
  const direction = camera.perspective
    ? forward.map((value, i) => value + right[i] * nx * aspect * slope + up[i] * ny * slope)
    : forward;
  const origin = camera.perspective
    ? eye
    : eye.map((value, i) => value + right[i] * nx * aspect * camera.height / 2 + up[i] * ny * camera.height / 2);
  if (direction[1] >= -0.0001) return null;
  const length = (floor - origin[1]) / direction[1];
  if (length < 0) return null;
  return { x: Math.floor(origin[0] + direction[0] * length), y: Math.floor(origin[2] + direction[2] * length) };
}
