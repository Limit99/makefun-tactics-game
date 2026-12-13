// Grid movement: Dijkstra over terrain costs. Enemy-occupied tiles block passage,
// friendly tiles can be passed through but not stopped on. Also plain BFS distance
// fields the AI uses to walk toward a target.
import { BOARD, TERRAIN } from './config.js';

export const key = (x, y) => `${x},${y}`;
export const inBoard = (x, y) => x >= 0 && y >= 0 && x < BOARD.cols && y < BOARD.rows;
export const manhattan = (ax, ay, bx, by) => Math.abs(ax - bx) + Math.abs(ay - by);

export function terrainAt(world, x, y) {
  if (!inBoard(x, y)) return TERRAIN['^'];
  return TERRAIN[world.grid[y][x]] ?? TERRAIN['.'];
}
export function terrainCharAt(world, x, y) {
  return inBoard(x, y) ? world.grid[y][x] : '^';
}
export function unitAt(world, x, y) {
  return world.units.find((u) => u.alive && u.x === x && u.y === y) ?? null;
}

/**
 * Every tile `unit` can stop on this turn, with the cheapest path to each.
 * Returns a Map key -> {x, y, cost, path:[{x,y}...]} including the start tile.
 */
export function reachableTiles(world, unit) {
  const best = new Map();
  const start = { x: unit.x, y: unit.y, cost: 0, path: [{ x: unit.x, y: unit.y }] };
  best.set(key(unit.x, unit.y), start);
  const frontier = [start];
  while (frontier.length) {
    frontier.sort((a, b) => a.cost - b.cost);
    const node = frontier.shift();
    if (best.get(key(node.x, node.y)).cost < node.cost) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = node.x + dx;
      const ny = node.y + dy;
      if (!inBoard(nx, ny)) continue;
      const terrain = terrainAt(world, nx, ny);
      if (terrain.moveCost === null) continue;
      const occupant = unitAt(world, nx, ny);
      if (occupant && occupant.side !== unit.side) continue; // cannot pass enemies
      const cost = node.cost + terrain.moveCost;
      if (cost > unit.mov) continue;
      const existing = best.get(key(nx, ny));
      if (existing && existing.cost <= cost) continue;
      const entry = { x: nx, y: ny, cost, path: [...node.path, { x: nx, y: ny }] };
      best.set(key(nx, ny), entry);
      frontier.push(entry);
    }
  }
  // Friendly-occupied tiles are pass-through only, never a stopping tile.
  for (const [k, entry] of [...best]) {
    const occupant = unitAt(world, entry.x, entry.y);
    if (occupant && occupant !== unit) best.delete(k);
  }
  return best;
}

/**
 * Tiles from which `unit` could attack something, if it stands at (x, y):
 * the Manhattan ring of its weapon range, widened by hill range bonus for ranged.
 */
export function attackRing(world, unit, x, y, rangeOverride = null) {
  const [min, max] = rangeOverride ?? effectiveRange(world, unit, x, y);
  const tiles = [];
  for (let ty = 0; ty < BOARD.rows; ty += 1) {
    for (let tx = 0; tx < BOARD.cols; tx += 1) {
      const d = manhattan(x, y, tx, ty);
      if (d >= min && d <= max) tiles.push({ x: tx, y: ty });
    }
  }
  return tiles;
}

/** Weapon range from a tile: ranged units on a hill reach one tile farther. */
export function effectiveRange(world, unit, x, y, rangeOverride = null) {
  const base = rangeOverride ?? unit.range;
  const bonus = unit.ranged ? terrainAt(world, x, y).rangeBonus : 0;
  return [base[0], base[1] + bonus];
}

export function inRange(world, unit, fromX, fromY, target, rangeOverride = null) {
  const [min, max] = effectiveRange(world, unit, fromX, fromY, rangeOverride);
  const d = manhattan(fromX, fromY, target.x, target.y);
  return d >= min && d <= max;
}

/**
 * Distance field from a set of goal tiles over passable terrain (ignoring units),
 * used by the AI to head for the banner fort or the nearest hero.
 */
export function distanceField(world, goals) {
  const dist = new Map();
  const queue = [];
  for (const g of goals) {
    if (!inBoard(g.x, g.y)) continue;
    dist.set(key(g.x, g.y), 0);
    queue.push(g);
  }
  while (queue.length) {
    const node = queue.shift();
    const d = dist.get(key(node.x, node.y));
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = node.x + dx;
      const ny = node.y + dy;
      if (!inBoard(nx, ny) || dist.has(key(nx, ny))) continue;
      const terrain = terrainAt(world, nx, ny);
      if (terrain.moveCost === null) continue;
      dist.set(key(nx, ny), d + terrain.moveCost);
      queue.push({ x: nx, y: ny });
    }
  }
  return dist;
}
