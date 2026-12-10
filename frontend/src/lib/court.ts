// FIBA half-court geometry in millimetres. Shot data uses "hoop coordinates": x towards mid-court, y to the right,
// origin at the hoop centre (see backend/app/zones.py). The SVG draws the baseline at the bottom.
export const COURT = {
  halfWidth: 7500, baselineToHoop: 1575, visibleLength: 10000, margin: 350,
  threeRadius: 6750, threeCorner: 6600, laneHalf: 2450, ftLine: 4225, ftRadius: 1800, restricted: 1250,
};
const BASE = -COURT.baselineToHoop; // baseline in hoop x
const TOP = COURT.visibleLength - COURT.baselineToHoop;
const CORNER_X = Math.sqrt(COURT.threeRadius ** 2 - COURT.threeCorner ** 2); // where the arc meets the corner lines

export const VIEW = {
  w: COURT.halfWidth * 2 + COURT.margin * 2,
  h: COURT.visibleLength + COURT.margin * 2,
};

/** Hoop coordinates -> SVG coordinates (y right, x up the page). */
export const toSvg = (x: number, y: number) => ({
  x: COURT.margin + COURT.halfWidth + y,
  y: COURT.margin + COURT.visibleLength - (x + COURT.baselineToHoop),
});

type P = [number, number]; // [x, y] hoop coordinates
const path = (pts: P[], close = false) =>
  pts.map(([x, y], i) => { const s = toSvg(x, y); return `${i ? 'L' : 'M'}${s.x.toFixed(0)} ${s.y.toFixed(0)}`; }).join('') + (close ? 'Z' : '');

const arc = (cx: number, cy: number, r: number, a0: number, a1: number, n = 48): P[] =>
  Array.from({ length: n + 1 }, (_, i) => {
    const a = ((a0 + ((a1 - a0) * i) / n) * Math.PI) / 180;
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)] as P;
  });

const wedge = (halfAngle: number): P[] => {
  const L = 30000, a = (halfAngle * Math.PI) / 180;
  return [[0, 0], [L * Math.cos(a), -L * Math.sin(a)], [L * Math.cos(a), L * Math.sin(a)]];
};
const rect = (x0: number, x1: number, y0: number, y1: number): P[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const threeArc = arc(0, 0, COURT.threeRadius, -(Math.atan2(COURT.threeCorner, CORNER_X) * 180) / Math.PI, (Math.atan2(COURT.threeCorner, CORNER_X) * 180) / Math.PI);

// Both regions are closed paths with opposite winding, so "outside" is the court minus "inside" (non-zero fill).
const insideThree: P[] = [[BASE, -COURT.threeCorner], [BASE, COURT.threeCorner], [CORNER_X, COURT.threeCorner], ...[...threeArc].reverse(), [CORNER_X, -COURT.threeCorner]];
const courtRect: P[] = [[BASE, -COURT.halfWidth], [TOP, -COURT.halfWidth], [TOP, COURT.halfWidth], [BASE, COURT.halfWidth]];

export const SHAPES = {
  inside: path(insideThree, true),
  outside: path(courtRect, true) + path(insideThree, true),
  leftHalf: path(rect(BASE, TOP, -COURT.halfWidth, 0), true),
  rightHalf: path(rect(BASE, TOP, 0, COURT.halfWidth), true),
  wedge30: path(wedge(30), true),
  wedge39: path(wedge(39), true),
  paint: path(rect(BASE, COURT.ftLine, -COURT.laneHalf, COURT.laneHalf), true),
  restricted: path([...arc(0, 0, COURT.restricted, -90, 90), [BASE, COURT.restricted], [BASE, -COURT.restricted]], true), // x<0 counts as restricted in the backend too
  cornerLeft: path(rect(BASE, 1500, -COURT.halfWidth, -6000), true),
  cornerRight: path(rect(BASE, 1500, 6000, COURT.halfWidth), true),
};

export const LINES = {
  boundary: path([[TOP, -COURT.halfWidth], [BASE, -COURT.halfWidth], [BASE, COURT.halfWidth], [TOP, COURT.halfWidth]]),
  paint: path(rect(BASE, COURT.ftLine, -COURT.laneHalf, COURT.laneHalf), true),
  ftArcSolid: path(arc(COURT.ftLine, 0, COURT.ftRadius, -90, 90)),
  ftArcDashed: path(arc(COURT.ftLine, 0, COURT.ftRadius, 90, 270)),
  restricted: path([[-375, -COURT.restricted], [0, -COURT.restricted], ...arc(0, 0, COURT.restricted, -90, 90), [-375, COURT.restricted]]),
  three: path([[BASE, -COURT.threeCorner], [CORNER_X, -COURT.threeCorner], ...threeArc, [CORNER_X, COURT.threeCorner], [BASE, COURT.threeCorner]]),
  backboard: path([[-375, -900], [-375, 900]]),
  rimStem: path([[-375, 0], [-225, 0]]),
  rim: path(arc(0, 0, 225, 0, 360, 24), true),
};

const ray = (deg: number): string => {
  const a = (deg * Math.PI) / 180, L = 20000;
  return path([[0, 0], [L * Math.cos(a), L * Math.sin(a)]]);
};

/** Thin separators drawn in the court colour to give the zones a tiled look. */
export const DIVIDERS = {
  insideRays: ray(30) + ray(-30),
  insideEdges: LINES.paint + LINES.restricted,
  outside: ray(39) + ray(-39) + path([[1500, -COURT.halfWidth], [1500, -COURT.threeCorner]]) + path([[1500, COURT.threeCorner], [1500, COURT.halfWidth]]) + LINES.three,
};

export const COURT_BOX = { x: COURT.margin, y: COURT.margin, w: COURT.halfWidth * 2, h: COURT.visibleLength, r: 450 };

/** Where each zone's label sits (hoop coordinates). */
export const ZONE_LABEL: Record<string, P> = {
  restricted_area: [-1000, 0], paint: [2900, 0], mid_range_left: [2700, -4400], mid_range_center: [5300, 0],
  mid_range_right: [2700, 4400], corner_three_left: [-100, -7050], corner_three_right: [-100, 7050],
  wing_three_left: [6300, -5600], wing_three_right: [6300, 5600], top_three: [7750, 0],
};

/** Inverse of toSvg. */
export const fromSvg = (sx: number, sy: number): [number, number] => [
  COURT.margin + COURT.visibleLength - sy - COURT.baselineToHoop,
  sx - COURT.margin - COURT.halfWidth,
];

/** Zone under a point (same rules as backend zones.py, geometry decides 2 vs 3 points). Null outside the court. */
export function zoneAt(x: number, y: number): string | null {
  if (Math.abs(y) > COURT.halfWidth || x < BASE || x > TOP) return null;
  const px = Math.max(x, 0); // behind the hoop counts as x = 0 like the backend
  const r = Math.hypot(px, y);
  const ang = (Math.atan2(y, px) * 180) / Math.PI;
  const side = y >= 0 ? 'right' : 'left';
  const outside = r > COURT.threeRadius || (px < CORNER_X && Math.abs(y) > COURT.threeCorner);
  if (outside) {
    if (px < 1500 && Math.abs(y) > 6000) return `corner_three_${side}`;
    return Math.abs(ang) < 39 ? 'top_three' : `wing_three_${side}`;
  }
  if (r <= COURT.restricted) return 'restricted_area';
  if (Math.abs(y) <= COURT.laneHalf && px <= COURT.ftLine) return 'paint';
  return Math.abs(ang) <= 30 ? 'mid_range_center' : `mid_range_${side}`;
}
