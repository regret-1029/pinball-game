// Neon Tide Pinball — the table itself: every wall, bumper, ramp, target, lane
// and scoop as pure geometry. Physics and rendering both read this module, so
// what you see is exactly what the ball collides with. Coordinates are table
// pixels on a 1280x800 canvas; the playfield is x 40..840, y 20..780.
import { BALL, FLIPPER, TABLE } from './config.js';

// ---- small geometry helpers ------------------------------------------------

export function quadPoint(p0, p1, p2, t) {
  const u = 1 - t;
  return {
    x: u * u * p0.x + 2 * u * t * p1.x + t * t * p2.x,
    y: u * u * p0.y + 2 * u * t * p1.y + t * t * p2.y,
  };
}

/** Sample a quadratic bezier into a polyline of `steps` segments. */
export function quadPolyline(p0, p1, p2, steps) {
  const points = [];
  for (let i = 0; i <= steps; i += 1) points.push(quadPoint(p0, p1, p2, i / steps));
  return points;
}

/** Offset a polyline by `distance` on its left side (normal = (-dy, dx)). */
export function offsetPolyline(points, distance) {
  const out = [];
  for (let i = 0; i < points.length; i += 1) {
    const a = points[Math.max(0, i - 1)];
    const b = points[Math.min(points.length - 1, i + 1)];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    out.push({ x: points[i].x + (-dy / len) * distance, y: points[i].y + (dx / len) * distance });
  }
  return out;
}

function segmentsFrom(points) {
  const segments = [];
  for (let i = 0; i < points.length - 1; i += 1) {
    segments.push({ ax: points[i].x, ay: points[i].y, bx: points[i + 1].x, by: points[i + 1].y });
  }
  return segments;
}

// ---- walls ------------------------------------------------------------------

// Top arch, a polyline from the right wall over the top to the left wall.
const ARCH_POINTS = [
  { x: 840, y: 130 }, { x: 835, y: 80 }, { x: 810, y: 45 }, { x: 720, y: 28 },
  { x: 520, y: 20 }, { x: 320, y: 22 }, { x: 160, y: 35 }, { x: 70, y: 70 },
  { x: 40, y: 130 },
];

export const WALLS = [
  // Top arch.
  ...segmentsFrom(ARCH_POINTS),
  // Left wall, then the lower guide sloping down to the left flipper pivot.
  { ax: 40, ay: 130, bx: 40, by: 620 },
  { ax: 40, ay: 620, bx: 292, by: 694 },
  // Right outer wall.
  { ax: 840, ay: 130, bx: 840, by: 660 },
  // Right lower guide sloping down to the right flipper pivot. It starts at
  // the lane divider — never inside the plunger lane, or it would block a
  // launch (a launched ball rides the lane straight up past y=660).
  { ax: 796, ay: 660, bx: 548, by: 694 },
  // Plunger lane divider and lane floor (the spring platform).
  { ax: TABLE.laneDividerX, ay: TABLE.laneDividerTopY, bx: TABLE.laneDividerX, by: TABLE.laneDividerBottomY },
  { ax: TABLE.laneDividerX, ay: TABLE.laneFloorY, bx: TABLE.right, by: TABLE.laneFloorY },
  // Lane dividers above each flipper (outlane outside, inlane inside).
  { ax: 120, ay: 600, bx: 200, by: 695 },
  { ax: 720, ay: 600, bx: 640, by: 695 },
];

// ---- slingshots --------------------------------------------------------------
// Each slingshot is a triangle; its kick face is the long edge facing up-field.
export const SLINGS = [
  {
    name: 'left',
    points: [{ x: 150, y: 566 }, { x: 288, y: 622 }, { x: 150, y: 648 }],
    kickFace: { ax: 150, ay: 566, bx: 288, by: 622 },
  },
  {
    name: 'right',
    points: [{ x: 690, y: 566 }, { x: 552, y: 622 }, { x: 690, y: 648 }],
    kickFace: { ax: 690, ay: 566, bx: 552, by: 622 },
  },
];

// ---- pop bumpers (jellyfish) -------------------------------------------------
export const BUMPERS = [
  { id: 0, x: 300, y: 215, r: 28, name: 'Jelly A' },
  { id: 1, x: 480, y: 175, r: 28, name: 'Jelly B' },
  { id: 2, x: 625, y: 255, r: 28, name: 'Jelly C' },
];

// ---- ramps ------------------------------------------------------------------
// A ramp is a curved channel: a bezier centreline, two offset wall polylines,
// a sensor circle at the apex, a mouth (entry) and an exit. The ball must enter
// the mouth with speed; crossing the sensor scores.
const RAMP_HALF_WIDTH = 26;

function buildRamp(name, p0, p1, p2, sensorT) {
  const centre = quadPolyline(p0, p1, p2, 24);
  // Half the width of the channel the ball rides through.
  const halfWidth = RAMP_HALF_WIDTH;
  return {
    name,
    centre,
    mouth: centre[0],
    exit: centre[centre.length - 1],
    apex: quadPoint(p0, p1, p2, sensorT),
    sensorR: 30,
    walls: [
      ...segmentsFrom(offsetPolyline(centre, halfWidth)),
      ...segmentsFrom(offsetPolyline(centre, -halfWidth)),
    ],
  };
}

export const RAMPS = [
  // Coral Ramp, left: mouth low-left, up over the reef, exit mid-table.
  buildRamp('Coral', { x: 245, y: 560 }, { x: 165, y: 300 }, { x: 430, y: 385 }, 0.72),
  // Trench Ramp, right: mouth low-right, up, exit mid-table.
  buildRamp('Trench', { x: 600, y: 560 }, { x: 680, y: 300 }, { x: 415, y: 385 }, 0.72),
];

// ---- standup targets spelling T-I-D-E ---------------------------------------
export const TARGETS = [
  { letter: 'T', x: 56, y: 300, w: 14, h: 52 },
  { letter: 'I', x: 56, y: 360, w: 14, h: 52 },
  { letter: 'D', x: 56, y: 420, w: 14, h: 52 },
  { letter: 'E', x: 56, y: 480, w: 14, h: 52 },
];

// ---- rollover lanes ----------------------------------------------------------
// N-E-O across the top arch (close under the arch so a ball riding it trips
// them); inlanes above the flippers.
export const ROLLOVERS = [
  { id: 'N', x: 300, y: 55, r: 15 },
  { id: 'E', x: 440, y: 48, r: 15 },
  { id: 'O', x: 580, y: 55, r: 15 },
  { id: 'L', x: 248, y: 648, r: 14, inlane: true },
  { id: 'R', x: 592, y: 648, r: 14, inlane: true },
];

// ---- Abyss Lock scoop and jackpot lane ---------------------------------------
export const SCOOP = { x: 452, y: 418, r: 20 };
export const JACKPOT = { x: 420, y: 500, r: 18 };

// ---- flippers (geometry only; physics owns the angles) -----------------------
export function flipperTip(pivot, length, angleDeg) {
  const a = (angleDeg * Math.PI) / 180;
  return { x: pivot.x + length * Math.cos(a), y: pivot.y + length * Math.sin(a) };
}

export function flipperSegment(side, angleDeg) {
  const pivot = side === 'left' ? FLIPPER.leftPivot : FLIPPER.rightPivot;
  // The left flipper points right, the right flipper points left.
  const angle = side === 'left' ? angleDeg : 180 - angleDeg;
  const tip = flipperTip(pivot, FLIPPER.length, angle);
  return { ax: pivot.x, ay: pivot.y, bx: tip.x, by: tip.y, pivot, tip };
}

export const BALL_RADIUS = BALL.radius;
