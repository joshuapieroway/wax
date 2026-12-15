/**
 * Shape geometry for the Material 3 Expressive loading indicator.
 *
 * The seven silhouettes follow the sequence in
 * androidx.compose.material3.LoadingIndicatorDefaults: SoftBurst,
 * Cookie9Sided, Pentagon, Pill, Sunny, Cookie4Sided, Oval. Each outline is
 * built from the same vertex/rounding definitions as MaterialShapes and
 * resampled to a shared point count, so a morph is a plain point
 * interpolation.
 */

export type ShapePoint = [number, number];

interface Corner {
  x: number;
  y: number;
  /** Absolute corner radius, like CornerRounding(radius). */
  radius: number;
}

const ARC_STEPS = 14;
const SAMPLE_COUNT = 120;

const toRad = (degrees: number) => (degrees * Math.PI) / 180;

function rotate([x, y]: ShapePoint, degrees: number): ShapePoint {
  const a = toRad(degrees);
  return [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
}

function star(
  points: number,
  inner: number,
  rotation: number,
  radius: number,
): Corner[] {
  const corners: Corner[] = [];
  for (let i = 0; i < points; i++) {
    const outer = toRad(rotation + (360 / points) * i);
    const innerAngle = toRad(rotation + 180 / points + (360 / points) * i);
    corners.push({
      x: Math.cos(outer),
      y: Math.sin(outer),
      radius,
    });
    corners.push({
      x: Math.cos(innerAngle) * inner,
      y: Math.sin(innerAngle) * inner,
      radius,
    });
  }
  return corners;
}

function polygon(points: number, rotation: number, radius: number): Corner[] {
  const corners: Corner[] = [];
  for (let i = 0; i < points; i++) {
    const angle = toRad(rotation + (360 / points) * i);
    corners.push({ x: Math.cos(angle), y: Math.sin(angle), radius });
  }
  return corners;
}

function repeated(
  base: Corner[],
  repetitions: number,
): Corner[] {
  const corners: Corner[] = [];
  for (let rep = 0; rep < repetitions; rep++) {
    for (const point of base) {
      const [x, y] = rotate([point.x, point.y], (rep * 360) / repetitions);
      corners.push({ x, y, radius: point.radius });
    }
  }
  return corners;
}

/** Rounds each corner with a circular fillet, splitting shared edge space. */
function roundedOutline(corners: Corner[]): ShapePoint[] {
  const n = corners.length;
  const prevDir: ShapePoint[] = [];
  const nextDir: ShapePoint[] = [];
  const side: number[] = [];
  const roundCut: number[] = [];

  for (let i = 0; i < n; i++) {
    const c = corners[i];
    const p = corners[(i - 1 + n) % n];
    const q = corners[(i + 1) % n];
    const v1x = p.x - c.x;
    const v1y = p.y - c.y;
    const v2x = q.x - c.x;
    const v2y = q.y - c.y;
    const l1 = Math.hypot(v1x, v1y);
    const l2 = Math.hypot(v2x, v2y);
    const d1: ShapePoint = l1 > 0 ? [v1x / l1, v1y / l1] : [0, 0];
    const d2: ShapePoint = l2 > 0 ? [v2x / l2, v2y / l2] : [0, 0];
    const cos = Math.max(-1, Math.min(1, d1[0] * d2[0] + d1[1] * d2[1]));
    const sin = Math.sqrt(Math.max(0, 1 - cos * cos));
    prevDir.push(d1);
    nextDir.push(d2);
    side.push(l2);
    roundCut.push(sin > 1e-3 ? (c.radius * (cos + 1)) / sin : 0);
  }

  const ratio = (i: number, j: number) => {
    const needed = roundCut[i] + roundCut[j];
    return needed > 1e-9 ? Math.min(1, side[i] / needed) : 0;
  };

  const outline: ShapePoint[] = [];
  for (let i = 0; i < n; i++) {
    const c = corners[i];
    const prev = (i - 1 + n) % n;
    const next = (i + 1) % n;
    const cut = Math.min(
      roundCut[i] * ratio(prev, i),
      roundCut[i] * ratio(i, next),
    );
    if (cut <= 1e-6) {
      outline.push([c.x, c.y]);
      continue;
    }
    const d1 = prevDir[i];
    const d2 = nextDir[i];
    const t1: ShapePoint = [c.x + d1[0] * cut, c.y + d1[1] * cut];
    const t2: ShapePoint = [c.x + d2[0] * cut, c.y + d2[1] * cut];
    const angle = Math.acos(
      Math.max(-1, Math.min(1, d1[0] * d2[0] + d1[1] * d2[1])),
    );
    const r = cut * Math.tan(angle / 2);
    const bx = d1[0] + d2[0];
    const by = d1[1] + d2[1];
    const bl = Math.hypot(bx, by) || 1;
    const dist = Math.hypot(cut, r);
    const cx = c.x + (bx / bl) * dist;
    const cy = c.y + (by / bl) * dist;
    const a1 = Math.atan2(t1[1] - cy, t1[0] - cx);
    const a2 = Math.atan2(t2[1] - cy, t2[0] - cx);
    let sweep = a2 - a1;
    while (sweep > Math.PI) sweep -= Math.PI * 2;
    while (sweep < -Math.PI) sweep += Math.PI * 2;
    for (let s = 0; s <= ARC_STEPS; s++) {
      const a = a1 + (sweep * s) / ARC_STEPS;
      outline.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
    }
  }
  return outline;
}

function ellipseOutline(): ShapePoint[] {
  const points: ShapePoint[] = [];
  const samples = 96;
  for (let i = 0; i < samples; i++) {
    const a = (i / samples) * Math.PI * 2;
    points.push(rotate([Math.cos(a), Math.sin(a) * 0.64], -45));
  }
  return points;
}

function pillOutline(): ShapePoint[] {
  const halfHeight = 0.26;
  const capX = 0.5 - halfHeight;
  const points: ShapePoint[] = [];
  const capSteps = 18;
  for (let i = 0; i <= capSteps; i++) {
    const a = toRad(-90 + (180 * i) / capSteps);
    points.push([capX + halfHeight * Math.cos(a), halfHeight * Math.sin(a)]);
  }
  for (let i = 0; i <= capSteps; i++) {
    const a = toRad(90 + (180 * i) / capSteps);
    points.push([-capX + halfHeight * Math.cos(a), halfHeight * Math.sin(a)]);
  }
  return points;
}

function normalize(outline: ShapePoint[]): ShapePoint[] {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const [x, y] of outline) {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  const width = maxX - minX;
  const height = maxY - minY;
  const size = Math.max(width, height) || 1;
  const offsetX = (size - width) / 2 - minX;
  const offsetY = (size - height) / 2 - minY;
  return outline.map(([x, y]) => [
    (x + offsetX) / size - 0.5,
    (y + offsetY) / size - 0.5,
  ]);
}

function radialSample(outline: ShapePoint[], count: number): ShapePoint[] {
  const n = outline.length;
  const points: ShapePoint[] = [];
  for (let k = 0; k < count; k++) {
    const angle = (k / count) * Math.PI * 2;
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    let nearest = Infinity;
    for (let i = 0; i < n; i++) {
      const p = outline[i];
      const q = outline[(i + 1) % n];
      const ex = q[0] - p[0];
      const ey = q[1] - p[1];
      const den = dx * ey - dy * ex;
      if (Math.abs(den) < 1e-12) continue;
      const along = (p[0] * ey - p[1] * ex) / den;
      const edge = (p[0] * dy - p[1] * dx) / den;
      if (
        along > 0 &&
        edge >= -1e-6 &&
        edge <= 1 + 1e-6 &&
        along < nearest
      ) {
        nearest = along;
      }
    }
    const radius = Number.isFinite(nearest) ? nearest : 0;
    points.push([dx * radius, dy * radius]);
  }
  return points;
}

const OUTLINES: ShapePoint[][] = [
  roundedOutline(
    repeated(
      [
        { x: -0.307, y: -0.223, radius: 0.053 },
        { x: -0.324, y: -0.445, radius: 0.053 },
      ],
      10,
    ),
  ),
  roundedOutline(star(9, 0.8, -90, 0.5)),
  roundedOutline(polygon(5, -90, 0.17)),
  pillOutline(),
  roundedOutline(star(8, 0.8, 0, 0.15)),
  roundedOutline(
    repeated(
      [
        { x: 0.737, y: 0.736, radius: 0.258 },
        { x: 0, y: 0.418, radius: 0.233 },
      ],
      4,
    ),
  ),
  ellipseOutline(),
];

const normalized = OUTLINES.map((outline) =>
  radialSample(normalize(outline), SAMPLE_COUNT),
);

// Scale every shape so the widest reach at any rotation still fits the box.
let maxRadius = 0;
for (const shape of normalized) {
  for (const [x, y] of shape) {
    maxRadius = Math.max(maxRadius, Math.hypot(x, y));
  }
}
const fit = maxRadius > 0 ? 0.5 / maxRadius : 1;

/** The morph sequence, each shape normalized into [-0.5, 0.5]. */
export const LOADING_SHAPES: ShapePoint[][] = normalized.map((shape) =>
  shape.map(([x, y]) => [x * fit, y * fit] as ShapePoint),
);

/** SVG path for the morph between two shapes in a 0..100 viewBox. */
export function morphPath(
  from: ShapePoint[],
  to: ShapePoint[],
  progress: number,
): string {
  let d = "";
  for (let i = 0; i < from.length; i++) {
    const x = 50 + (from[i][0] + (to[i][0] - from[i][0]) * progress) * 100;
    const y = 50 + (from[i][1] + (to[i][1] - from[i][1]) * progress) * 100;
    d += `${i === 0 ? "M" : "L"}${x.toFixed(2)},${y.toFixed(2)}`;
  }
  return `${d}Z`;
}
