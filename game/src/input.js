// Keyboard, mouse and touch input, normalised into one small state object.
// Held directions are read every frame; taps (click / swipe / D-pad) are
// queued as events the main loop drains.

export const input = {
  held: new Set(),       // 'up' | 'down' | 'left' | 'right'
  events: [],            // {type:'tap', x, y} in canvas pixels, {type:'key', name}
};

const KEYMAP = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
};

export function attachInput(canvas, viewW, viewH) {
  window.addEventListener('keydown', (e) => {
    const dir = KEYMAP[e.code];
    if (dir) { input.held.add(dir); e.preventDefault(); return; }
    if (e.code === 'Space' || e.code === 'Enter') {
      input.events.push({ type: 'key', name: 'confirm' });
      e.preventDefault();
    } else if (e.code === 'KeyP' || e.code === 'Escape') {
      input.events.push({ type: 'key', name: 'pause' });
    } else if (e.code === 'KeyM') {
      input.events.push({ type: 'key', name: 'mute' });
    } else if (e.code === 'KeyR') {
      input.events.push({ type: 'key', name: 'restart' });
    }
  });
  window.addEventListener('keyup', (e) => {
    const dir = KEYMAP[e.code];
    if (dir) input.held.delete(dir);
  });
  window.addEventListener('blur', () => input.held.clear());

  let touchStart = null;
  const toCanvas = (clientX, clientY) => {
    const r = canvas.getBoundingClientRect();
    return {
      x: (clientX - r.left) * viewW / r.width,
      y: (clientY - r.top) * viewH / r.height,
    };
  };
  canvas.addEventListener('pointerdown', (e) => {
    touchStart = { ...toCanvas(e.clientX, e.clientY), t: performance.now() };
  });
  canvas.addEventListener('pointerup', (e) => {
    if (!touchStart) return;
    const end = toCanvas(e.clientX, e.clientY);
    const dx = end.x - touchStart.x, dy = end.y - touchStart.y;
    const dist = Math.hypot(dx, dy);
    if (dist > 36) {
      // A swipe: steer in that direction until the next input.
      const dir = Math.abs(dx) > Math.abs(dy)
        ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
      input.events.push({ type: 'swipe', dir });
    } else {
      input.events.push({ type: 'tap', x: end.x, y: end.y });
    }
    touchStart = null;
  });
  canvas.addEventListener('pointercancel', () => { touchStart = null; });
}

// The direction the player currently wants, or null. The most recently
// pressed axis wins when both are held, which feels right in corridors.
export function wantedDir(lastDir) {
  const h = input.held;
  if (!h.size) return null;
  if (lastDir && h.has(lastDir)) return lastDir;
  for (const d of ['up', 'down', 'left', 'right']) if (h.has(d)) return d;
  return null;
}
