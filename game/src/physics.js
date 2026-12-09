// Neon Tide Pinball — pure game logic. No browser APIs, no canvas, no sound:
// Node imports this module to verify the rules, and the browser loop calls the
// same step() every 1/120 s. All angles are degrees in state; omega is rad/s.
import { BALL, FLIPPER, PHYSICS, PLUNGER, POINTS, RULES, TABLE } from './config.js';
import { BUMPERS, JACKPOT, RAMPS, ROLLOVERS, SCOOP, SLINGS, TARGETS, WALLS, flipperSegment } from './table.js';
import { createRandom } from './random.js';

export const EVENT = {
  BUMPER: 'bumper',
  SLING: 'sling',
  TARGET: 'target',
  RAMP: 'ramp',
  ROLLOVER: 'rollover',
  SKILL: 'skill',
  MULTIPLIER: 'multiplier',
  LOCK: 'lock',
  MULTIBALL: 'multiball',
  JACKPOT: 'jackpot',
  COMBO: 'combo',
  DRAIN: 'drain',
  BALL_SAVE: 'ballsave',
  TILT: 'tilt',
  GAME_OVER: 'gameover',
  LAUNCH: 'launch',
  NUDGE: 'nudge',
};

/** All static wall segments the ball can hit: table walls, ramp channels, sling sides. */
function allWalls() {
  const walls = [...WALLS];
  for (const ramp of RAMPS) walls.push(...ramp.walls);
  for (const sling of SLINGS) {
    const [a, b, c] = sling.points;
    walls.push({ ax: b.x, ay: b.y, bx: c.x, by: c.y });
    walls.push({ ax: c.x, ay: c.y, bx: a.x, by: a.y });
  }
  return walls;
}
const STATIC_WALLS = allWalls();

export function createWorld(seed = 7) {
  const rng = createRandom(seed);
  const state = {
    mode: 'title', // title | serve | play | over
    time: 0,
    score: 0,
    multiplier: 1,
    ballsLeft: RULES.ballsPerGame,
    ballNumber: 1,
    balls: [],
    targetsLit: [false, false, false, false],
    lanesLit: { N: false, E: false, O: false },
    locks: 0,
    multiball: false,
    jackpotLit: false,
    lastRamp: null,
    lastRampTime: -99,
    comboUntil: 0,
    ballSaveUntil: 0,
    tiltUntil: 0,
    nudges: [],
    nudgeSide: 1,
    plunger: { charging: false, power: PLUNGER.minPower, charge: 0 },
    flippers: {
      left: { angle: FLIPPER.restDeg, omega: 0 },
      right: { angle: FLIPPER.restDeg, omega: 0 },
    },
    bumperFlash: [0, 0, 0],
    rampFlash: { Coral: 0, Trench: 0 },
    rampArmed: { Coral: true, Trench: true },
    inlaneArmed: { L: true, R: true },
    slingCooldown: { left: 0, right: 0 },
    targetCooldown: [0, 0, 0, 0],
    scoopCooldownUntil: 0,
    jackpotCooldownUntil: 0,
    floaters: [],
    message: '',
    messageUntil: 0,
    rng,
  };
  return { state, rng };
}

/** Start a fresh game: score zero, first ball on the plunger. */
export function resetGame(world) {
  const s = world.state;
  s.mode = 'serve';
  s.time = 0;
  s.score = 0;
  s.multiplier = 1;
  s.ballsLeft = RULES.ballsPerGame;
  s.ballNumber = 1;
  s.balls = [];
  s.targetsLit = [false, false, false, false];
  s.lanesLit = { N: false, E: false, O: false };
  s.locks = 0;
  s.multiball = false;
  s.jackpotLit = false;
  s.lastRamp = null;
  s.lastRampTime = -99;
  s.comboUntil = 0;
  s.ballSaveUntil = 0;
  s.tiltUntil = 0;
  s.nudges = [];
  s.plunger = { charging: false, power: PLUNGER.minPower, charge: 0 };
  s.flippers.left.angle = FLIPPER.restDeg;
  s.flippers.right.angle = FLIPPER.restDeg;
  s.flippers.left.omega = 0;
  s.flippers.right.omega = 0;
  s.bumperFlash = [0, 0, 0];
  s.rampFlash = { Coral: 0, Trench: 0 };
  s.rampArmed = { Coral: true, Trench: true };
  s.inlaneArmed = { L: true, R: true };
  s.slingCooldown = { left: 0, right: 0 };
  s.targetCooldown = [0, 0, 0, 0];
  s.floaters = [];
  s.message = '';
  serveBall(world);
}

/** Put one ball on the plunger spring, waiting for a launch. */
export function serveBall(world) {
  const s = world.state;
  s.balls.push({
    x: BALL.restX, y: BALL.restY, vx: 0, vy: 0,
    active: true, inLane: true,
  });
  s.mode = 'serve';
  s.plunger.charging = false;
  s.plunger.charge = 0;
  s.plunger.power = PLUNGER.minPower;
}

function addScore(world, base, x, y, label) {
  const s = world.state;
  const points = base * s.multiplier;
  s.score += points;
  s.floaters.push({ x, y, text: `+${points}`, label, ttl: 1.4, max: 1.4 });
  return points;
}

function say(world, message, seconds) {
  const s = world.state;
  s.message = message;
  s.messageUntil = s.time + seconds;
}

/** Launch the ball waiting on the plunger with the charged power. */
function launchBall(world, events) {
  const s = world.state;
  const ball = s.balls.find((b) => b.active && b.inLane);
  if (!ball) return;
  ball.vy = -s.plunger.power;
  ball.vx = 0;
  ball.inLane = false;
  s.mode = 'play';
  s.ballSaveUntil = s.time + RULES.ballSaveSeconds;
  s.plunger.charging = false;
  s.plunger.charge = 0;
  events.push({ type: EVENT.LAUNCH, x: ball.x, y: ball.y });
  say(world, 'BALL SAVE', RULES.ballSaveSeconds);
}

/** Test helper (and shot staging): put a live ball at a spot with a velocity. */
export function placeBall(world, x, y, vx, vy) {
  const s = world.state;
  let ball = s.balls.find((b) => b.active);
  if (!ball) {
    ball = { x, y, vx, vy, active: true, inLane: false };
    s.balls.push(ball);
  } else {
    ball.x = x;
    ball.y = y;
    ball.vx = vx;
    ball.vy = vy;
    ball.inLane = false;
    ball.active = true;
  }
  if (s.mode !== 'play') s.mode = 'play';
  return ball;
}

// ---- collision helpers -------------------------------------------------------

function closestOnSegment(px, py, seg) {
  const dx = seg.bx - seg.ax;
  const dy = seg.by - seg.ay;
  const len2 = dx * dx + dy * dy || 1;
  let t = ((px - seg.ax) * dx + (py - seg.ay) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  return { x: seg.ax + dx * t, y: seg.ay + dy * t, t };
}

/**
 * Circle vs segment: push the ball out and reflect the approaching velocity
 * component. `surfaceVx/Vy` is the wall's own velocity at the contact point
 * (zero for a static wall, the flipper's surface speed for a flipper).
 * Returns true when a hit happened.
 */
function collideSegment(ball, seg, restitution, surfaceVx = 0, surfaceVy = 0, extraRadius = 0) {
  const c = closestOnSegment(ball.x, ball.y, seg);
  let nx = ball.x - c.x;
  let ny = ball.y - c.y;
  const dist = Math.hypot(nx, ny);
  const minDist = BALL.radius + extraRadius;
  if (dist >= minDist || dist === 0) return false;
  nx /= dist;
  ny /= dist;
  ball.x = c.x + nx * minDist;
  ball.y = c.y + ny * minDist;
  const rvx = ball.vx - surfaceVx;
  const rvy = ball.vy - surfaceVy;
  const vn = rvx * nx + rvy * ny;
  if (vn < 0) {
    ball.vx -= (1 + restitution) * vn * nx;
    ball.vy -= (1 + restitution) * vn * ny;
  }
  return true;
}

function collideCircle(ball, cx, cy, radius, restitution) {
  let nx = ball.x - cx;
  let ny = ball.y - cy;
  const dist = Math.hypot(nx, ny);
  const minDist = radius + BALL.radius;
  if (dist >= minDist || dist === 0) return false;
  nx /= dist;
  ny /= dist;
  ball.x = cx + nx * minDist;
  ball.y = cy + ny * minDist;
  const vn = ball.vx * nx + ball.vy * ny;
  if (vn < 0) {
    ball.vx -= (1 + restitution) * vn * nx;
    ball.vy -= (1 + restitution) * vn * ny;
  }
  return true;
}

/** Move one flipper toward its target angle; record its angular velocity. */
function updateFlipper(flipper, pressed, dt, tilted) {
  const target = pressed && !tilted ? FLIPPER.activeDeg : FLIPPER.restDeg;
  const rate = target === FLIPPER.activeDeg
    ? (FLIPPER.restDeg - FLIPPER.activeDeg) / FLIPPER.snapSeconds
    : (FLIPPER.restDeg - FLIPPER.activeDeg) / FLIPPER.returnSeconds;
  const before = flipper.angle;
  const diff = target - before;
  const step = Math.max(-rate * dt, Math.min(rate * dt, diff));
  flipper.angle = before + step;
  flipper.omega = ((flipper.angle - before) * Math.PI) / 180 / dt;
}

/**
 * Ball vs flipper capsule. The contact point's surface velocity comes from the
 * flipper's rotation (omega x r) — this is what makes a flipper snap the ball
 * upward instead of just blocking it.
 */
function collideFlipper(ball, side, flipper) {
  const seg = flipperSegment(side, flipper.angle);
  const c = closestOnSegment(ball.x, ball.y, seg);
  const rx = c.x - seg.pivot.x;
  const ry = c.y - seg.pivot.y;
  // Surface velocity at the contact point: omega (rad/s) cross r.
  const svx = -flipper.omega * ry;
  const svy = flipper.omega * rx;
  // The flipper is a capsule: the ball rests FLIPPER.radius away from its spine.
  return collideSegment(ball, { ...seg }, PHYSICS.flipperRestitution, svx, svy, FLIPPER.radius);
}

/** Two live balls bounce off each other, swapping the normal velocity. */
function collideBalls(a, b) {
  let nx = b.x - a.x;
  let ny = b.y - a.y;
  const dist = Math.hypot(nx, ny);
  const minDist = BALL.radius * 2;
  if (dist >= minDist || dist === 0) return;
  nx /= dist;
  ny /= dist;
  const overlap = (minDist - dist) / 2;
  a.x -= nx * overlap;
  a.y -= ny * overlap;
  b.x += nx * overlap;
  b.y += ny * overlap;
  const vn = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
  if (vn < 0) {
    const impulse = (-(1 + 0.8) * vn) / 2;
    a.vx -= impulse * nx;
    a.vy -= impulse * ny;
    b.vx += impulse * nx;
    b.vy += impulse * ny;
  }
}

/** A nudge shoves every live ball; too many nudges too fast means TILT. */
function applyNudge(world, events) {
  const s = world.state;
  if (s.time < s.tiltUntil) return;
  s.nudges = s.nudges.filter((t) => s.time - t < RULES.nudgeWindowSeconds);
  s.nudges.push(s.time);
  s.nudgeSide *= -1;
  for (const ball of s.balls) {
    if (!ball.active || ball.inLane) continue;
    ball.vx += RULES.nudgeImpulse * 0.45 * s.nudgeSide;
    ball.vy -= RULES.nudgeImpulse * 0.55;
  }
  events.push({ type: EVENT.NUDGE, x: 420, y: 400 });
  if (s.nudges.length >= RULES.nudgeLimit) {
    s.tiltUntil = s.time + RULES.tiltSeconds;
    s.nudges = [];
    events.push({ type: EVENT.TILT, x: 420, y: 400 });
    say(world, 'TILT!', RULES.tiltSeconds);
  }
}

// ---- sensors and scoring triggers --------------------------------------------

function distanceToPolyline(px, py, points) {
  let best = Infinity;
  for (let i = 0; i < points.length - 1; i += 1) {
    const c = closestOnSegment(px, py, { ax: points[i].x, ay: points[i].y, bx: points[i + 1].x, by: points[i + 1].y });
    best = Math.min(best, Math.hypot(px - c.x, py - c.y));
  }
  return best;
}

function checkBumpers(world, ball, events) {
  const s = world.state;
  for (const bumper of BUMPERS) {
    if (!collideCircle(ball, bumper.x, bumper.y, bumper.r, PHYSICS.bumperRestitution)) continue;
    // Kick the ball away from the jellyfish, at least at kick speed, with a
    // whisper of seeded jitter so no two hits are ever identical.
    let nx = ball.x - bumper.x;
    let ny = ball.y - bumper.y;
    const dist = Math.hypot(nx, ny) || 1;
    nx /= dist;
    ny /= dist;
    const vn = ball.vx * nx + ball.vy * ny;
    if (vn < RULES.bumperKickSpeed) {
      ball.vx += (RULES.bumperKickSpeed - vn) * nx;
      ball.vy += (RULES.bumperKickSpeed - vn) * ny;
    }
    const jitter = (world.rng() - 0.5) * 70;
    ball.vx += -ny * jitter;
    ball.vy += nx * jitter;
    s.bumperFlash[bumper.id] = 0.35;
    addScore(world, POINTS.bumper, bumper.x, bumper.y - bumper.r - 8, 'bumper');
    events.push({ type: EVENT.BUMPER, id: bumper.id, x: bumper.x, y: bumper.y });
  }
}

function slingNormal(sling) {
  const f = sling.kickFace;
  const dx = f.bx - f.ax;
  const dy = f.by - f.ay;
  const len = Math.hypot(dx, dy) || 1;
  // Two perpendiculars; the one pointing away from the triangle's centre wins.
  const cx = (sling.points[0].x + sling.points[1].x + sling.points[2].x) / 3;
  const cy = (sling.points[0].y + sling.points[1].y + sling.points[2].y) / 3;
  const mx = (f.ax + f.bx) / 2;
  const my = (f.ay + f.by) / 2;
  const nx = -dy / len;
  const ny = dx / len;
  const away = (mx - cx) * nx + (my - cy) * ny >= 0 ? 1 : -1;
  return { x: nx * away, y: ny * away };
}

function checkSlings(world, ball, events) {
  const s = world.state;
  for (const sling of SLINGS) {
    if (!collideSegment(ball, sling.kickFace, PHYSICS.slingRestitution)) continue;
    if (s.time < s.slingCooldown[sling.name]) continue;
    s.slingCooldown[sling.name] = s.time + 0.25;
    const n = slingNormal(sling);
    const vn = ball.vx * n.x + ball.vy * n.y;
    if (vn < RULES.slingKickSpeed) {
      ball.vx += (RULES.slingKickSpeed - vn) * n.x;
      ball.vy += (RULES.slingKickSpeed - vn) * n.y;
    }
    addScore(world, POINTS.sling, ball.x, ball.y - 20, 'sling');
    events.push({ type: EVENT.SLING, name: sling.name, x: ball.x, y: ball.y });
  }
}

function checkTargets(world, ball, events) {
  const s = world.state;
  for (let i = 0; i < TARGETS.length; i += 1) {
    const t = TARGETS[i];
    const cx = Math.max(t.x, Math.min(ball.x, t.x + t.w));
    const cy = Math.max(t.y, Math.min(ball.y, t.y + t.h));
    let nx = ball.x - cx;
    let ny = ball.y - cy;
    const dist = Math.hypot(nx, ny);
    if (dist >= BALL.radius || dist === 0) continue;
    nx /= dist;
    ny /= dist;
    ball.x = cx + nx * BALL.radius;
    ball.y = cy + ny * BALL.radius;
    const vn = ball.vx * nx + ball.vy * ny;
    if (vn < 0) {
      ball.vx -= (1 + PHYSICS.wallRestitution) * vn * nx;
      ball.vy -= (1 + PHYSICS.wallRestitution) * vn * ny;
    }
    if (s.time < s.targetCooldown[i]) continue;
    s.targetCooldown[i] = s.time + 0.3;
    if (s.targetsLit[i]) continue;
    s.targetsLit[i] = true;
    addScore(world, POINTS.target, t.x + 30, t.y + t.h / 2, 'target');
    events.push({ type: EVENT.TARGET, letter: t.letter, x: t.x, y: t.y });
    if (s.targetsLit.every(Boolean)) {
      s.multiplier = Math.min(RULES.maxMultiplier, s.multiplier + 1);
      s.targetsLit = [false, false, false, false];
      s.floaters.push({ x: 420, y: 300, text: `MULTIPLIER x${s.multiplier}`, label: 'multiplier', ttl: 2, max: 2 });
      events.push({ type: EVENT.MULTIPLIER, multiplier: s.multiplier, x: 420, y: 300 });
      say(world, `MULTIPLIER x${s.multiplier}`, 2);
    }
  }
}

function checkRollovers(world, ball, events) {
  const s = world.state;
  for (const lane of ROLLOVERS) {
    const d = Math.hypot(ball.x - lane.x, ball.y - lane.y);
    const inside = d < lane.r + BALL.radius;
    if (lane.inlane) {
      const key = lane.id;
      if (inside && s.inlaneArmed[key]) {
        s.inlaneArmed[key] = false;
        addScore(world, POINTS.inlane, lane.x, lane.y - 20, 'inlane');
        events.push({ type: EVENT.ROLLOVER, id: lane.id, x: lane.x, y: lane.y });
      } else if (!inside && d > lane.r + BALL.radius + 12) {
        s.inlaneArmed[key] = true;
      }
      continue;
    }
    if (!inside || s.lanesLit[lane.id]) continue;
    s.lanesLit[lane.id] = true;
    events.push({ type: EVENT.ROLLOVER, id: lane.id, x: lane.x, y: lane.y });
    if (s.lanesLit.N && s.lanesLit.E && s.lanesLit.O) {
      s.lanesLit = { N: false, E: false, O: false };
      addScore(world, POINTS.skillShot, 440, 120, 'skill');
      s.multiplier = Math.min(RULES.maxMultiplier, s.multiplier + 1);
      s.floaters.push({ x: 440, y: 150, text: 'SKILL SHOT!', label: 'skill', ttl: 2, max: 2 });
      events.push({ type: EVENT.SKILL, x: 440, y: 120 });
      say(world, 'SKILL SHOT!', 2);
    }
  }
}

function checkRamps(world, ball, events) {
  const s = world.state;
  const speed = Math.hypot(ball.vx, ball.vy);
  for (const ramp of RAMPS) {
    const dSensor = Math.hypot(ball.x - ramp.apex.x, ball.y - ramp.apex.y);
    const inSensor = dSensor < ramp.sensorR + BALL.radius;
    if (!inSensor) {
      if (dSensor > ramp.sensorR + BALL.radius + 30) s.rampArmed[ramp.name] = true;
      continue;
    }
    if (!s.rampArmed[ramp.name]) continue;
    // The ball must be inside the channel and moving, not just passing by.
    const dLine = distanceToPolyline(ball.x, ball.y, ramp.centre);
    if (dLine > 40 || speed < 200) continue;
    s.rampArmed[ramp.name] = false;
    s.rampFlash[ramp.name] = 0.6;
    let base = POINTS.ramp;
    let combo = false;
    if (s.lastRamp && s.lastRamp !== ramp.name && s.time - s.lastRampTime < RULES.comboWindowSeconds) {
      base = POINTS.ramp * 2 + POINTS.comboRampBonus;
      combo = true;
      s.jackpotLit = true;
      s.comboUntil = s.time + RULES.comboWindowSeconds;
      s.floaters.push({ x: 420, y: 260, text: 'COMBO!', label: 'combo', ttl: 2, max: 2 });
      events.push({ type: EVENT.COMBO, x: 420, y: 260 });
      say(world, 'COMBO — JACKPOT LIT', 2);
    }
    s.lastRamp = ramp.name;
    s.lastRampTime = s.time;
    addScore(world, base, ramp.apex.x, ramp.apex.y - 30, 'ramp');
    events.push({ type: EVENT.RAMP, name: ramp.name, x: ramp.apex.x, y: ramp.apex.y, combo });
    if (s.multiball) s.jackpotLit = true;
  }
}

function checkScoop(world, ball, events) {
  const s = world.state;
  const d = Math.hypot(ball.x - SCOOP.x, ball.y - SCOOP.y);
  if (d >= SCOOP.r + BALL.radius) return;
  if (s.time < s.scoopCooldownUntil) return;
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed > 500) return; // A fast ball skips over the scoop; a slow one locks.
  s.scoopCooldownUntil = s.time + 1;
  ball.active = false;
  s.locks += 1;
  s.floaters.push({ x: SCOOP.x, y: SCOOP.y - 30, text: `LOCK ${s.locks}/3`, label: 'lock', ttl: 2, max: 2 });
  events.push({ type: EVENT.LOCK, locks: s.locks, x: SCOOP.x, y: SCOOP.y });
  if (s.locks >= RULES.locksForMultiball) {
    startMultiball(world, events);
  } else {
    say(world, `ABYSS LOCK ${s.locks}/3`, 2);
    serveBall(world);
  }
}

function startMultiball(world, events) {
  const s = world.state;
  s.locks = 0;
  s.multiball = true;
  s.jackpotLit = true;
  s.ballSaveUntil = s.time + RULES.ballSaveSeconds;
  const spots = [
    { x: 420, y: 300, vx: -60, vy: 120 },
    { x: 470, y: 270, vx: 40, vy: 160 },
    { x: 380, y: 330, vx: -30, vy: 100 },
  ];
  for (const spot of spots) {
    s.balls.push({ x: spot.x, y: spot.y, vx: spot.vx, vy: spot.vy, active: true, inLane: false });
  }
  s.mode = 'play';
  s.floaters.push({ x: 420, y: 260, text: 'MULTIBALL!', label: 'multiball', ttl: 2.5, max: 2.5 });
  events.push({ type: EVENT.MULTIBALL, x: 420, y: 260 });
  say(world, 'MULTIBALL — JACKPOT LIT', 3);
}

function checkJackpot(world, ball, events) {
  const s = world.state;
  if (!s.multiball || !s.jackpotLit) return;
  if (s.time < s.jackpotCooldownUntil) return;
  const d = Math.hypot(ball.x - JACKPOT.x, ball.y - JACKPOT.y);
  if (d >= JACKPOT.r + BALL.radius) return;
  s.jackpotCooldownUntil = s.time + 1;
  s.jackpotLit = false;
  addScore(world, POINTS.jackpot, JACKPOT.x, JACKPOT.y - 30, 'jackpot');
  s.floaters.push({ x: JACKPOT.x, y: JACKPOT.y - 50, text: 'JACKPOT!', label: 'jackpot', ttl: 2.5, max: 2.5 });
  events.push({ type: EVENT.JACKPOT, x: JACKPOT.x, y: JACKPOT.y });
  say(world, 'JACKPOT!', 2.5);
}

// ---- drain and game over -----------------------------------------------------

function onBallDrained(world, events) {
  const s = world.state;
  const live = s.balls.filter((b) => b.active);
  if (live.length > 0) return; // Multiball still has balls in play.
  if (s.multiball) {
    s.multiball = false;
    s.jackpotLit = false;
  }
  if (s.time < s.ballSaveUntil) {
    events.push({ type: EVENT.BALL_SAVE, x: 420, y: 700 });
    say(world, 'BALL SAVED', 2);
    serveBall(world);
    return;
  }
  s.ballsLeft -= 1;
  events.push({ type: EVENT.DRAIN, x: 420, y: 720 });
  if (s.ballsLeft <= 0) {
    s.mode = 'over';
    events.push({ type: EVENT.GAME_OVER, score: s.score });
    return;
  }
  s.ballNumber += 1;
  serveBall(world);
}

// ---- the step ------------------------------------------------------------------

/**
 * Advance the world by `dt` seconds. `input` is { left, right, plunger,
 * plungerReleased, nudge } — plain booleans, edge flags consumed this step.
 * Returns the events that happened, for sound and floating text.
 */
export function step(world, dt, input) {
  const s = world.state;
  const events = [];
  s.time += dt;
  for (const f of s.floaters) f.ttl -= dt;
  s.floaters = s.floaters.filter((f) => f.ttl > 0);
  for (let i = 0; i < s.bumperFlash.length; i += 1) s.bumperFlash[i] = Math.max(0, s.bumperFlash[i] - dt);
  for (const name of Object.keys(s.rampFlash)) s.rampFlash[name] = Math.max(0, s.rampFlash[name] - dt);
  if (s.mode === 'title' || s.mode === 'over') return events;

  const tilted = s.time < s.tiltUntil;
  updateFlipper(s.flippers.left, !!input.left, dt, tilted);
  updateFlipper(s.flippers.right, !!input.right, dt, tilted);
  if (input.nudge) applyNudge(world, events);

  // Plunger: hold to charge, release to launch.
  const laneBall = s.balls.find((b) => b.active && b.inLane);
  if (laneBall) {
    if (input.plunger) {
      s.plunger.charging = true;
      s.plunger.charge = Math.min(PLUNGER.chargeSeconds, s.plunger.charge + dt);
      s.plunger.power = PLUNGER.minPower + (PLUNGER.maxPower - PLUNGER.minPower) * (s.plunger.charge / PLUNGER.chargeSeconds);
    }
    if (input.plungerReleased) launchBall(world, events);
  }

  for (const ball of s.balls) {
    if (!ball.active || ball.inLane) continue;
    // Substep fast balls so they cannot tunnel through a thin wall segment.
    const speed = Math.hypot(ball.vx, ball.vy);
    const substeps = Math.max(1, Math.min(5, Math.ceil((speed * dt) / 10)));
    const h = dt / substeps;
    for (let i = 0; i < substeps; i += 1) {
      ball.vy += PHYSICS.gravity * h;
      const drag = 1 - PHYSICS.drag * h;
      ball.vx *= drag;
      ball.vy *= drag;
      ball.x += ball.vx * h;
      ball.y += ball.vy * h;
      const sp = Math.hypot(ball.vx, ball.vy);
      if (sp > BALL.maxSpeed) {
        ball.vx *= BALL.maxSpeed / sp;
        ball.vy *= BALL.maxSpeed / sp;
      }
      for (const wall of STATIC_WALLS) collideSegment(ball, wall, PHYSICS.wallRestitution);
      collideFlipper(ball, 'left', s.flippers.left);
      collideFlipper(ball, 'right', s.flippers.right);
      checkBumpers(world, ball, events);
      checkSlings(world, ball, events);
      checkTargets(world, ball, events);
    }
    for (const other of s.balls) {
      if (other !== ball && other.active && !other.inLane) collideBalls(ball, other);
    }
    checkRollovers(world, ball, events);
    checkRamps(world, ball, events);
    checkScoop(world, ball, events);
    checkJackpot(world, ball, events);

    // A slow ball that fell back down the plunger lane rests on the spring.
    if (!ball.inLane && ball.x > TABLE.laneDividerX - 4 && ball.y > 735 && Math.hypot(ball.vx, ball.vy) < 90) {
      ball.x = BALL.restX;
      ball.y = BALL.restY;
      ball.vx = 0;
      ball.vy = 0;
      ball.inLane = true;
      s.mode = 'serve';
    }
    // Drain: past the flippers, below the table.
    if (!ball.inLane && ball.y > TABLE.drainY) {
      ball.active = false;
      onBallDrained(world, events);
    }
  }
  s.balls = s.balls.filter((b) => b.active);
  return events;
}
