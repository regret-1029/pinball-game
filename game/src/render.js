// Neon Tide Pinball — everything the player sees: the glowing reef table, the
// ball with its trail, the lights, the HUD panel and the title / pause /
// game-over screens. It only reads state; it never changes it.
import { BALL, CANVAS, COLOURS, FLIPPER, POINTS, TABLE } from './config.js';
import { BUMPERS, JACKPOT, RAMPS, ROLLOVERS, SCOOP, SLINGS, TARGETS, WALLS, flipperSegment } from './table.js';
import { createRandom } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

// On-screen buttons (HUD panel) — input.js reads these rects for mouse/touch.
export const BUTTONS = {
  leftFlipper: { x: 880, y: 560, w: 160, h: 64 },
  rightFlipper: { x: 1060, y: 560, w: 160, h: 64 },
  plunge: { x: 880, y: 640, w: 340, h: 56 },
};

const HUD_X = 860;
const HUD_W = 380;

// The HUD's display fonts, named so the sizes stay consistent.
const SCORE_FONT = 'bold 44px "Courier New", monospace';
const TITLE_FONT = 'bold 30px Verdana, sans-serif';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  canvas.width = CANVAS.width;
  canvas.height = CANVAS.height;
  // Fixed bubbles and coral silhouettes, seeded once so every frame agrees.
  const rng = createRandom(20261209);
  const bubbles = [];
  for (let i = 0; i < 42; i += 1) {
    bubbles.push({
      x: 60 + rng() * 760, y: 40 + rng() * 700,
      r: 1.5 + rng() * 3.5, speed: 6 + rng() * 14, phase: rng() * 6.28,
    });
  }
  const corals = [];
  for (let i = 0; i < 9; i += 1) {
    corals.push({ x: 70 + rng() * 700, h: 26 + rng() * 60, w: 10 + rng() * 22, hue: rng() });
  }
  const trails = [];

  function drawBackground(state) {
    const g = ctx.createLinearGradient(0, 0, 0, CANVAS.height);
    g.addColorStop(0, '#0a2a44');
    g.addColorStop(0.55, COLOURS.reef);
    g.addColorStop(1, COLOURS.deep);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, CANVAS.width, CANVAS.height);
    // Distant light rays from the surface.
    ctx.save();
    ctx.globalAlpha = 0.05;
    ctx.fillStyle = '#9fe8ff';
    for (let i = 0; i < 5; i += 1) {
      const x = 120 + i * 160;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + 90, 0);
      ctx.lineTo(x - 60, 780);
      ctx.lineTo(x - 170, 780);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
    // Coral silhouettes along the bottom of the playfield.
    for (const c of corals) {
      ctx.fillStyle = c.hue > 0.5 ? 'rgba(255,122,107,0.16)' : 'rgba(46,230,168,0.13)';
      ctx.beginPath();
      ctx.moveTo(c.x - c.w, 780);
      ctx.quadraticCurveTo(c.x - c.w * 0.4, 780 - c.h, c.x, 780 - c.h * 1.15);
      ctx.quadraticCurveTo(c.x + c.w * 0.4, 780 - c.h, c.x + c.w, 780);
      ctx.closePath();
      ctx.fill();
    }
    // Rising bubbles, drifting with time.
    ctx.fillStyle = 'rgba(180,240,255,0.35)';
    for (const b of bubbles) {
      const y = ((b.y - state.time * b.speed) % 760 + 760) % 760 + 20;
      ctx.beginPath();
      ctx.arc(b.x + Math.sin(state.time * 0.5 + b.phase) * 6, y, b.r, 0, Math.PI * 2);
      ctx.fill();
    }
    // The abyss: the drain trench, darkest at the bottom centre.
    const trench = ctx.createRadialGradient(420, 790, 10, 420, 790, 260);
    trench.addColorStop(0, 'rgba(0,0,0,0.85)');
    trench.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = trench;
    ctx.fillRect(120, 620, 600, 160);
    ctx.fillStyle = 'rgba(255,93,93,0.75)';
    ctx.font = 'bold 15px Verdana, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('— THE ABYSS —', 420, 776);
  }

  function drawWalls() {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = COLOURS.wallGlow;
    ctx.shadowColor = COLOURS.wallGlow;
    ctx.shadowBlur = 14;
    ctx.lineWidth = 5;
    ctx.beginPath();
    for (const w of WALLS) {
      ctx.moveTo(w.ax, w.ay);
      ctx.lineTo(w.bx, w.by);
    }
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = COLOURS.wallCore;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (const w of WALLS) {
      ctx.moveTo(w.ax, w.ay);
      ctx.lineTo(w.bx, w.by);
    }
    ctx.stroke();
    ctx.restore();
  }

  function drawRamps(state) {
    for (const ramp of RAMPS) {
      const lit = state.rampFlash[ramp.name] > 0;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      // The channel: a wide coral ribbon under the twin guide walls.
      ctx.strokeStyle = lit ? COLOURS.coralHot : 'rgba(255,122,107,0.55)';
      ctx.shadowColor = COLOURS.coral;
      ctx.shadowBlur = lit ? 22 : 8;
      ctx.lineWidth = 34;
      ctx.beginPath();
      for (let i = 0; i < ramp.centre.length; i += 1) {
        const p = ramp.centre[i];
        if (i === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      }
      ctx.stroke();
      ctx.shadowBlur = 0;
      // Guide walls as bright edges.
      ctx.strokeStyle = lit ? '#ffe1b8' : 'rgba(255,179,71,0.85)';
      ctx.lineWidth = 3;
      for (const wall of ramp.walls) {
        ctx.beginPath();
        ctx.moveTo(wall.ax, wall.ay);
        ctx.lineTo(wall.bx, wall.by);
        ctx.stroke();
      }
      // Apex sensor ring.
      ctx.beginPath();
      ctx.arc(ramp.apex.x, ramp.apex.y, ramp.sensorR * 0.7, 0, Math.PI * 2);
      ctx.strokeStyle = lit ? COLOURS.gold : 'rgba(255,209,102,0.45)';
      ctx.lineWidth = lit ? 5 : 2;
      ctx.shadowColor = COLOURS.gold;
      ctx.shadowBlur = lit ? 18 : 4;
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.fillStyle = lit ? COLOURS.gold : 'rgba(255,209,102,0.7)';
      ctx.font = 'bold 13px Verdana, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`${ramp.name.toUpperCase()} +${POINTS.ramp}`, ramp.mouth.x, ramp.mouth.y + 34);
      ctx.restore();
    }
  }

  function drawBumpers(state) {
    for (const bumper of BUMPERS) {
      const flash = state.bumperFlash[bumper.id] > 0;
      const pulse = 1 + 0.06 * Math.sin(state.time * 3 + bumper.id * 2.1);
      const r = bumper.r * pulse;
      ctx.save();
      // Tentacles drifting below the dome.
      ctx.strokeStyle = 'rgba(199,125,255,0.55)';
      ctx.lineWidth = 2.5;
      for (let i = -2; i <= 2; i += 1) {
        const x0 = bumper.x + i * 9;
        ctx.beginPath();
        ctx.moveTo(x0, bumper.y + r * 0.55);
        ctx.quadraticCurveTo(
          x0 + Math.sin(state.time * 2 + i) * 7, bumper.y + r + 12,
          x0 + Math.sin(state.time * 2 + i * 1.7) * 10, bumper.y + r + 26,
        );
        ctx.stroke();
      }
      // Dome: glowing jellyfish bell.
      const g = ctx.createRadialGradient(
        bumper.x - r * 0.3, bumper.y - r * 0.35, r * 0.1,
        bumper.x, bumper.y, r,
      );
      g.addColorStop(0, flash ? '#ffffff' : COLOURS.jellyCore);
      g.addColorStop(0.6, COLOURS.jelly);
      g.addColorStop(1, 'rgba(120,60,200,0.9)');
      ctx.fillStyle = g;
      ctx.shadowColor = COLOURS.jelly;
      ctx.shadowBlur = flash ? 34 : 16;
      ctx.beginPath();
      ctx.arc(bumper.x, bumper.y, r, Math.PI, 0);
      ctx.quadraticCurveTo(bumper.x + r, bumper.y + r * 0.5, bumper.x, bumper.y + r * 0.35);
      ctx.quadraticCurveTo(bumper.x - r, bumper.y + r * 0.5, bumper.x - r, bumper.y);
      ctx.closePath();
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.font = 'bold 13px Verdana, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('+100', bumper.x, bumper.y + 2);
      ctx.restore();
    }
  }

  function drawTargets(state) {
    for (let i = 0; i < TARGETS.length; i += 1) {
      const t = TARGETS[i];
      const lit = state.targetsLit[i];
      ctx.save();
      roundRect(ctx, t.x, t.y, t.w, t.h, 5);
      ctx.fillStyle = lit ? COLOURS.gold : 'rgba(10,40,60,0.9)';
      ctx.shadowColor = lit ? COLOURS.gold : 'transparent';
      ctx.shadowBlur = lit ? 16 : 0;
      ctx.fill();
      ctx.strokeStyle = lit ? '#fff3c4' : COLOURS.teal;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.fillStyle = lit ? '#3a2a00' : COLOURS.teal;
      ctx.font = 'bold 22px Verdana, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(t.letter, t.x + t.w / 2, t.y + t.h / 2 + 8);
      ctx.restore();
    }
    ctx.fillStyle = COLOURS.dimText;
    ctx.font = 'bold 11px Verdana, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('T-I-D-E = x1', 78, 560);
  }

  function drawLanes(state) {
    for (const lane of ROLLOVERS) {
      const lit = lane.inlane ? false : state.lanesLit[lane.id];
      ctx.save();
      ctx.beginPath();
      ctx.arc(lane.x, lane.y, lane.r, 0, Math.PI * 2);
      ctx.fillStyle = lit ? COLOURS.gold : 'rgba(8,32,48,0.85)';
      ctx.shadowColor = lit ? COLOURS.gold : 'transparent';
      ctx.shadowBlur = lit ? 14 : 0;
      ctx.fill();
      ctx.strokeStyle = lit ? '#fff3c4' : 'rgba(127,179,200,0.7)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.fillStyle = lit ? '#3a2a00' : COLOURS.dimText;
      ctx.font = 'bold 15px Verdana, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(lane.id, lane.x, lane.y + 5);
      ctx.restore();
    }
    ctx.fillStyle = COLOURS.dimText;
    ctx.font = 'bold 12px Verdana, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('OUTLANE', 88, 700);
    ctx.fillText('OUTLANE', 792, 700);
  }

  function drawSlings() {
    for (const sling of SLINGS) {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(sling.points[0].x, sling.points[0].y);
      for (let i = 1; i < sling.points.length; i += 1) ctx.lineTo(sling.points[i].x, sling.points[i].y);
      ctx.closePath();
      ctx.fillStyle = 'rgba(46,230,168,0.28)';
      ctx.fill();
      ctx.strokeStyle = COLOURS.teal;
      ctx.shadowColor = COLOURS.teal;
      ctx.shadowBlur = 8;
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawFlippers(state) {
    for (const side of ['left', 'right']) {
      const seg = flipperSegment(side, state.flippers[side].angle);
      const active = state.flippers[side].angle < 0;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = active ? '#eafcff' : '#9fdcf0';
      ctx.shadowColor = COLOURS.wallGlow;
      ctx.shadowBlur = active ? 18 : 8;
      ctx.lineWidth = FLIPPER.radius * 2;
      ctx.beginPath();
      ctx.moveTo(seg.ax, seg.ay);
      ctx.lineTo(seg.bx, seg.by);
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(seg.ax, seg.ay);
      ctx.lineTo(seg.bx, seg.by);
      ctx.stroke();
      // Pivot cap.
      ctx.fillStyle = '#dff6ff';
      ctx.beginPath();
      ctx.arc(seg.pivot.x, seg.pivot.y, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawBalls(state) {
    // Trails first (under the balls), one per ball slot.
    while (trails.length < state.balls.length) trails.push([]);
    for (let i = 0; i < state.balls.length; i += 1) {
      const ball = state.balls[i];
      if (!ball.active) continue;
      const trail = trails[i];
      const last = trail[trail.length - 1];
      if (!last || Math.hypot(ball.x - last.x, ball.y - last.y) > 60) trail.length = 0;
      trail.push({ x: ball.x, y: ball.y });
      if (trail.length > 14) trail.shift();
      for (let j = 0; j < trail.length; j += 1) {
        const p = trail[j];
        const a = (j / trail.length) * 0.35;
        ctx.fillStyle = `rgba(120,230,255,${a.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, BALL.radius * (0.4 + 0.6 * (j / trail.length)), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    for (const ball of state.balls) {
      if (!ball.active) continue;
      ctx.save();
      const g = ctx.createRadialGradient(
        ball.x - 4, ball.y - 5, 1, ball.x, ball.y, BALL.radius + 2,
      );
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.45, '#b8f6ff');
      g.addColorStop(1, '#1e90c8');
      ctx.fillStyle = g;
      ctx.shadowColor = '#7fe6ff';
      ctx.shadowBlur = 16;
      ctx.beginPath();
      ctx.arc(ball.x, ball.y, BALL.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawScoopAndJackpot(state) {
    // Abyss Lock scoop: a dark hole that swallows slow balls.
    ctx.save();
    const g = ctx.createRadialGradient(SCOOP.x, SCOOP.y, 2, SCOOP.x, SCOOP.y, SCOOP.r + 8);
    g.addColorStop(0, '#000000');
    g.addColorStop(0.7, '#0a2036');
    g.addColorStop(1, 'rgba(10,32,54,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(SCOOP.x, SCOOP.y, SCOOP.r + 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = state.locks > 0 ? COLOURS.pink : 'rgba(255,111,181,0.5)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(SCOOP.x, SCOOP.y, SCOOP.r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = COLOURS.pink;
    ctx.font = 'bold 11px Verdana, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`LOCK ${state.locks}/3`, SCOOP.x, SCOOP.y + 34);
    ctx.restore();
    // Jackpot star at the centre of the table.
    if (state.multiball || state.jackpotLit) {
      const lit = state.jackpotLit;
      ctx.save();
      ctx.translate(JACKPOT.x, JACKPOT.y);
      ctx.rotate(Math.sin(state.time * 1.5) * 0.15);
      ctx.fillStyle = lit ? COLOURS.gold : 'rgba(255,209,102,0.35)';
      ctx.shadowColor = COLOURS.gold;
      ctx.shadowBlur = lit ? 22 : 4;
      ctx.beginPath();
      for (let i = 0; i < 10; i += 1) {
        const r = i % 2 === 0 ? JACKPOT.r + 6 : JACKPOT.r * 0.45;
        const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
        if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      ctx.fillStyle = lit ? '#3a2a00' : 'rgba(255,209,102,0.7)';
      ctx.font = 'bold 10px Verdana, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('JACKPOT', JACKPOT.x, JACKPOT.y + 34);
    }
  }

  function drawPlunger(state) {
    // Spring zigzag under the resting ball, and the power bar beside the lane.
    const x = BALL.restX;
    const baseY = TABLE.laneFloorY;
    ctx.save();
    ctx.strokeStyle = '#b8f6ff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x - 12, baseY);
    for (let i = 0; i < 4; i += 1) {
      ctx.lineTo(x + 12, baseY - 6 - i * 5);
      ctx.lineTo(x - 12, baseY - 11 - i * 5);
    }
    ctx.stroke();
    if (state.plunger.charging) {
      const frac = state.plunger.charge / 1.1;
      const barH = 220 * frac;
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(TABLE.right + 2, 540 - 220, 10, 220);
      const g = ctx.createLinearGradient(0, 540, 0, 320);
      g.addColorStop(0, COLOURS.teal);
      g.addColorStop(1, COLOURS.danger);
      ctx.fillStyle = g;
      ctx.fillRect(TABLE.right + 2, 540 - barH, 10, barH);
      ctx.fillStyle = COLOURS.text;
      ctx.font = 'bold 12px Verdana, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('POWER', TABLE.right + 7, 560);
    } else {
      // The lane is only 44 px wide, so the hint runs vertically down it.
      ctx.fillStyle = COLOURS.dimText;
      ctx.font = 'bold 11px Verdana, sans-serif';
      ctx.textAlign = 'center';
      ctx.save();
      ctx.translate(TABLE.right + 7, 470);
      ctx.rotate(Math.PI / 2);
      ctx.fillText('HOLD SPACE TO PLUNGE', 0, 0);
      ctx.restore();
    }
    ctx.restore();
  }

  function drawFloaters(state) {
    ctx.save();
    ctx.textAlign = 'center';
    for (const f of state.floaters) {
      const a = Math.max(0, f.ttl / f.max);
      const rise = (1 - a) * 26;
      ctx.globalAlpha = a;
      ctx.font = f.label === 'jackpot' || f.label === 'multiball' ? 'bold 26px Verdana, sans-serif' : 'bold 18px Verdana, sans-serif';
      ctx.fillStyle = f.label === 'jackpot' ? COLOURS.gold : '#ffffff';
      ctx.shadowColor = f.label === 'jackpot' ? COLOURS.gold : '#2ee6ff';
      ctx.shadowBlur = 12;
      ctx.fillText(f.text, f.x, f.y - rise);
    }
    ctx.restore();
  }

  function drawHud(state, ui) {
    const x0 = HUD_X;
    ctx.save();
    // Panel.
    ctx.fillStyle = COLOURS.panel;
    ctx.fillRect(x0, 0, HUD_W, CANVAS.height);
    ctx.fillStyle = COLOURS.panelEdge;
    ctx.fillRect(x0, 0, 3, CANVAS.height);
    ctx.textAlign = 'left';
    // Title.
    ctx.fillStyle = COLOURS.wallGlow;
    ctx.font = TITLE_FONT;
    ctx.fillText('NEON TIDE', x0 + 24, 52);
    ctx.fillStyle = COLOURS.dimText;
    ctx.font = 'bold 13px Verdana, sans-serif';
    ctx.fillText('P I N B A L L', x0 + 26, 74);
    // Score.
    ctx.fillStyle = COLOURS.dimText;
    ctx.font = 'bold 13px Verdana, sans-serif';
    ctx.fillText('SCORE', x0 + 24, 116);
    ctx.fillStyle = '#ffffff';
    ctx.font = SCORE_FONT;
    ctx.fillText(String(state.score).padStart(7, '0'), x0 + 22, 160);
    ctx.fillStyle = COLOURS.dimText;
    ctx.font = 'bold 13px Verdana, sans-serif';
    ctx.fillText(`BEST  ${ui.best.toLocaleString('en-US')}`, x0 + 24, 186);
    // Multiplier + balls.
    ctx.fillStyle = state.multiplier > 1 ? COLOURS.gold : COLOURS.dimText;
    ctx.font = 'bold 26px Verdana, sans-serif';
    ctx.fillText(`MULTIPLIER  x${state.multiplier}`, x0 + 24, 226);
    ctx.fillStyle = COLOURS.dimText;
    ctx.font = 'bold 13px Verdana, sans-serif';
    ctx.fillText('BALLS LEFT', x0 + 24, 262);
    for (let i = 0; i < state.ballsLeft; i += 1) {
      ctx.fillStyle = '#b8f6ff';
      ctx.beginPath();
      ctx.arc(x0 + 36 + i * 30, 284, 9, 0, Math.PI * 2);
      ctx.fill();
    }
    // Combo timer.
    if (state.time < state.comboUntil) {
      const frac = (state.comboUntil - state.time) / 8;
      ctx.fillStyle = COLOURS.coralHot;
      ctx.font = 'bold 14px Verdana, sans-serif';
      ctx.fillText('COMBO WINDOW', x0 + 24, 322);
      ctx.fillStyle = 'rgba(255,255,255,0.15)';
      ctx.fillRect(x0 + 24, 330, 200, 8);
      ctx.fillStyle = COLOURS.coralHot;
      ctx.fillRect(x0 + 24, 330, 200 * frac, 8);
    }
    // Jackpot + locks.
    ctx.fillStyle = state.jackpotLit ? COLOURS.gold : COLOURS.dimText;
    ctx.font = 'bold 16px Verdana, sans-serif';
    ctx.fillText(state.jackpotLit ? '★ JACKPOT LIT — 5000' : '☆ JACKPOT', x0 + 24, 362);
    ctx.fillStyle = COLOURS.pink;
    ctx.fillText(`ABYSS LOCKS  ${state.locks}/3`, x0 + 24, 390);
    // Message line (BALL SAVE / TILT / COMBO …).
    if (state.time < state.messageUntil && state.message) {
      const blink = state.message === 'BALL SAVE' ? 0.6 + 0.4 * Math.sin(state.time * 10) : 1;
      ctx.globalAlpha = blink;
      ctx.fillStyle = state.message.startsWith('TILT') ? COLOURS.danger : COLOURS.teal;
      ctx.font = 'bold 24px Verdana, sans-serif';
      ctx.fillText(state.message, x0 + 24, 432);
      ctx.globalAlpha = 1;
    }
    // Controls.
    ctx.fillStyle = COLOURS.dimText;
    ctx.font = '13px Verdana, sans-serif';
    const lines = [
      'Z / Left Shift — left flipper',
      '/  / Right Shift — right flipper',
      'SPACE hold — charge, release — plunge',
      'N — nudge (3 fast = TILT)   P — pause',
      'M — mute',
    ];
    lines.forEach((line, i) => ctx.fillText(line, x0 + 24, 470 + i * 20));
    // On-screen buttons.
    for (const [key, b] of Object.entries(BUTTONS)) {
      const label = key === 'leftFlipper' ? '◀ LEFT FLIPPER (Z)' : key === 'rightFlipper' ? 'RIGHT FLIPPER (/) ▶' : 'PLUNGE (SPACE)';
      ctx.fillStyle = 'rgba(46,230,255,0.16)';
      roundRect(ctx, b.x, b.y, b.w, b.h, 8);
      ctx.fill();
      ctx.strokeStyle = COLOURS.wallGlow;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = COLOURS.text;
      ctx.font = 'bold 14px Verdana, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(label, b.x + b.w / 2, b.y + b.h / 2 + 5);
      ctx.textAlign = 'left';
    }
    // Rules footer.
    ctx.fillStyle = COLOURS.dimText;
    ctx.font = '12px Verdana, sans-serif';
    ctx.fillText('T-I-D-E lights raise the multiplier (max x5).', x0 + 24, 724);
    ctx.fillText('N-E-O lanes: skill shot +1000. Ramps +500.', x0 + 24, 744);
    ctx.fillText('Lock 3 balls in the Abyss for MULTIBALL.', x0 + 24, 764);
    ctx.restore();
  }

  function drawTitle(state, ui) {
    ctx.save();
    ctx.fillStyle = 'rgba(2,10,20,0.62)';
    ctx.fillRect(0, 0, 840, 800);
    ctx.textAlign = 'center';
    ctx.fillStyle = COLOURS.wallGlow;
    ctx.shadowColor = COLOURS.wallGlow;
    ctx.shadowBlur = 26;
    ctx.font = 'bold 84px Verdana, sans-serif';
    ctx.fillText('NEON TIDE', 420, 300);
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 40px Verdana, sans-serif';
    ctx.fillText('P I N B A L L', 420, 352);
    ctx.fillStyle = COLOURS.dimText;
    ctx.font = '16px Verdana, sans-serif';
    ctx.fillText('A bioluminescent reef table. Keep the ball alive, light T-I-D-E,', 420, 408);
    ctx.fillText('ride both ramps for a combo, lock three balls for MULTIBALL.', 420, 432);
    ctx.fillStyle = COLOURS.text;
    ctx.font = 'bold 18px Verdana, sans-serif';
    const blink = 0.55 + 0.45 * Math.sin(state.time * 4);
    ctx.globalAlpha = blink;
    ctx.fillText('Press Z or click to start', 420, 500);
    ctx.globalAlpha = 1;
    if (ui.best > 0) {
      ctx.fillStyle = COLOURS.gold;
      ctx.font = 'bold 16px Verdana, sans-serif';
      ctx.fillText(`BEST SCORE  ${ui.best.toLocaleString('en-US')}`, 420, 540);
    }
    ctx.fillStyle = COLOURS.dimText;
    ctx.font = '14px Verdana, sans-serif';
    ctx.fillText('Z / Shift — left flipper      / / Shift — right flipper', 420, 600);
    ctx.fillText('Hold SPACE to charge the plunger, release to launch', 420, 624);
    ctx.fillText('N nudge   •   P pause   •   M mute', 420, 648);
    ctx.restore();
  }

  function drawPaused() {
    ctx.save();
    ctx.fillStyle = 'rgba(2,10,20,0.6)';
    ctx.fillRect(0, 0, 840, 800);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 54px Verdana, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PAUSED', 420, 400);
    ctx.font = '16px Verdana, sans-serif';
    ctx.fillStyle = COLOURS.dimText;
    ctx.fillText('Press P to keep playing', 420, 440);
    ctx.restore();
  }

  function drawGameOver(state, ui) {
    ctx.save();
    ctx.fillStyle = 'rgba(2,10,20,0.72)';
    ctx.fillRect(0, 0, 840, 800);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 64px Verdana, sans-serif';
    ctx.fillText('GAME OVER', 420, 300);
    ctx.fillStyle = COLOURS.gold;
    ctx.font = 'bold 30px "Courier New", monospace';
    ctx.fillText(`FINAL SCORE  ${state.score.toLocaleString('en-US')}`, 420, 360);
    ctx.fillStyle = COLOURS.dimText;
    ctx.font = 'bold 16px Verdana, sans-serif';
    ctx.fillText('TOP SCORES', 420, 420);
    ctx.font = '18px "Courier New", monospace';
    ui.top.forEach((value, i) => {
      ctx.fillStyle = i === 0 ? COLOURS.gold : COLOURS.text;
      ctx.fillText(`${i + 1}.  ${value.toLocaleString('en-US')}`, 420, 452 + i * 28);
    });
    ctx.fillStyle = COLOURS.text;
    ctx.font = 'bold 18px Verdana, sans-serif';
    const blink = 0.55 + 0.45 * Math.sin(state.time * 4);
    ctx.globalAlpha = blink;
    ctx.fillText('Press R to play again', 420, 640);
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  function draw(state, screen, ui) {
    drawBackground(state);
    drawWalls();
    drawRamps(state);
    drawBumpers(state);
    drawTargets(state);
    drawLanes(state);
    drawSlings();
    drawScoopAndJackpot(state);
    drawPlunger(state);
    drawFlippers(state);
    drawBalls(state);
    drawFloaters(state);
    drawHud(state, ui);
    if (screen === SCREEN_TITLE) drawTitle(state, ui);
    else if (screen === SCREEN_PAUSED) drawPaused();
    else if (screen === SCREEN_OVER) drawGameOver(state, ui);
  }

  return { draw };
}
