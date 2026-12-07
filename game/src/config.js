// Every tuning number and colour for Sunset Strikers in one place. The pitch is a fixed
// 1280x720 logical area; the renderer scales it to the window, so no rule below depends on
// the screen size. A match lasts MATCH_SECONDS of playing time; the clock only runs while
// the ball is live.

export const FIELD = {
  width: 1280,
  height: 720,
  // The painted pitch rectangle, inside the stands.
  left: 80,
  top: 104,
  right: 1200,
  bottom: 616,
  goalDepth: 30,
  goalHalf: 72,
};

export const MATCH_SECONDS = 120;

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

export const BALL = {
  radius: 9,
  friction: 0.55,
  maxSpeed: 980,
  trapSpeed: 320,
  // How far ahead of a dribbling player the ball sits.
  dribbleGap: 17,
};

export const PLAYER = {
  radius: 13,
  accel: 1500,
  maxSpeed: 235,
  sprintSpeed: 325,
  staminaMax: 100,
  sprintDrain: 34,
  staminaRegen: 17,
  tiredAt: 22,
};

export const SHOOT = {
  // Hold Space to charge; a tap is a pass instead.
  chargeTime: 0.55,
  minPower: 520,
  maxPower: 900,
  aimNoise: 58,
  // Inside this distance from the opponent goal a shot is on.
  range: 250,
};

export const PASS = {
  minPower: 340,
  maxPower: 640,
  lead: 0.35,
};

/** A tackle: an opponent this close to the ball carrier can poke it loose. */
export const TACKLE = {
  radius: 34,
  // Steals per second of close pressure.
  rate: 1.2,
  // Close to the goal the defence smothers the ball much faster.
  nearGoalRate: 3.0,
  nearGoalDistance: 180,
};

export const KEEPER = {
  lineOffset: 10,
  rushDistance: 150,
  clearPower: 760,
};

export const GOAL_CELEBRATION = 2.6;

export const TEAMS = [
  {
    id: 0,
    name: 'EMBER FC',
    short: 'EMB',
    attack: 1, // attacks the right-hand goal
    shirt: '#e8483f',
    shirtDark: '#a92c26',
    shorts: '#f4f1e8',
    socks: '#e8483f',
    skin: ['#f2c89b', '#e8b07e', '#c98d5f', '#8a5a34', '#f0c297'],
  },
  {
    id: 1,
    name: 'HARBOR ROVERS',
    short: 'HAR',
    attack: -1, // attacks the left-hand goal
    shirt: '#1f8fa8',
    shirtDark: '#146274',
    shorts: '#20242c',
    socks: '#1f8fa8',
    skin: ['#f2c89b', '#e8b07e', '#c98d5f', '#8a5a34', '#f0c297'],
  },
];

/** Formation spots, in pitch fractions, for a team attacking right; mirrored for the other. */
export const FORMATION = [
  { role: 'GK', x: 0.055, y: 0.5 },
  { role: 'DF', x: 0.24, y: 0.26 },
  { role: 'DF', x: 0.24, y: 0.74 },
  { role: 'FW', x: 0.44, y: 0.36 },
  { role: 'FW', x: 0.44, y: 0.64 },
];

export const PLAYER_NAMES = [
  ['Rafi', 'Dimas', 'Bima', 'Sinta', 'Agus'],
  ['Mira', 'Juno', 'Kiko', 'Laras', 'Tono'],
];

export const PALETTE = {
  grassA: '#3f9e4d',
  grassB: '#379245',
  line: 'rgba(255,255,255,0.92)',
  lineSoft: 'rgba(255,255,255,0.55)',
  stand: '#232a33',
  standSeatA: '#39434f',
  standSeatB: '#4a5563',
  crowdA: '#f2c94c',
  crowdB: '#e8e4da',
  crowdC: '#e8483f',
  crowdD: '#7fc4d8',
  panel: 'rgba(16,20,26,0.88)',
  panelEdge: 'rgba(255,255,255,0.18)',
  text: '#f4f6f8',
  muted: '#aeb6c0',
  gold: '#f2c94c',
  ball: '#f7f5ee',
  ballPatch: '#20242c',
  shadow: 'rgba(0,0,0,0.28)',
  banner: '#f2c94c',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best result is kept between visits (this browser only). */
export const BEST_KEY = 'sunset-strikers.best';
