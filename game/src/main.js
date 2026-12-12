// Lantern Labyrinth — game state, movement, sentries and the main loop.
// Collect gems, fetch the golden key, reach the pink door before the
// lantern clock runs out; one-eyed sentries patrol and give chase.

import {
  VIEW_W, VIEW_H, PLAYER_SPEED, PLAYER_RADIUS, SENTRY_RADIUS,
  START_LIVES, GEM_SCORE, KEY_SCORE, LEVEL_BONUS, TIME_BONUS_PER_SEC,
  levelSpec, COLORS,
} from './config.js';
import {
  makeRng, generateMaze, isWall, bfsDistances, findPath,
  scatterCells, farthestCell,
} from './maze.js';
import { attachInput, input, wantedDir } from './input.js';
import { unlockAudio, toggleMute, isMuted, sfx } from './audio.js';
import {
  boardLayout, drawHud, drawMaze, drawTitle, drawBanner,
  drawEndScreen, drawPaused, drawDpad,
} from './render.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
attachInput(canvas, VIEW_W, VIEW_H);

const params = new URLSearchParams(location.search);
const shotMode = params.get('shot');           // title | play | clear | over
const seedBase = Number(params.get('seed')) || 20261212;

const g = {
  screen: 'title',        // title | play | paused | clear | over
  level: 1,
  spec: levelSpec(1),
  maze: null,
  player: { x: 1.5, y: 1.5, face: 'right', moving: false },
  sentries: [],
  gems: [],
  gemsTaken: 0,
  gemsTotal: 0,
  key: { x: 1, y: 1, taken: false },
  door: [1, 1],
  hasKey: false,
  score: 0,
  best: Number(localStorage.getItem('lantern-labyrinth-best') || 0),
  lives: START_LIVES,
  timeLeft: 0,
  now: 0,
  invuln: 0,
  flash: 0,
  path: [],
  swipeDir: null,
  banner: null,
  particles: [],
  lastTimeBonus: 0,
  overReason: '',
  muted: false,
  layout: null,
  dpadZones: [],
  stepTimer: 0,
  gemStreak: 0,
  warnedAt: -1,
};

function banner(text, color, seconds) {
  g.banner = { text, color: color || COLORS.gold, until: g.now + (seconds || 2.2) };
}

function startLevel(level) {
  g.level = level;
  g.spec = levelSpec(level);
  const rng = makeRng(seedBase + level * 7919);
  g.maze = generateMaze(g.spec.cols, g.spec.rows, rng);
  const dist = bfsDistances(g.maze, 1, 1);
  g.door = farthestCell(g.maze, dist);
  const avoid = new Set(['1,1', g.door[0] + ',' + g.door[1]]);
  // The key hides far from both start and door, so a run crosses the maze.
  const keyCells = scatterCells(g.maze, dist, 1, Math.floor(g.spec.cols * 0.9), avoid, rng);
  const [kx, ky] = keyCells[0] || [g.spec.cols - 2, 1];
  g.key = { x: kx, y: ky, taken: false };
  avoid.add(kx + ',' + ky);
  g.gems = scatterCells(g.maze, dist, g.spec.gems, 4, avoid, rng)
    .map(([x, y]) => ({ x, y, taken: false }));
  g.gemsTotal = g.gems.length;
  g.gemsTaken = 0;
  g.hasKey = false;
  g.player = { x: 1.5, y: 1.5, face: 'right', moving: false };
  g.path = [];
  g.swipeDir = null;
  g.invuln = 1.2;
  g.timeLeft = g.spec.time;
  g.warnedAt = -1;
  // Sentries spawn spread out, well away from the start.
  const spawns = scatterCells(g.maze, dist, g.spec.sentries, 9, avoid, rng);
  g.sentries = spawns.map(([x, y], i) => ({
    x: x + 0.5, y: y + 0.5,
    homeX: x, homeY: y,
    path: [], repath: i * 0.23,
    chasing: false, lookX: 0, lookY: 1,
    phase: rng() * Math.PI * 2,
    wanderSeed: Math.floor(rng() * 1e9),
  }));
  g.screen = 'play';
  banner('Level ' + level + ' — ' + g.spec.name, COLORS.gold, 2.4);
}

function startRun() {
  g.score = 0;
  g.lives = START_LIVES;
  startLevel(1);
}

function saveBest() {
  if (g.score > g.best) {
    g.best = g.score;
    try { localStorage.setItem('lantern-labyrinth-best', String(g.best)); } catch (e) { /* private mode */ }
  }
}

function burst(x, y, color, n) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 0.8 + Math.random() * 2.2;
    g.particles.push({
      x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 0.6,
      r: 2 + Math.random() * 3.5, color,
      life: 0.55 + Math.random() * 0.4, maxLife: 0.95,
    });
  }
}

// Circle-vs-grid collision: try the move, cancel any axis that would put
// the circle inside a wall. Keeps corridor sliding smooth.
function moveEntity(e, dx, dy, radius) {
  const tryPos = (nx, ny) => {
    const corners = [
      [nx - radius, ny - radius], [nx + radius, ny - radius],
      [nx - radius, ny + radius], [nx + radius, ny + radius],
    ];
    return corners.every(([cx, cy]) => !isWall(g.maze, Math.floor(cx), Math.floor(cy)));
  };
  if (tryPos(e.x + dx, e.y)) e.x += dx;
  if (tryPos(e.x, e.y + dy)) e.y += dy;
}

const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

function updatePlayer(dt) {
  const p = g.player;
  let dir = wantedDir(p.face);
  if (dir) { g.path = []; g.swipeDir = null; }
  else if (g.swipeDir) dir = g.swipeDir;
  p.moving = false;
  if (dir) {
    const [dx, dy] = DIRS[dir];
    p.face = dir;
    // Centre on the corridor axis so turns never snag on corners.
    if (dx !== 0) {
      const cy = Math.floor(p.y) + 0.5;
      p.y += Math.sign(cy - p.y) * Math.min(Math.abs(cy - p.y), PLAYER_SPEED * dt * 0.9);
    } else {
      const cx = Math.floor(p.x) + 0.5;
      p.x += Math.sign(cx - p.x) * Math.min(Math.abs(cx - p.x), PLAYER_SPEED * dt * 0.9);
    }
    moveEntity(p, dx * PLAYER_SPEED * dt, dy * PLAYER_SPEED * dt, PLAYER_RADIUS);
    p.moving = true;
  } else if (g.path.length) {
    const [tx, ty] = g.path[0];
    const gx = tx + 0.5, gy = ty + 0.5;
    const dx = gx - p.x, dy = gy - p.y;
    const d = Math.hypot(dx, dy);
    const step = PLAYER_SPEED * dt;
    if (d <= Math.max(step, 0.04)) {
      p.x = gx; p.y = gy;
      g.path.shift();
    } else {
      p.face = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
      moveEntity(p, dx / d * step, dy / d * step, PLAYER_RADIUS);
    }
    p.moving = true;
  }
  if (p.moving) {
    g.stepTimer -= dt;
    if (g.stepTimer <= 0) { sfx.step(); g.stepTimer = 0.24; }
  }
  collectPickups();
}

function collectPickups() {
  const p = g.player;
  const cellX = Math.floor(p.x), cellY = Math.floor(p.y);
  for (const gem of g.gems) {
    if (gem.taken || gem.x !== cellX || gem.y !== cellY) continue;
    gem.taken = true;
    g.gemsTaken++;
    g.gemStreak++;
    g.score += GEM_SCORE;
    burst(gem.x + 0.5, gem.y + 0.5, COLORS.gem, 14);
    sfx.gem(Math.min(g.gemStreak, 8));
    if (g.gemsTaken === g.gemsTotal) banner('Every gem gathered! +' + GEM_SCORE, COLORS.gem);
  }
  if (!g.key.taken && g.key.x === cellX && g.key.y === cellY) {
    g.key.taken = true;
    g.hasKey = true;
    g.score += KEY_SCORE;
    burst(g.key.x + 0.5, g.key.y + 0.5, COLORS.key, 22);
    banner('Golden key! The pink door is open', COLORS.key, 2.6);
    sfx.key();
  }
  if (g.door[0] === cellX && g.door[1] === cellY) {
    if (g.hasKey) clearLevel();
    else if (!g.doorNagAt || g.now - g.doorNagAt > 2.5) {
      g.doorNagAt = g.now;
      banner('Locked — find the golden key first', COLORS.door, 1.8);
      sfx.warn();
    }
  }
}

function clearLevel() {
  g.lastTimeBonus = Math.ceil(g.timeLeft) * TIME_BONUS_PER_SEC;
  g.score += LEVEL_BONUS + g.lastTimeBonus;
  saveBest();
  g.screen = 'clear';
  burst(g.player.x, g.player.y, COLORS.good, 40);
  sfx.door();
  sfx.clear();
}

function loseLife(reason) {
  g.lives--;
  g.flash = 0.4;
  burst(g.player.x, g.player.y, COLORS.bad, 26);
  sfx.hurt();
  if (g.lives <= 0) {
    g.overReason = reason;
    saveBest();
    g.screen = 'over';
    sfx.over();
    return;
  }
  banner(reason + '  ' + g.lives + (g.lives === 1 ? ' life' : ' lives') + ' left', COLORS.bad, 2.4);
  // Back to the entrance, key and gems kept, sentries sent home.
  g.player.x = 1.5; g.player.y = 1.5;
  g.path = []; g.swipeDir = null;
  g.invuln = 2.5;
  g.timeLeft = Math.max(g.timeLeft, 25);
  for (const s of g.sentries) { s.x = s.homeX + 0.5; s.y = s.homeY + 0.5; s.path = []; }
}

function updateSentries(dt) {
  const p = g.player;
  const pcx = Math.floor(p.x), pcy = Math.floor(p.y);
  const distFromPlayer = bfsDistances(g.maze, pcx, pcy);
  for (const s of g.sentries) {
    const scx = Math.floor(s.x), scy = Math.floor(s.y);
    const stepsAway = distFromPlayer[scy * g.maze.cols + scx];
    s.chasing = stepsAway >= 0 && stepsAway <= 7;
    s.repath -= dt;
    if (s.repath <= 0) {
      s.repath = s.chasing ? 0.35 : 1.4;
      if (s.chasing) {
        s.path = findPath(g.maze, scx, scy, pcx, pcy);
      } else {
        // Patrol: stroll to a random reachable cell a few steps away.
        const rng = makeRng(s.wanderSeed + Math.floor(g.now * 2));
        const near = [];
        for (let y = Math.max(1, scy - 6); y <= Math.min(g.maze.rows - 2, scy + 6); y++)
          for (let x = Math.max(1, scx - 6); x <= Math.min(g.maze.cols - 2, scx + 6); x++)
            if (!isWall(g.maze, x, y)) near.push([x, y]);
        const [tx, ty] = near[Math.floor(rng() * near.length)] || [scx, scy];
        s.path = findPath(g.maze, scx, scy, tx, ty);
      }
    }
    if (s.path.length) {
      const [tx, ty] = s.path[0];
      const gx = tx + 0.5, gy = ty + 0.5;
      const dx = gx - s.x, dy = gy - s.y;
      const d = Math.hypot(dx, dy);
      const speed = g.spec.sentrySpeed * (s.chasing ? 1.18 : 0.72);
      const step = speed * dt;
      if (d <= Math.max(step, 0.03)) { s.x = gx; s.y = gy; s.path.shift(); }
      else {
        s.lookX = dx / d; s.lookY = dy / d;
        moveEntity(s, dx / d * step, dy / d * step, SENTRY_RADIUS);
      }
    }
    const touch = Math.hypot(s.x - p.x, s.y - p.y);
    if (touch < PLAYER_RADIUS + SENTRY_RADIUS + 0.06 && g.invuln <= 0 && g.screen === 'play') {
      loseLife('A sentry snuffed your lantern!');
      return;
    }
  }
}

function handleTap(x, y) {
  unlockAudio();
  if (g.screen === 'title') { sfx.click(); startRun(); return; }
  if (g.screen === 'clear') { sfx.click(); startLevel(g.level + 1); return; }
  if (g.screen === 'over') { sfx.click(); startRun(); return; }
  if (g.screen === 'paused') { g.screen = 'play'; return; }
  // D-pad first, then click-to-pathfind on the board.
  for (const zone of g.dpadZones) {
    if (Math.hypot(x - zone.x, y - zone.y) <= zone.r) {
      g.swipeDir = zone.dir;
      g.path = [];
      return;
    }
  }
  const { cell, ox, oy } = g.layout || boardLayout(g.maze);
  const cx = Math.floor((x - ox) / cell), cy = Math.floor((y - oy) / cell);
  if (cx >= 0 && cy >= 0 && cx < g.maze.cols && cy < g.maze.rows && !isWall(g.maze, cx, cy)) {
    g.path = findPath(g.maze, Math.floor(g.player.x), Math.floor(g.player.y), cx, cy);
    g.swipeDir = null;
  }
}

function handleKey(name) {
  unlockAudio();
  if (name === 'mute') { g.muted = toggleMute(); return; }
  if (name === 'pause') {
    if (g.screen === 'play') g.screen = 'paused';
    else if (g.screen === 'paused') g.screen = 'play';
    return;
  }
  if (name === 'restart' && (g.screen === 'play' || g.screen === 'paused')) {
    startRun();
    return;
  }
  if (name === 'confirm') {
    if (g.screen === 'title' || g.screen === 'over') startRun();
    else if (g.screen === 'clear') startLevel(g.level + 1);
    else if (g.screen === 'paused') g.screen = 'play';
  }
}

function update(dt) {
  g.now += dt;
  g.flash = Math.max(0, g.flash - dt * 1.4);
  g.invuln = Math.max(0, g.invuln - dt);
  for (const p of g.particles) {
    p.life -= dt;
    p.x += p.vx * dt; p.y += p.vy * dt;
    p.vy += 2.4 * dt;
  }
  g.particles = g.particles.filter((p) => p.life > 0);
  while (input.events.length) {
    const ev = input.events.shift();
    if (ev.type === 'tap') handleTap(ev.x, ev.y);
    else if (ev.type === 'swipe') {
      unlockAudio();
      if (g.screen === 'play') { g.swipeDir = ev.dir; g.path = []; }
    } else if (ev.type === 'key') handleKey(ev.name);
  }
  if (g.screen !== 'play') return;
  g.timeLeft -= dt;
  const secs = Math.ceil(g.timeLeft);
  if (secs <= 10 && secs > 0 && secs !== g.warnedAt) { g.warnedAt = secs; sfx.warn(); }
  if (g.timeLeft <= 0) { loseLife('The lantern clock ran out!'); return; }
  updatePlayer(dt);
  if (g.screen === 'play') updateSentries(dt);
}

function draw() {
  ctx.fillStyle = COLORS.bg;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  drawHud(ctx, g);
  drawMaze(ctx, g);
  drawBanner(ctx, g);
  if (g.screen === 'play' || g.screen === 'paused') drawDpad(ctx, g);
  if (g.screen === 'title') drawTitle(ctx, g);
  else if (g.screen === 'clear' || g.screen === 'over') drawEndScreen(ctx, g);
  else if (g.screen === 'paused') drawPaused(ctx, g);
}

// Screenshot staging: ?shot=play|clear|over|title builds a deterministic,
// representative state so the maker's screenshots are real renders of play.
function stageShot() {
  startRun();
  if (shotMode === 'title') { g.screen = 'title'; return; }
  // Walk the player partway to the key and take a couple of gems on paper.
  const path = findPath(g.maze, 1, 1, g.key.x, g.key.y);
  const hop = path[Math.min(path.length - 1, Math.floor(path.length * 0.45))] || [1, 1];
  g.player.x = hop[0] + 0.5; g.player.y = hop[1] + 0.5;
  g.path = path.slice(Math.floor(path.length * 0.45) + 1, Math.floor(path.length * 0.45) + 9);
  g.gems.slice(0, 3).forEach((gem) => { gem.taken = true; });
  g.gemsTaken = 3;
  g.score = 3 * GEM_SCORE;
  g.timeLeft = 64;
  g.invuln = 999; // staging: the parked sentry must not catch us mid-shot
  // Park one sentry nearby, mid-chase, for drama.
  if (g.sentries[0] && path.length > 8) {
    const near = path[Math.floor(path.length * 0.45) + 8];
    if (near) {
      g.sentries[0].x = near[0] + 0.5;
      g.sentries[0].y = near[1] + 0.5;
      g.sentries[0].chasing = true;
    }
  }
  burst(g.player.x, g.player.y, COLORS.gem, 10);
  if (shotMode === 'clear') {
    g.hasKey = true; g.key.taken = true;
    g.gems.forEach((gem) => { gem.taken = true; });
    g.gemsTaken = g.gemsTotal;
    g.score = 1450; g.lastTimeBonus = 320; g.lives = 2;
    g.screen = 'clear';
  } else if (shotMode === 'over') {
    g.score = 850; g.lives = 0; g.lastTimeBonus = 0;
    g.overReason = 'A sentry snuffed your lantern!';
    g.screen = 'over';
  } else {
    banner('Key ahead — sentry behind you!', COLORS.key, 99);
  }
}

if (shotMode) stageShot();
else { startLevel(1); g.screen = 'title'; }

// Exposed for automated play-testing (headless checks drive the real game).
window.__labyrinth = g;
window.__labyrinthStart = startRun;

let last = performance.now();
function frame(t) {
  const dt = Math.min(0.05, (t - last) / 1000);
  last = t;
  update(dt);
  draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
