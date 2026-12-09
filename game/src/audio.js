// Neon Tide Pinball — all sound is synthesised WebAudio: no audio files.
// Short oscillator blips, one per game event, through a single gain node.
const MASTER_VOLUME = 0.22;

export function createAudio() {
  let ctx = null;
  let master = null;
  let muted = false;

  function ensure() {
    if (ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = MASTER_VOLUME;
      master.connect(ctx.destination);
    } catch {
      return false;
    }
    return true;
  }

  function tone(freq, seconds, type, volume, when = 0, slideTo = null) {
    if (muted || !ensure()) return;
    try {
      if (ctx.state === 'suspended') void ctx.resume();
      const t0 = ctx.currentTime + when;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t0);
      if (slideTo !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + seconds);
      gain.gain.setValueAtTime(volume, t0);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + seconds);
      osc.connect(gain);
      gain.connect(master);
      osc.start(t0);
      osc.stop(t0 + seconds + 0.02);
    } catch {
      // Audio is decoration; a failure never breaks the game.
    }
  }

  const sounds = {
    flipper() { tone(180, 0.07, 'square', 0.5, 0, 90); },
    bumper() { tone(880, 0.16, 'sine', 0.6, 0, 1320); tone(1318, 0.12, 'sine', 0.3, 0.02); },
    sling() { tone(320, 0.08, 'triangle', 0.5, 0, 520); },
    target() { tone(660, 0.1, 'square', 0.4, 0, 660); },
    rollover() { tone(1046, 0.09, 'sine', 0.35); },
    ramp() { tone(392, 0.35, 'sawtooth', 0.25, 0, 1174); },
    skill() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.14, 'sine', 0.4, i * 0.07)); },
    multiplier() { [440, 554, 659].forEach((f, i) => tone(f, 0.12, 'triangle', 0.4, i * 0.06)); },
    lock() { tone(220, 0.3, 'sine', 0.5, 0, 110); tone(330, 0.2, 'sine', 0.4, 0.12); },
    multiball() { [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, 0.16, 'square', 0.3, i * 0.08)); },
    jackpot() { [784, 988, 1174, 1568].forEach((f, i) => tone(f, 0.2, 'sine', 0.5, i * 0.06)); },
    drain() { tone(196, 0.5, 'sawtooth', 0.35, 0, 49); },
    ballsave() { [392, 523].forEach((f, i) => tone(f, 0.15, 'sine', 0.4, i * 0.08)); },
    tilt() { tone(110, 0.4, 'sawtooth', 0.4, 0, 55); },
    launch() { tone(160, 0.25, 'sawtooth', 0.3, 0, 880); },
    gameover() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.3, 'triangle', 0.4, i * 0.16)); },
  };

  return {
    play(name) {
      if (sounds[name]) sounds[name]();
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    get muted() {
      return muted;
    },
  };
}
