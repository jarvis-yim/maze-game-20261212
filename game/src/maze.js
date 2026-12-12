// Maze generation and pathfinding.
// A recursive-backtracker carves a perfect maze on the odd lattice, then a
// few extra walls are knocked down so chases have loops to escape through.

export function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return function next() {
    s ^= s << 13; s >>>= 0;
    s ^= s >> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}

export const WALL = 1;
export const FLOOR = 0;

export function generateMaze(cols, rows, rng) {
  const grid = new Uint8Array(cols * rows).fill(WALL);
  const at = (x, y) => y * cols + x;
  const stack = [[1, 1]];
  grid[at(1, 1)] = FLOOR;
  const dirs = [[2, 0], [-2, 0], [0, 2], [0, -2]];
  while (stack.length) {
    const [cx, cy] = stack[stack.length - 1];
    const options = [];
    for (const [dx, dy] of dirs) {
      const nx = cx + dx, ny = cy + dy;
      if (nx > 0 && ny > 0 && nx < cols - 1 && ny < rows - 1 && grid[at(nx, ny)] === WALL) {
        options.push([nx, ny, cx + dx / 2, cy + dy / 2]);
      }
    }
    if (!options.length) { stack.pop(); continue; }
    const [nx, ny, wx, wy] = options[Math.floor(rng() * options.length)];
    grid[at(wx, wy)] = FLOOR;
    grid[at(nx, ny)] = FLOOR;
    stack.push([nx, ny]);
  }
  // Knock down ~7% of interior walls that separate two floors: loops make
  // sentry dodging fair instead of a dead-end death sentence.
  for (let y = 1; y < rows - 1; y++) {
    for (let x = 1; x < cols - 1; x++) {
      if (grid[at(x, y)] !== WALL) continue;
      const horiz = grid[at(x - 1, y)] === FLOOR && grid[at(x + 1, y)] === FLOOR;
      const vert = grid[at(x, y - 1)] === FLOOR && grid[at(x, y + 1)] === FLOOR;
      if ((horiz || vert) && rng() < 0.07) grid[at(x, y)] = FLOOR;
    }
  }
  return { cols, rows, grid };
}

export function isWall(maze, x, y) {
  if (x < 0 || y < 0 || x >= maze.cols || y >= maze.rows) return true;
  return maze.grid[y * maze.cols + x] === WALL;
}

export function floorCells(maze) {
  const cells = [];
  for (let y = 0; y < maze.rows; y++)
    for (let x = 0; x < maze.cols; x++)
      if (!isWall(maze, x, y)) cells.push([x, y]);
  return cells;
}

// Breadth-first distances from (sx, sy) over floor cells; -1 = unreachable.
export function bfsDistances(maze, sx, sy) {
  const dist = new Int32Array(maze.cols * maze.rows).fill(-1);
  const queue = [[sx, sy]];
  dist[sy * maze.cols + sx] = 0;
  for (let head = 0; head < queue.length; head++) {
    const [x, y] = queue[head];
    const d = dist[y * maze.cols + x] + 1;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (isWall(maze, nx, ny)) continue;
      if (dist[ny * maze.cols + nx] !== -1) continue;
      dist[ny * maze.cols + nx] = d;
      queue.push([nx, ny]);
    }
  }
  return dist;
}

// Shortest cell path from (sx, sy) to (tx, ty), excluding the start cell.
// Returns [] when already there or when no route exists.
export function findPath(maze, sx, sy, tx, ty) {
  if (sx === tx && sy === ty) return [];
  if (isWall(maze, tx, ty)) return [];
  const prev = new Int32Array(maze.cols * maze.rows).fill(-2);
  const queue = [[sx, sy]];
  prev[sy * maze.cols + sx] = -1;
  for (let head = 0; head < queue.length; head++) {
    const [x, y] = queue[head];
    if (x === tx && y === ty) break;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (isWall(maze, nx, ny)) continue;
      if (prev[ny * maze.cols + nx] !== -2) continue;
      prev[ny * maze.cols + nx] = y * maze.cols + x;
      queue.push([nx, ny]);
    }
  }
  if (prev[ty * maze.cols + tx] === -2) return [];
  const path = [];
  let cur = ty * maze.cols + tx;
  while (cur !== -1 && cur !== sy * maze.cols + sx) {
    path.push([cur % maze.cols, Math.floor(cur / maze.cols)]);
    cur = prev[cur];
  }
  path.reverse();
  return path;
}

// Pick `count` floor cells at least `minDist` steps from the start and not
// on top of each other or of the `avoid` set ("x,y" strings). Farthest-ish
// cells are preferred so pickups reward exploring the whole maze.
export function scatterCells(maze, dist, count, minDist, avoid, rng) {
  const cells = floorCells(maze).filter(([x, y]) => {
    const d = dist[y * maze.cols + x];
    return d >= minDist && !avoid.has(x + ',' + y);
  });
  cells.sort((a, b) => dist[b[1] * maze.cols + b[0]] - dist[a[1] * maze.cols + a[0]]);
  const picked = [];
  const pool = cells.slice(0, Math.max(count * 6, count));
  while (picked.length < count && pool.length) {
    const i = Math.floor(rng() * pool.length);
    const cell = pool.splice(i, 1)[0];
    if (picked.some(([px, py]) => Math.abs(px - cell[0]) + Math.abs(py - cell[1]) < 3)) continue;
    picked.push(cell);
  }
  return picked;
}

export function farthestCell(maze, dist) {
  let best = [1, 1], bestD = -1;
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      const d = dist[y * maze.cols + x];
      if (d > bestD) { bestD = d; best = [x, y]; }
    }
  }
  return best;
}
