// Lantern Labyrinth: shared constants and the level table.
// One clear job: every number the other modules tune against lives here.

export const VIEW_W = 1280;
export const VIEW_H = 720;
export const HUD_H = 92;            // top scoreboard band, in canvas pixels
export const PLAYER_SPEED = 4.6;    // maze cells per second
export const PLAYER_RADIUS = 0.30;  // in cells
export const SENTRY_RADIUS = 0.32;
export const START_LIVES = 3;
export const GEM_SCORE = 50;
export const KEY_SCORE = 150;
export const LEVEL_BONUS = 400;
export const TIME_BONUS_PER_SEC = 5;

// Each level: grid size (odd, so walls sit on even coordinates), how many
// sentries patrol it, how fast they move, how many gems sparkle in it, and
// the seconds on the lantern clock before it gutters out.
export const LEVELS = [
  { cols: 21, rows: 13, sentries: 2, sentrySpeed: 1.55, gems: 8,  time: 90,  name: 'The Entry Hall' },
  { cols: 25, rows: 15, sentries: 3, sentrySpeed: 1.80, gems: 10, time: 105, name: 'Candle Rows' },
  { cols: 29, rows: 15, sentries: 4, sentrySpeed: 2.05, gems: 12, time: 120, name: 'The Sunken Library' },
  { cols: 31, rows: 17, sentries: 5, sentrySpeed: 2.30, gems: 14, time: 135, name: 'Echo Vaults' },
  { cols: 35, rows: 17, sentries: 6, sentrySpeed: 2.55, gems: 16, time: 150, name: 'The Lantern Heart' },
];

// Beyond the table the labyrinth keeps growing a little every level, so a
// long run never runs out of maze.
export function levelSpec(level) {
  if (level <= LEVELS.length) return LEVELS[level - 1];
  const extra = level - LEVELS.length;
  const last = LEVELS[LEVELS.length - 1];
  return {
    cols: Math.min(45, last.cols + extra * 2),
    rows: Math.min(21, last.rows + (extra % 2) * 2),
    sentries: Math.min(9, last.sentries + extra),
    sentrySpeed: Math.min(3.4, last.sentrySpeed + extra * 0.12),
    gems: last.gems + extra,
    time: last.time + extra * 10,
    name: 'Deeper Dark ' + extra,
  };
}

export const COLORS = {
  bg: '#10142b',
  floorA: '#141a36',
  floorB: '#10142c',
  wallTop: '#5d70c4',
  wallFace: '#37468c',
  wallEdge: '#6f83d8',
  gold: '#ffd166',
  gem: '#5eead4',
  key: '#ffb703',
  door: '#f472b6',
  player: '#ffe9a8',
  playerCoat: '#e4572e',
  sentry: '#c084fc',
  sentryEye: '#ff3860',
  text: '#f4f6ff',
  dim: '#9fb0d8',
  good: '#7bf1a8',
  bad: '#ff6b81',
};
