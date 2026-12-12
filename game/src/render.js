// All drawing: scoreboard, maze, lantern glow, characters and screens.
// Pure presentation — it reads game state and never mutates it.

import { VIEW_W, VIEW_H, HUD_H, COLORS } from './config.js';
import { isWall } from './maze.js';

// Layout of the maze board inside the canvas for a given maze size.
export function boardLayout(maze) {
  const availW = VIEW_W - 48, availH = VIEW_H - HUD_H - 36;
  const cell = Math.floor(Math.min(availW / maze.cols, availH / maze.rows));
  return {
    cell,
    ox: Math.round((VIEW_W - cell * maze.cols) / 2),
    oy: HUD_H + Math.round((availH - cell * maze.rows) / 2) + 8,
  };
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, str, x, y, size, color, align, weight) {
  ctx.font = (weight || 700) + ' ' + size + 'px "Trebuchet MS", Verdana, sans-serif';
  ctx.textAlign = align || 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

export function drawHud(ctx, g) {
  ctx.fillStyle = '#0d1126';
  ctx.fillRect(0, 0, VIEW_W, HUD_H);
  ctx.fillStyle = COLORS.wallEdge;
  ctx.fillRect(0, HUD_H - 3, VIEW_W, 3);
  text(ctx, 'LANTERN LABYRINTH', 28, 30, 25, COLORS.gold);
  text(ctx, 'Level ' + g.level + ' · ' + g.spec.name, 28, 64, 19, COLORS.dim, 'left', 600);

  const stats = [
    ['SCORE', String(g.score), COLORS.text],
    ['BEST', String(g.best), COLORS.dim],
    ['GEMS', g.gemsTaken + '/' + g.gemsTotal, COLORS.gem],
    ['KEY', g.hasKey ? 'HELD' : '—', g.hasKey ? COLORS.key : COLORS.dim],
  ];
  let x = 470;
  for (const [label, value, color] of stats) {
    text(ctx, label, x, 26, 15, COLORS.dim, 'left', 700);
    text(ctx, value, x, 60, 30, color);
    x += label === 'SCORE' ? 170 : 128;
  }
  // Lantern clock: big seconds, red and pulsing under fifteen.
  const secs = Math.max(0, Math.ceil(g.timeLeft));
  const urgent = secs <= 15 && g.screen === 'play';
  const pulse = urgent ? 1 + Math.sin(g.now * 10) * 0.08 : 1;
  ctx.save();
  ctx.translate(1035, 46);
  ctx.scale(pulse, pulse);
  text(ctx, 'TIME', 0, -22, 15, COLORS.dim, 'center');
  text(ctx, secs + 's', 0, 14, 36, urgent ? COLORS.bad : COLORS.text, 'center');
  ctx.restore();
  // Lives as little lanterns.
  text(ctx, 'LIVES', 1150, 24, 15, COLORS.dim, 'left');
  for (let i = 0; i < 3; i++) {
    drawLantern(ctx, 1162 + i * 36, 60, 13, i < g.lives, g.now);
  }
  if (g.muted) text(ctx, 'MUTED (M)', VIEW_W - 28, HUD_H - 16, 14, COLORS.bad, 'right');
}

function drawLantern(ctx, x, y, r, lit, now) {
  ctx.save();
  ctx.translate(x, y);
  if (lit) {
    const glow = ctx.createRadialGradient(0, 0, 1, 0, 0, r * 2.4);
    glow.addColorStop(0, 'rgba(255,209,102,.55)');
    glow.addColorStop(1, 'rgba(255,209,102,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(0, 0, r * 2.4, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = lit ? COLORS.gold : '#39406b';
  roundRect(ctx, -r * 0.62, -r, r * 1.24, r * 2, r * 0.4); ctx.fill();
  ctx.fillStyle = lit ? '#fff3c4' : '#232947';
  const flicker = lit ? Math.sin(now * 9 + x) * r * 0.06 : 0;
  ctx.beginPath();
  ctx.ellipse(0, flicker, r * 0.34, r * 0.55, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function drawMaze(ctx, g) {
  const { maze } = g;
  const { cell, ox, oy } = boardLayout(maze);
  g.layout = { cell, ox, oy };
  // Floor checkerboard.
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      if (isWall(maze, x, y)) continue;
      ctx.fillStyle = (x + y) % 2 ? COLORS.floorA : COLORS.floorB;
      ctx.fillRect(ox + x * cell, oy + y * cell, cell, cell);
    }
  }
  // Exit door cell glows behind its arch.
  const [dx, dy] = g.door;
  const doorPulse = 0.55 + Math.sin(g.now * 3.2) * 0.2;
  ctx.fillStyle = g.hasKey
    ? 'rgba(123,241,168,' + doorPulse + ')'
    : 'rgba(244,114,182,' + doorPulse * 0.7 + ')';
  ctx.fillRect(ox + dx * cell, oy + dy * cell, cell, cell);
  // Walls with a lit top edge so corridors read at a glance.
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      if (!isWall(maze, x, y)) continue;
      const px = ox + x * cell, py = oy + y * cell;
      ctx.fillStyle = COLORS.wallFace;
      ctx.fillRect(px, py, cell, cell);
      ctx.fillStyle = COLORS.wallTop;
      const lip = Math.max(3, cell * 0.22);
      ctx.fillRect(px, py, cell, lip);
      if (!isWall(maze, x, y + 1)) {
        ctx.fillStyle = 'rgba(0,0,0,.35)';
        ctx.fillRect(px, py + cell - 3, cell, 3);
      }
    }
  }
  drawDoor(ctx, g, ox + (dx + 0.5) * cell, oy + (dy + 0.5) * cell, cell);
  for (const gem of g.gems) {
    if (gem.taken) continue;
    drawGem(ctx, ox + (gem.x + 0.5) * cell, oy + (gem.y + 0.5) * cell, cell, g.now + gem.x);
  }
  if (!g.key.taken) {
    drawKey(ctx, ox + (g.key.x + 0.5) * cell, oy + (g.key.y + 0.5) * cell, cell, g.now);
  }
  // Click-to-path trail.
  if (g.path && g.path.length) {
    ctx.fillStyle = 'rgba(255,209,102,.5)';
    for (const [px, py] of g.path) {
      ctx.beginPath();
      ctx.arc(ox + (px + 0.5) * cell, oy + (py + 0.5) * cell, Math.max(2.5, cell * 0.09), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  for (const s of g.sentries) {
    drawSentry(ctx, ox + s.x * cell, oy + s.y * cell, cell, s, g.now);
  }
  if (!(g.invuln > 0 && g.invuln < 3 && Math.floor(g.now * 10) % 2 === 0)) {
    drawPlayer(ctx, ox + g.player.x * cell, oy + g.player.y * cell, cell, g);
  }
  // Lantern light: darkness gathers away from the player.
  const px = ox + g.player.x * cell, py = oy + g.player.y * cell;
  const dark = ctx.createRadialGradient(px, py, cell * 3.2, px, py, cell * 11);
  dark.addColorStop(0, 'rgba(5,6,18,0)');
  dark.addColorStop(1, 'rgba(5,6,18,.30)');
  ctx.fillStyle = dark;
  ctx.fillRect(ox, oy, cell * maze.cols, cell * maze.rows);
  // Particles (gem sparkles, hurt flash motes).
  for (const p of g.particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(ox + p.x * cell, oy + p.y * cell, p.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  if (g.flash > 0) {
    ctx.fillStyle = 'rgba(255,56,96,' + Math.min(0.35, g.flash) + ')';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }
}

function drawDoor(ctx, g, x, y, cell) {
  const w = cell * 0.72, h = cell * 0.92;
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = g.hasKey ? '#14532d' : '#500f38';
  roundRect(ctx, -w / 2, -h / 2, w, h, w * 0.45); ctx.fill();
  ctx.strokeStyle = g.hasKey ? COLORS.good : COLORS.door;
  ctx.lineWidth = Math.max(2, cell * 0.09);
  roundRect(ctx, -w / 2, -h / 2, w, h, w * 0.45); ctx.stroke();
  ctx.fillStyle = g.hasKey ? COLORS.good : COLORS.door;
  ctx.beginPath(); ctx.arc(w * 0.24, 0, Math.max(2.5, cell * 0.1), 0, Math.PI * 2); ctx.fill();
  if (!g.hasKey) {
    // A bold keyhole so "locked" reads instantly.
    ctx.fillStyle = '#ffd6ec';
    ctx.beginPath(); ctx.arc(0, -cell * 0.08, cell * 0.13, 0, Math.PI * 2); ctx.fill();
    ctx.fillRect(-cell * 0.06, -cell * 0.05, cell * 0.12, cell * 0.3);
  } else {
    text(ctx, 'EXIT', 0, -h / 2 - cell * 0.28, Math.max(13, cell * 0.42), COLORS.good, 'center');
  }
  ctx.restore();
}

function drawGem(ctx, x, y, cell, now) {
  const bob = Math.sin(now * 3.4) * cell * 0.06;
  const r = cell * 0.30;
  ctx.save();
  ctx.translate(x, y + bob);
  ctx.rotate(Math.sin(now * 2.2) * 0.25);
  const glow = ctx.createRadialGradient(0, 0, 1, 0, 0, r * 2.1);
  glow.addColorStop(0, 'rgba(94,234,212,.5)');
  glow.addColorStop(1, 'rgba(94,234,212,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(0, 0, r * 2.1, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = COLORS.gem;
  ctx.beginPath();
  ctx.moveTo(0, -r); ctx.lineTo(r * 0.75, 0); ctx.lineTo(0, r); ctx.lineTo(-r * 0.75, 0);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.75)';
  ctx.beginPath();
  ctx.moveTo(0, -r); ctx.lineTo(r * 0.38, -r * 0.1); ctx.lineTo(0, r * 0.25); ctx.lineTo(-r * 0.38, -r * 0.1);
  ctx.closePath(); ctx.fill();
  ctx.restore();
}

function drawKey(ctx, x, y, cell, now) {
  const bob = Math.sin(now * 3) * cell * 0.07;
  ctx.save();
  ctx.translate(x, y + bob);
  ctx.rotate(-0.6 + Math.sin(now * 2) * 0.12);
  const glow = ctx.createRadialGradient(0, 0, 1, 0, 0, cell * 0.85);
  glow.addColorStop(0, 'rgba(255,183,3,.55)');
  glow.addColorStop(1, 'rgba(255,183,3,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(0, 0, cell * 0.85, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = COLORS.key;
  ctx.lineWidth = Math.max(3, cell * 0.13);
  ctx.beginPath(); ctx.arc(-cell * 0.22, 0, cell * 0.2, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-cell * 0.05, 0); ctx.lineTo(cell * 0.42, 0);
  ctx.moveTo(cell * 0.26, 0); ctx.lineTo(cell * 0.26, cell * 0.2);
  ctx.moveTo(cell * 0.42, 0); ctx.lineTo(cell * 0.42, cell * 0.26);
  ctx.stroke();
  ctx.restore();
}

function drawPlayer(ctx, x, y, cell, g) {
  const r = cell * 0.34;
  const bob = g.player.moving ? Math.abs(Math.sin(g.now * 14)) * cell * 0.05 : 0;
  ctx.save();
  ctx.translate(x, y - bob);
  // Soft shadow.
  ctx.fillStyle = 'rgba(0,0,0,.35)';
  ctx.beginPath(); ctx.ellipse(0, r * 1.05 + bob, r * 0.9, r * 0.32, 0, 0, Math.PI * 2); ctx.fill();
  // Coat: a rounded cloak in ember orange.
  ctx.fillStyle = COLORS.playerCoat;
  ctx.beginPath();
  ctx.moveTo(0, -r * 1.15);
  ctx.quadraticCurveTo(r * 1.05, -r * 0.2, r * 0.85, r * 1.05);
  ctx.quadraticCurveTo(0, r * 1.3, -r * 0.85, r * 1.05);
  ctx.quadraticCurveTo(-r * 1.05, -r * 0.2, 0, -r * 1.15);
  ctx.fill();
  // Face and hood.
  ctx.fillStyle = COLORS.player;
  ctx.beginPath(); ctx.arc(0, -r * 0.45, r * 0.58, 0, Math.PI * 2); ctx.fill();
  const look = { up: [0, -0.14], down: [0, 0.14], left: [-0.16, 0], right: [0.16, 0] }[g.player.face] || [0, 0.1];
  ctx.fillStyle = '#26304f';
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.arc((s * 0.22 + look[0]) * r, (-0.48 + look[1]) * r, r * 0.11, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = '#26304f';
  ctx.lineWidth = Math.max(1.6, r * 0.09);
  ctx.beginPath(); ctx.arc(look[0] * r, -r * 0.28, r * 0.2, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
  // The lantern, held out toward the facing side.
  const side = g.player.face === 'left' ? -1 : 1;
  drawLantern(ctx, side * r * 1.05, r * 0.25, r * 0.42, true, g.now);
  ctx.restore();
}

function drawSentry(ctx, x, y, cell, s, now) {
  const r = cell * 0.36;
  const hover = Math.sin(now * 4 + s.phase) * cell * 0.05;
  ctx.save();
  ctx.translate(x, y + hover);
  ctx.fillStyle = 'rgba(0,0,0,.35)';
  ctx.beginPath(); ctx.ellipse(0, r * 1.25 - hover, r * 0.85, r * 0.3, 0, 0, Math.PI * 2); ctx.fill();
  // Wraith body with a tattered hem.
  const grad = ctx.createLinearGradient(0, -r * 1.3, 0, r * 1.3);
  grad.addColorStop(0, s.chasing ? '#e879f9' : COLORS.sentry);
  grad.addColorStop(1, '#5b21b6');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(-r, r * 1.1);
  ctx.quadraticCurveTo(-r * 1.1, -r * 1.25, 0, -r * 1.3);
  ctx.quadraticCurveTo(r * 1.1, -r * 1.25, r, r * 1.1);
  for (let i = 0; i < 4; i++) {
    const fx = r - (i + 0.5) * (2 * r / 4);
    ctx.lineTo(fx, r * (0.72 + (i % 2) * 0.22));
    ctx.lineTo(r - (i + 1) * (2 * r / 4), r * 1.1);
  }
  ctx.closePath(); ctx.fill();
  // One great eye, red when it has your scent.
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.ellipse(0, -r * 0.42, r * 0.46, r * 0.38, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = s.chasing ? COLORS.sentryEye : '#312e81';
  ctx.beginPath();
  ctx.arc(s.lookX * r * 0.18, -r * 0.42 + s.lookY * r * 0.14, r * 0.2, 0, Math.PI * 2);
  ctx.fill();
  if (s.chasing) {
    text(ctx, '!', 0, -r * 1.85, Math.max(16, cell * 0.55), COLORS.sentryEye, 'center');
  }
  ctx.restore();
}

function panel(ctx, w, h) {
  const x = (VIEW_W - w) / 2, y = (VIEW_H - h) / 2;
  ctx.fillStyle = 'rgba(6,8,20,.62)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.fillStyle = 'rgba(16,20,43,.96)';
  roundRect(ctx, x, y, w, h, 22); ctx.fill();
  ctx.strokeStyle = COLORS.wallEdge;
  ctx.lineWidth = 3;
  roundRect(ctx, x, y, w, h, 22); ctx.stroke();
  return { x, y };
}

export function drawTitle(ctx, g) {
  const { y } = panel(ctx, 860, 520);
  drawLantern(ctx, VIEW_W / 2 - 330, y + 108, 34, true, g.now);
  drawLantern(ctx, VIEW_W / 2 + 330, y + 108, 34, true, g.now + 2);
  text(ctx, 'LANTERN', VIEW_W / 2, y + 82, 76, COLORS.gold, 'center');
  text(ctx, 'LABYRINTH', VIEW_W / 2, y + 158, 76, COLORS.text, 'center');
  text(ctx, 'Find the golden key, gather the teal gems,', VIEW_W / 2, y + 228, 26, COLORS.dim, 'center', 600);
  text(ctx, 'and slip through the pink door — before the', VIEW_W / 2, y + 262, 26, COLORS.dim, 'center', 600);
  text(ctx, 'one-eyed sentries snuff your lantern out.', VIEW_W / 2, y + 296, 26, COLORS.dim, 'center', 600);
  ctx.globalAlpha = 0.72 + Math.sin(g.now * 4) * 0.28;
  text(ctx, 'PRESS ENTER OR TAP TO PLAY', VIEW_W / 2, y + 362, 32, COLORS.good, 'center');
  ctx.globalAlpha = 1;
  text(ctx, 'Arrows / WASD · click a corridor to pathfind · swipe on touch', VIEW_W / 2, y + 414, 21, COLORS.dim, 'center', 600);
  text(ctx, 'Best score ' + g.best + '   ·   5 halls, then deeper dark', VIEW_W / 2, y + 452, 21, COLORS.gold, 'center', 600);
}

export function drawBanner(ctx, g) {
  if (!g.banner || g.banner.until < g.now) return;
  const remain = g.banner.until - g.now;
  ctx.globalAlpha = Math.min(1, remain / 0.4);
  text(ctx, g.banner.text, VIEW_W / 2, HUD_H + 44, 40, g.banner.color || COLORS.gold, 'center');
  ctx.globalAlpha = 1;
}

export function drawEndScreen(ctx, g) {
  const won = g.screen === 'clear';
  const { y } = panel(ctx, 780, 470);
  if (g.screen === 'over') {
    text(ctx, 'THE LANTERN GUTTERS OUT', VIEW_W / 2, y + 92, 52, COLORS.bad, 'center');
    text(ctx, g.overReason || 'The sentries caught you.', VIEW_W / 2, y + 152, 26, COLORS.dim, 'center', 600);
  } else {
    text(ctx, 'LEVEL ' + g.level + ' CLEARED!', VIEW_W / 2, y + 92, 58, COLORS.good, 'center');
    text(ctx, 'The door swings shut behind you…', VIEW_W / 2, y + 152, 26, COLORS.dim, 'center', 600);
  }
  const rows = [
    ['Score', String(g.score)],
    ['Gems gathered', g.gemsTaken + ' / ' + g.gemsTotal],
    ['Time bonus', '+' + g.lastTimeBonus],
    ['Lives left', String(g.lives)],
    ['Best score', String(g.best)],
  ];
  rows.forEach(([label, value], i) => {
    text(ctx, label, VIEW_W / 2 - 190, y + 216 + i * 42, 25, COLORS.dim, 'left', 600);
    text(ctx, value, VIEW_W / 2 + 190, y + 216 + i * 42, 27, COLORS.text, 'right');
  });
  ctx.globalAlpha = 0.72 + Math.sin(g.now * 4) * 0.28;
  text(ctx, won ? 'ENTER — NEXT LEVEL' : 'ENTER — TRY AGAIN',
    VIEW_W / 2, y + 438, 30, COLORS.gold, 'center');
  ctx.globalAlpha = 1;
}

export function drawPaused(ctx, g) {
  const { y } = panel(ctx, 560, 300);
  text(ctx, 'PAUSED', VIEW_W / 2, y + 96, 58, COLORS.text, 'center');
  text(ctx, 'Score ' + g.score + ' · Level ' + g.level, VIEW_W / 2, y + 162, 26, COLORS.dim, 'center', 600);
  text(ctx, 'P or tap to resume · R to restart', VIEW_W / 2, y + 222, 23, COLORS.gold, 'center', 600);
}

// On-screen D-pad for touch, drawn bottom-right; returns its hit zones.
export function drawDpad(ctx, g) {
  const cx = VIEW_W - 118, cy = VIEW_H - 118, r = 34, gap = 72;
  const zones = {
    up: [cx, cy - gap], down: [cx, cy + gap],
    left: [cx - gap, cy], right: [cx + gap, cy],
  };
  ctx.save();
  ctx.globalAlpha = 0.34;
  for (const [dir, [x, y]] of Object.entries(zones)) {
    ctx.fillStyle = g.swipeDir === dir ? COLORS.gold : '#2c3870';
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate({ up: -Math.PI / 2, right: 0, down: Math.PI / 2, left: Math.PI }[dir]);
    ctx.beginPath();
    ctx.moveTo(14, 0); ctx.lineTo(-9, -12); ctx.lineTo(-9, 12);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  ctx.restore();
  g.dpadZones = Object.entries(zones).map(([dir, [x, y]]) => ({ dir, x, y, r: r + 8 }));
}
