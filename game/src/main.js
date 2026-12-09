// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/120 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. Screens: title, play, paused, game over.
//
// ?seed=N fixes the random seed. ?shot=cover|ramp|title|multiball (with
// &seed=N) stages that scene instead of running the loop, paints it twice and
// sets window.__shotReady for a screenshot.
import { PHYSICS, SCORES_KEY, TOP_KEY } from './config.js';
import { createRandom } from './random.js';
import { createWorld, resetGame, step } from './physics.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_NUDGE, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall is dropped. */
const MAX_FRAME = 0.25;
// The top-5 list the screenshot scenes show on the game-over screen.
const SHOT_TOP_SCORES = [48250, 31100, 20800, 12450, 7300];
const SOUND_FOR_EVENT = {
  bumper: 'bumper',
  sling: 'sling',
  target: 'target',
  ramp: 'ramp',
  rollover: 'rollover',
  skill: 'skill',
  multiplier: 'multiplier',
  lock: 'lock',
  multiball: 'multiball',
  jackpot: 'jackpot',
  combo: 'skill',
  drain: 'drain',
  ballsave: 'ballsave',
  tilt: 'tilt',
  gameover: 'gameover',
  launch: 'launch',
};

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();
// The screen the loop is showing, mirrored for the __neonTide test handle.
let currentScreen = SCREEN_TITLE;

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(SCORES_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function readTop() {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(TOP_KEY) ?? '[]');
    return Array.isArray(parsed) ? parsed.filter((n) => Number.isFinite(n)).slice(0, 5) : [];
  } catch {
    return [];
  }
}

function saveBest(value, top) {
  try {
    window.localStorage.setItem(SCORES_KEY, String(value));
    window.localStorage.setItem(TOP_KEY, JSON.stringify(top));
  } catch {
    // Storage can be off (private windows): scores then last this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  const ui = { best: scene.best, top: SHOT_TOP_SCORES };
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, ui);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  // A ball waits on the plunger behind the title screen, as in the title shot.
  resetGame(world);
  world.state.mode = 'title';
  let screen = SCREEN_TITLE;
  let best = readBest();
  let top = readTop();
  let accumulator = 0;
  let last = performance.now();
  let prevLeft = false;
  let prevRight = false;
  let nudgeQueued = false;

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    resetGame(world);
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Playing. 3 balls. Light T-I-D-E to raise the multiplier.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    if (world.state.score > 0) {
      top = [...top, world.state.score].sort((a, b) => b - a).slice(0, 5);
    }
    if (world.state.score > best) best = world.state.score;
    saveBest(best, top);
    announce(`Game over. Score ${world.state.score}. Best ${best}.`);
  }

  function playEvents(events) {
    for (const event of events) {
      const sound = SOUND_FOR_EVENT[event.type];
      if (sound) audio.play(sound);
      if (event.type === 'gameover') endGame();
    }
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Muted.' : 'Sound on.');
    }
    if (actions & ACTION_NUDGE) nudgeQueued = true;
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) {
      startGame();
      return;
    }
    if (actions & ACTION_RESTART && screen === SCREEN_OVER) {
      startGame();
      return;
    }
    if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    currentScreen = screen;
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= PHYSICS.step && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        const controls = input.controls();
        // Flipper snap sound on the press edge.
        if (controls.left && !prevLeft) audio.play('flipper');
        if (controls.right && !prevRight) audio.play('flipper');
        prevLeft = controls.left;
        prevRight = controls.right;
        const events = step(world, PHYSICS.step, {
          left: controls.left,
          right: controls.right,
          plunger: controls.plunger,
          plungerReleased: controls.plungerReleased,
          nudge: nudgeQueued,
        });
        nudgeQueued = false;
        if (screen === SCREEN_TITLE) {
          // Title is an attract screen: keep the table still, just let the
          // lights twinkle; a flipper key starts the game (handled above).
          accumulator = 0;
          break;
        }
        playEvents(events);
        accumulator -= PHYSICS.step;
        if (screen === SCREEN_OVER) break;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, { best, top });
  }

  // Leaving the tab pauses a running game rather than draining unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Neon Tide Pinball. Press Z or click to start.');
  requestAnimationFrame(frame);
}

// A read-only handle for automated play tests (and nothing else): the live
// world state and the current screen, so a driver can confirm the ball moves
// and the score changes without touching the game.
window.__neonTide = {
  world,
  get screen() {
    return currentScreen;
  },
};

if (shot) runShot(shot);
else runGame();
