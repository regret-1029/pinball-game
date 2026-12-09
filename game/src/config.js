// Neon Tide Pinball — every tuning number lives here, named, so no other file
// carries a magic number for physics, points or layout. Canvas 1280x800; the
// playfield is x 40..840, y 20..780; the HUD panel is x 860..1240.
export const CANVAS = { width: 1280, height: 800 };

export const TABLE = {
  left: 40,
  right: 840,
  top: 20,
  bottom: 780,
  // Plunger lane on the right edge of the playfield.
  laneDividerX: 796,
  laneDividerTopY: 130,
  laneDividerBottomY: 700,
  laneFloorY: 762,
  ballRestX: 818,
  drainY: 772,
};

// The ball's radius, in table pixels; the rest height on the spring follows it.
const BALL_RADIUS_PX = 11;

export const BALL = {
  radius: BALL_RADIUS_PX,
  maxSpeed: 2400,
  // A fresh ball is served into the plunger lane, resting on the spring.
  restX: TABLE.ballRestX,
  restY: TABLE.laneFloorY - BALL_RADIUS_PX,
};

export const PHYSICS = {
  gravity: 2400,
  step: 1 / 120,
  wallRestitution: 0.35,
  bumperRestitution: 0.55,
  slingRestitution: 0.55,
  flipperRestitution: 0.2,
  // Air drag, per second, keeps very long rallies from accelerating forever.
  drag: 0.02,
};

export const FLIPPER = {
  length: 110,
  radius: 13,
  leftPivot: { x: 300, y: 700 },
  rightPivot: { x: 540, y: 700 },
  // Rest: 30 deg below horizontal, pointing toward the centre. Active: 30 deg
  // above horizontal. A full snap takes about 60 ms.
  restDeg: 30,
  activeDeg: -30,
  snapSeconds: 0.06,
  returnSeconds: 0.12,
};

export const PLUNGER = {
  minPower: 500,
  maxPower: 2350,
  chargeSeconds: 1.1,
};

export const POINTS = {
  bumper: 100,
  sling: 50,
  target: 250,
  inlane: 150,
  ramp: 500,
  skillShot: 1000,
  jackpot: 5000,
  comboRampBonus: 500,
};

export const RULES = {
  ballsPerGame: 3,
  maxMultiplier: 5,
  ballSaveSeconds: 8,
  comboWindowSeconds: 8,
  locksForMultiball: 3,
  nudgeLimit: 3,
  nudgeWindowSeconds: 2,
  tiltSeconds: 3,
  nudgeImpulse: 620,
  bumperKickSpeed: 700,
  slingKickSpeed: 620,
  rampMinEntrySpeed: 420,
};

export const SCORES_KEY = 'neon-tide-pinball-best';
export const TOP_KEY = 'neon-tide-pinball-top5';

export const COLOURS = {
  deep: '#04101f',
  reef: '#06283a',
  panel: '#071826',
  panelEdge: '#0e3a52',
  wallGlow: '#2ee6ff',
  wallCore: '#b8f6ff',
  coral: '#ff7a6b',
  coralHot: '#ffb347',
  jelly: '#c77dff',
  jellyCore: '#f3e8ff',
  gold: '#ffd166',
  teal: '#2ee6a8',
  pink: '#ff6fb5',
  text: '#dff6ff',
  dimText: '#7fb3c8',
  danger: '#ff5d5d',
};
