// The screenshot scenes behind ?shot=cover|ramp|title|multiball. Each one runs
// the real physics forward from a fresh world (or stages the world's own state
// the way play would leave it), so the frame is what the game really looks
// like; the same seed always gives the same frame. No camera movement — the
// whole table is always in frame.
import { PHYSICS, POINTS, RULES } from './config.js';
import { RAMPS } from './table.js';
import { placeBall, resetGame, step } from './physics.js';
import { SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const STEP = PHYSICS.step;

/** A simple autopilot: flip when the ball is falling toward a flipper. */
function autopilot(world) {
  const s = world.state;
  const input = { left: false, right: false, plunger: false, plungerReleased: false, nudge: false };
  for (const ball of s.balls) {
    if (!ball.active || ball.inLane) continue;
    if (ball.vy > 0 && ball.y > 560 && ball.y < 720) {
      if (ball.x < 420) input.left = true;
      else input.right = true;
    }
  }
  return input;
}

/** Launch the served ball at full power, then let the autopilot play a while. */
function playFor(world, seconds) {
  const s = world.state;
  s.plunger.charge = 1.1;
  step(world, STEP, { left: false, right: false, plunger: true, plungerReleased: true, nudge: false });
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    step(world, STEP, autopilot(world));
    if (s.mode === 'over') break;
  }
}

/**
 * Set `world` to the named scene and return the screen to draw over it and
 * the best score to show. Any unknown name is the title scene.
 */
export function stageShot(name, world) {
  const s = world.state;
  if (name === 'ramp') {
    resetGame(world);
    const ramp = RAMPS[0]; // Coral Ramp.
    const apex = ramp.apex;
    // Roll the ball up the channel into the sensor, under the real rules.
    placeBall(world, apex.x - 30, apex.y + 60, 260, -420);
    for (let i = 0; i < 240 && s.score === 0; i += 1) step(world, STEP, {});
    s.floaters.push({
      x: apex.x, y: apex.y - 52, text: `CORAL RAMP +${POINTS.ramp}`,
      label: 'ramp', ttl: 2, max: 2,
    });
    s.comboUntil = s.time + 6;
    s.lastRamp = 'Coral';
    s.lastRampTime = s.time;
    s.score = Math.max(s.score, 8450);
    return { screen: SCREEN_PLAY, best: 48250 };
  }
  if (name === 'multiball') {
    resetGame(world);
    playFor(world, 2);
    s.multiball = true;
    s.jackpotLit = true;
    s.score = 48250;
    s.multiplier = 4;
    s.targetsLit = [true, true, true, false];
    s.lanesLit = { N: true, E: true, O: false };
    s.locks = 3;
    s.balls = [
      { x: 330, y: 420, vx: -80, vy: 240, active: true, inLane: false },
      { x: 520, y: 300, vx: 120, vy: 180, active: true, inLane: false },
      { x: 420, y: 620, vx: 0, vy: -160, active: true, inLane: false },
    ];
    s.mode = 'play';
    s.ballSaveUntil = s.time + RULES.ballSaveSeconds;
    s.message = 'BALL SAVE';
    s.messageUntil = s.time + RULES.ballSaveSeconds;
    s.floaters.push({ x: 420, y: 260, text: 'MULTIBALL!', label: 'multiball', ttl: 2.5, max: 2.5 });
    s.comboUntil = s.time + 5;
    return { screen: SCREEN_PLAY, best: 48250 };
  }
  if (name === 'cover') {
    resetGame(world);
    playFor(world, 5);
    // The money frame: the ball cradled on the left flipper, ready to shoot.
    placeBall(world, 360, 712, 0, 0);
    for (let i = 0; i < 30; i += 1) step(world, STEP, {});
    s.flippers.left.angle = 30;
    s.score = 12450;
    s.multiplier = 3;
    s.targetsLit = [true, true, false, false];
    s.lanesLit = { N: true, E: false, O: false };
    s.bumperFlash[0] = 0.35;
    s.bumperFlash[1] = 0.2;
    s.rampFlash.Coral = 0.5;
    s.mode = 'play';
    return { screen: SCREEN_PLAY, best: 48250 };
  }
  // Title: a fresh table with the ball waiting on the plunger.
  resetGame(world);
  s.mode = 'title';
  return { screen: SCREEN_TITLE, best: 48250 };
}
