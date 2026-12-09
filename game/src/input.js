// Neon Tide Pinball — keyboard, mouse and touch input. One object per frame:
// held flipper keys, the plunger (held + released edge) and one-shot actions
// (pause, mute, nudge, confirm, restart). Clicking a lit target does nothing —
// there is no cheating by clicking targets.
import { BUTTONS } from './render.js';

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MUTE = 4;
export const ACTION_NUDGE = 8;
export const ACTION_RESTART = 16;

function inRect(x, y, r) {
  return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
}

// The keys that work each flipper, and the key that charges the plunger.
const LEFT_FLIPPER_CODES = ['KeyZ', 'ShiftLeft'];
const RIGHT_FLIPPER_CODES = ['Slash', 'ShiftRight'];
const PLUNGER_CODES = ['Space', 'ArrowDown'];

export function createInput(canvas) {
  const keys = new Set();
  let actions = 0;
  let plungerReleased = false;
  let mouseLeft = false;
  let mouseRight = false;
  let mousePlunge = false;
  let mousePlungeReleased = false;

  function keyOf(event) {
    return event.code;
  }

  window.addEventListener('keydown', (event) => {
    if (event.repeat) {
      if (event.code === 'Space') event.preventDefault();
      return;
    }
    keys.add(keyOf(event));
    if (event.code === 'Space' || event.code === 'ArrowDown') event.preventDefault();
    if (event.code === 'KeyP') actions |= ACTION_PAUSE;
    if (event.code === 'KeyM') actions |= ACTION_MUTE;
    if (event.code === 'KeyN') actions |= ACTION_NUDGE;
    if (event.code === 'KeyR') actions |= ACTION_RESTART;
    if (event.code === 'Space' || event.code === 'Enter' || event.code === 'KeyZ' || event.code === 'Slash') {
      actions |= ACTION_CONFIRM;
    }
  });
  window.addEventListener('keyup', (event) => {
    keys.delete(keyOf(event));
    if (event.code === 'Space' || event.code === 'ArrowDown') plungerReleased = true;
  });
  window.addEventListener('blur', () => keys.clear());

  function pressAt(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * canvas.width;
    const y = ((clientY - rect.top) / rect.height) * canvas.height;
    if (inRect(x, y, BUTTONS.leftFlipper)) mouseLeft = true;
    else if (inRect(x, y, BUTTONS.rightFlipper)) mouseRight = true;
    else if (inRect(x, y, BUTTONS.plunge)) mousePlunge = true;
    else if (x < 840) actions |= ACTION_CONFIRM;
  }
  function releaseAt(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * canvas.width;
    const y = ((clientY - rect.top) / rect.height) * canvas.height;
    if (mousePlunge) mousePlungeReleased = true;
    if (inRect(x, y, BUTTONS.leftFlipper)) mouseLeft = false;
    if (inRect(x, y, BUTTONS.rightFlipper)) mouseRight = false;
    if (!inRect(x, y, BUTTONS.plunge)) mousePlunge = false;
  }
  canvas.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    pressAt(event.clientX, event.clientY);
  });
  window.addEventListener('pointerup', (event) => releaseAt(event.clientX, event.clientY));
  canvas.addEventListener('pointercancel', () => {
    mouseLeft = false;
    mouseRight = false;
    mousePlunge = false;
  });

  return {
    /** Held controls for this frame's physics step. */
    controls() {
      const left = LEFT_FLIPPER_CODES.some((c) => keys.has(c)) || mouseLeft;
      const right = RIGHT_FLIPPER_CODES.some((c) => keys.has(c)) || mouseRight;
      const plunger = PLUNGER_CODES.some((c) => keys.has(c)) || mousePlunge;
      const released = plungerReleased || mousePlungeReleased;
      plungerReleased = false;
      mousePlungeReleased = false;
      return { left, right, plunger, plungerReleased: released, nudge: false };
    },
    /** One-shot actions since the last call; each is delivered once. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
