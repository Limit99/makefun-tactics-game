// Renderer: painted canvas board (terrain, overlays, class-silhouette units),
// title/mission-select, victory/defeat and help screens. Pure canvas 2D, no
// images — every tree, wall and horned helm is drawn from shapes.
import { BOARD, VIEW, CLASSES } from './config.js';
import { MISSIONS } from './maps.js';
import { attackRing, unitAt } from './pathfinding.js';
import { drawTopBar, drawSidePanel, drawBottomStrip, drawButton, roundRect, wrapText, INK, GOLD } from './panels.js';

export const tileCenter = (x, y) => ({
  x: BOARD.x + x * BOARD.tile + BOARD.tile / 2,
  y: BOARD.y + y * BOARD.tile + BOARD.tile / 2,
});

// Deterministic per-tile hash so decoration is stable between frames.
function hash(x, y, salt = 0) {
  let h = (x * 374761393 + y * 668265263 + salt * 974634211) >>> 0;
  h = Math.imul(h ^ (h >> 13), 1274126177);
  return ((h ^ (h >> 16)) >>> 0) / 4294967296;
}

const TILE_COLORS = {
  '.': ['#7d9b5e', '#749155'], '=': ['#c2a878', '#b89e6e'], F: ['#5d7f4c', '#557547'],
  H: ['#a98f5f', '#9f8557'], '~': ['#2e6f8e', '#2a6684'], B: ['#a87f52', '#9d764b'],
  '#': ['#8d9299', '#82878e'], '^': ['#6e7278', '#64686e'],
};

function drawTerrainTile(ctx, world, x, y) {
  const { tile } = BOARD;
  const px = BOARD.x + x * tile;
  const py = BOARD.y + y * tile;
  const ch = world.grid[y][x];
  const colors = TILE_COLORS[ch] ?? TILE_COLORS['.'];
  ctx.fillStyle = colors[(x + y) % 2];
  ctx.fillRect(px, py, tile, tile);
  ctx.strokeStyle = 'rgba(20,40,30,0.18)';
  ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, tile - 1, tile - 1);
  const cx = px + tile / 2;
  const cy = py + tile / 2;

  if (ch === '.' || ch === '=') {
    ctx.fillStyle = ch === '.' ? 'rgba(46,90,40,0.5)' : 'rgba(120,95,55,0.55)';
    for (let i = 0; i < 4; i += 1) {
      const gx = px + 8 + hash(x, y, i) * (tile - 16);
      const gy = py + 10 + hash(x, y, i + 9) * (tile - 18);
      ctx.fillRect(gx, gy, 2.4, 6);
      ctx.fillRect(gx + 4, gy + 2, 2.4, 5);
    }
    if (ch === '=') {
      ctx.strokeStyle = 'rgba(110,85,50,0.6)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(px + 4, cy - 9); ctx.lineTo(px + tile - 4, cy - 9);
      ctx.moveTo(px + 4, cy + 11); ctx.lineTo(px + tile - 4, cy + 11);
      ctx.stroke();
    }
  } else if (ch === 'F') {
    const trees = [[-13, 4, 1], [11, -2, 1.15], [0, 12, 0.85]];
    for (const [ox, oy, s] of trees) {
      const tx = cx + ox;
      const ty = cy + oy;
      ctx.fillStyle = '#5a4030';
      ctx.fillRect(tx - 2.4 * s, ty + 8 * s, 4.8 * s, 9 * s);
      ctx.fillStyle = '#1e4d3a';
      for (let layer = 0; layer < 3; layer += 1) {
        const w = (17 - layer * 4.4) * s;
        const topY = ty - 20 * s + layer * 9 * s;
        ctx.beginPath();
        ctx.moveTo(tx - w / 2, topY + 13 * s);
        ctx.lineTo(tx, topY);
        ctx.lineTo(tx + w / 2, topY + 13 * s);
        ctx.closePath();
        ctx.fill();
      }
      ctx.fillStyle = 'rgba(126,200,140,0.35)';
      ctx.beginPath();
      ctx.moveTo(tx - 4 * s, ty - 8 * s);
      ctx.lineTo(tx, ty - 20 * s);
      ctx.lineTo(tx + 4 * s, ty - 8 * s);
      ctx.closePath();
      ctx.fill();
    }
  } else if (ch === 'H') {
    ctx.fillStyle = '#8a6f45';
    ctx.beginPath();
    ctx.moveTo(px + 5, py + tile - 8);
    ctx.quadraticCurveTo(cx, py + 4, px + tile - 5, py + tile - 8);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#b39a68';
    ctx.beginPath();
    ctx.moveTo(px + 15, py + tile - 8);
    ctx.quadraticCurveTo(cx, py + 14, px + tile - 15, py + tile - 8);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(90,70,40,0.7)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx - 9, py + 22); ctx.lineTo(cx - 2, py + 15); ctx.lineTo(cx + 6, py + 21);
    ctx.stroke();
  } else if (ch === '~') {
    const wave = Math.sin(world.time * 2 + x * 1.3 + y) * 3;
    ctx.strokeStyle = 'rgba(190,235,255,0.75)';
    ctx.lineWidth = 2.4;
    for (let row = 0; row < 3; row += 1) {
      const wy = py + 14 + row * 16;
      ctx.beginPath();
      ctx.moveTo(px + 7, wy);
      ctx.quadraticCurveTo(px + 18 + wave, wy - 5, px + 29, wy);
      ctx.quadraticCurveTo(px + 40 - wave, wy + 5, px + tile - 7, wy);
      ctx.stroke();
    }
  } else if (ch === 'B') {
    ctx.fillStyle = '#2e6f8e';
    ctx.fillRect(px, py, tile, tile);
    ctx.fillStyle = '#b08a5a';
    ctx.fillRect(px, py + 8, tile, tile - 16);
    ctx.strokeStyle = '#7a5a38';
    ctx.lineWidth = 2;
    for (let i = 0; i <= 4; i += 1) {
      ctx.beginPath();
      ctx.moveTo(px + 3 + i * 13, py + 8);
      ctx.lineTo(px + 3 + i * 13, py + tile - 8);
      ctx.stroke();
    }
    ctx.fillStyle = '#6e4f30';
    ctx.fillRect(px, py + 4, tile, 5);
    ctx.fillRect(px, py + tile - 9, tile, 5);
  } else if (ch === '#') {
    ctx.fillStyle = '#9aa0a6';
    ctx.fillRect(px + 3, py + 10, tile - 6, tile - 14);
    ctx.fillStyle = '#7c8288';
    for (let i = 0; i < 4; i += 1) ctx.fillRect(px + 4 + i * 14, py + 3, 9, 11);
    ctx.strokeStyle = 'rgba(50,55,60,0.65)';
    ctx.lineWidth = 1.6;
    ctx.strokeRect(px + 3.5, py + 10.5, tile - 7, tile - 15);
    ctx.beginPath();
    ctx.moveTo(px + 3, py + 26); ctx.lineTo(px + tile - 3, py + 26);
    ctx.moveTo(px + 3, py + 41); ctx.lineTo(px + tile - 3, py + 41);
    ctx.moveTo(cx, py + 10); ctx.lineTo(cx, py + 26);
    ctx.moveTo(px + 17, py + 26); ctx.lineTo(px + 17, py + 41);
    ctx.moveTo(px + tile - 17, py + 41); ctx.lineTo(px + tile - 17, py + tile - 4);
    ctx.stroke();
  } else if (ch === '^') {
    ctx.fillStyle = '#565b61';
    ctx.beginPath();
    ctx.moveTo(px + 2, py + tile - 4);
    ctx.lineTo(cx - 6, py + 6);
    ctx.lineTo(cx + 12, py + tile - 4);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#787e85';
    ctx.beginPath();
    ctx.moveTo(px + 22, py + tile - 4);
    ctx.lineTo(cx + 12, py + 14);
    ctx.lineTo(px + tile - 2, py + tile - 4);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#eef4f6';
    ctx.beginPath();
    ctx.moveTo(cx - 11, py + 16);
    ctx.lineTo(cx - 6, py + 6);
    ctx.lineTo(cx - 1, py + 16);
    ctx.lineTo(cx - 6, py + 13);
    ctx.closePath();
    ctx.fill();
  }
}

/**
 * One unit figure, centered at (cx, cy) with feet near cy+18*scale. Class gear
 * gives each silhouette a distinct read: shield, spear, bow, staff, daggers…
 */
export function drawFigure(ctx, unit, cx, cy, scale = 1) {
  const s = scale * (unit.boss ? 1.22 : 1);
  const flip = unit.facing.x < 0 ? -1 : 1;
  ctx.save();
  ctx.translate(cx, cy);
  // Shadow + team ring.
  ctx.fillStyle = 'rgba(0,0,0,0.32)';
  ctx.beginPath();
  ctx.ellipse(0, 19 * s, 16 * s, 5.5 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = unit.side === 'player' ? '#37c8d9' : '#e05252';
  ctx.lineWidth = 2.6 * s;
  ctx.beginPath();
  ctx.ellipse(0, 19 * s, 16 * s, 5.5 * s, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.scale(flip * s, s);
  ctx.lineJoin = 'round';

  if (unit.cls === 'wolf') {
    ctx.fillStyle = unit.color;
    ctx.beginPath(); ctx.ellipse(0, 2, 19, 10, 0, 0, Math.PI * 2); ctx.fill(); // body
    ctx.beginPath(); ctx.ellipse(17, -6, 9, 7.5, 0, 0, Math.PI * 2); ctx.fill(); // head
    ctx.fillStyle = '#43434d';
    ctx.beginPath(); // snout
    ctx.moveTo(22, -8); ctx.lineTo(31, -3); ctx.lineTo(22, 0); ctx.closePath(); ctx.fill();
    ctx.beginPath(); // ears
    ctx.moveTo(10, -11); ctx.lineTo(13, -19); ctx.lineTo(16, -11); ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(16, -12); ctx.lineTo(20, -19); ctx.lineTo(22, -11); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = unit.color; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-17, -2); ctx.quadraticCurveTo(-27, -8, -25, -16); ctx.stroke(); // tail
    ctx.lineWidth = 4.6;
    for (const lx of [-12, -5, 8, 14]) {
      ctx.beginPath(); ctx.moveTo(lx, 8); ctx.lineTo(lx, 19); ctx.stroke();
    }
    ctx.fillStyle = '#e05252';
    ctx.fillRect(8, -9, 5, 9); // collar
    ctx.beginPath(); ctx.arc(19, -8, 1.8, 0, Math.PI * 2); ctx.fill(); // eye
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.moveTo(27, -2); ctx.lineTo(29, 2); ctx.lineTo(25, 1); ctx.closePath(); ctx.fill(); // fang
    ctx.restore();
    return;
  }

  // Cloak / body.
  ctx.fillStyle = unit.color;
  ctx.beginPath();
  ctx.moveTo(-11, 19);
  ctx.quadraticCurveTo(-13, -2, -8, -9);
  ctx.lineTo(8, -9);
  ctx.quadraticCurveTo(13, -2, 11, 19);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(10,20,22,0.55)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  // Trim sash.
  ctx.fillStyle = unit.trim;
  ctx.fillRect(-8.5, 3, 17, 3.4);
  // Head.
  ctx.fillStyle = '#e8b98d';
  ctx.beginPath(); ctx.arc(0, -15, 7.6, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(90,55,30,0.5)';
  ctx.lineWidth = 1.1;
  ctx.stroke();

  const steel = '#c8d2d8';
  const darkSteel = '#8d979e';
  ctx.lineCap = 'round';

  switch (unit.cls) {
    case 'knight': {
      ctx.fillStyle = steel; // helm dome + visor
      ctx.beginPath(); ctx.arc(0, -16, 8.4, Math.PI, 0); ctx.fill();
      ctx.fillRect(-8.4, -16, 16.8, 5);
      ctx.fillStyle = '#2b3438'; ctx.fillRect(1, -14.5, 6.5, 2.2);
      ctx.fillStyle = '#e05252'; // plume
      ctx.beginPath(); ctx.moveTo(-2, -24); ctx.quadraticCurveTo(-11, -26, -12, -17);
      ctx.quadraticCurveTo(-6, -20, -2, -19); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#2e7f86'; // shield with banner diamond
      ctx.beginPath();
      ctx.moveTo(9, -6); ctx.lineTo(20, -6); ctx.lineTo(20, 8);
      ctx.quadraticCurveTo(20, 16, 14.5, 19); ctx.quadraticCurveTo(9, 16, 9, 8);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = GOLD; ctx.lineWidth = 1.8; ctx.stroke();
      ctx.fillStyle = GOLD;
      ctx.beginPath(); ctx.moveTo(14.5, -1); ctx.lineTo(18, 5); ctx.lineTo(14.5, 11);
      ctx.lineTo(11, 5); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = steel; ctx.lineWidth = 3.4; // sword
      ctx.beginPath(); ctx.moveTo(-10, 2); ctx.lineTo(-19, -13); ctx.stroke();
      ctx.strokeStyle = GOLD; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.moveTo(-13.5, -2); ctx.lineTo(-8, -5); ctx.stroke();
      break;
    }
    case 'spearman': {
      ctx.fillStyle = '#3f8f5f'; // cap
      ctx.beginPath(); ctx.arc(0, -16.5, 8, Math.PI, 0); ctx.fill();
      ctx.fillRect(-8, -17, 19, 3);
      ctx.strokeStyle = '#7a5a38'; ctx.lineWidth = 3; // long spear
      ctx.beginPath(); ctx.moveTo(13, 17); ctx.lineTo(19, -27); ctx.stroke();
      ctx.fillStyle = steel;
      ctx.beginPath(); ctx.moveTo(19, -34); ctx.lineTo(15.6, -25); ctx.lineTo(22.4, -25);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#8a6f45'; // round shield
      ctx.beginPath(); ctx.arc(-11, 4, 8.5, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#5a4630'; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = steel;
      ctx.beginPath(); ctx.arc(-11, 4, 3, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'archer': {
      ctx.fillStyle = '#55702e'; // hood
      ctx.beginPath(); ctx.arc(0, -15, 9, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-9, -15); ctx.lineTo(-6, -4); ctx.lineTo(-2, -12); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#7a5a38'; ctx.lineWidth = 3.2; // bow
      ctx.beginPath(); ctx.arc(14, -2, 15, -Math.PI * 0.42, Math.PI * 0.42); ctx.stroke();
      ctx.strokeStyle = '#e8dcc0'; ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(14 + 15 * Math.cos(-Math.PI * 0.42), -2 + 15 * Math.sin(-Math.PI * 0.42));
      ctx.lineTo(9, -2);
      ctx.lineTo(14 + 15 * Math.cos(Math.PI * 0.42), -2 + 15 * Math.sin(Math.PI * 0.42));
      ctx.stroke();
      ctx.strokeStyle = '#c8a878'; ctx.lineWidth = 2; // arrow
      ctx.beginPath(); ctx.moveTo(4, -2); ctx.lineTo(24, -2); ctx.stroke();
      ctx.fillStyle = '#6e4f30'; // quiver
      ctx.save(); ctx.translate(-11, -2); ctx.rotate(0.35); ctx.fillRect(-3, -9, 6, 16); ctx.restore();
      break;
    }
    case 'mage': {
      ctx.fillStyle = '#43347e'; // pointed hat
      ctx.beginPath(); ctx.moveTo(-10, -18); ctx.lineTo(3, -38); ctx.lineTo(9, -18);
      ctx.closePath(); ctx.fill();
      ctx.fillRect(-11, -19.5, 22, 3.6);
      ctx.fillStyle = GOLD;
      ctx.beginPath(); ctx.arc(3, -38, 2.6, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#5a4030'; ctx.lineWidth = 3.2; // staff
      ctx.beginPath(); ctx.moveTo(14, 18); ctx.lineTo(16, -22); ctx.stroke();
      const glow = ctx.createRadialGradient(16, -26, 1, 16, -26, 10);
      glow.addColorStop(0, 'rgba(255,210,120,0.95)');
      glow.addColorStop(1, 'rgba(255,140,50,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(16, -26, 10, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffb347';
      ctx.beginPath(); ctx.arc(16, -26, 4.4, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'healer': {
      ctx.fillStyle = '#f3e5c3'; // veil
      ctx.beginPath(); ctx.arc(0, -15, 9.4, Math.PI, 0); ctx.fill();
      ctx.fillRect(-9.4, -15, 4.6, 13); ctx.fillRect(4.8, -15, 4.6, 13);
      ctx.fillStyle = GOLD; // circlet + chest cross
      ctx.fillRect(-8, -20, 16, 3);
      ctx.fillRect(-1.8, -4, 3.6, 11); ctx.fillRect(-5, -0.5, 10, 3.6);
      ctx.strokeStyle = '#7a5a38'; ctx.lineWidth = 3; // mace
      ctx.beginPath(); ctx.moveTo(12, 10); ctx.lineTo(17, -8); ctx.stroke();
      ctx.fillStyle = steel;
      ctx.beginPath(); ctx.arc(17.6, -11, 5, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'rogue': {
      ctx.fillStyle = '#263238'; // hood + mask
      ctx.beginPath(); ctx.arc(0, -15, 9.2, Math.PI, 0); ctx.fill();
      ctx.fillRect(-8, -15, 16, 7);
      ctx.fillStyle = '#e8b98d'; ctx.fillRect(-5, -16.5, 11, 3.4); // eye slit skin
      ctx.fillStyle = '#1a1a1a';
      ctx.fillRect(1.5, -15.6, 2.2, 2); ctx.fillRect(-4, -15.6, 2.2, 2);
      ctx.strokeStyle = steel; ctx.lineWidth = 3; // twin daggers
      ctx.beginPath(); ctx.moveTo(10, 4); ctx.lineTo(20, -6); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-10, 4); ctx.lineTo(-19, -4); ctx.stroke();
      ctx.fillStyle = '#e05252'; // scarf
      ctx.beginPath(); ctx.moveTo(-7, -8); ctx.lineTo(-16, 2); ctx.lineTo(-8, 3);
      ctx.closePath(); ctx.fill();
      break;
    }
    case 'brute': {
      ctx.fillStyle = '#d89a6a'; // bare head, bigger shoulders
      ctx.beginPath(); ctx.arc(0, -16, 8.6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#3a2a20';
      ctx.fillRect(-8.6, -24, 17.2, 5);
      ctx.fillStyle = unit.color;
      ctx.beginPath(); ctx.ellipse(-12, -6, 8, 6.5, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(12, -6, 8, 6.5, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#5a4030'; ctx.lineWidth = 5; // club
      ctx.beginPath(); ctx.moveTo(15, 8); ctx.lineTo(24, -16); ctx.stroke();
      ctx.fillStyle = '#6e4f30';
      ctx.beginPath(); ctx.ellipse(25, -19, 5.5, 8, 0.4, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'crossbow': {
      ctx.fillStyle = '#5a4030';
      ctx.beginPath(); ctx.arc(0, -16.5, 8, Math.PI, 0); ctx.fill();
      ctx.fillRect(-8, -17, 18, 3);
      ctx.strokeStyle = '#4a3626'; ctx.lineWidth = 3.4; // crossbow
      ctx.beginPath(); ctx.moveTo(2, -2); ctx.lineTo(24, -2); ctx.stroke();
      ctx.lineWidth = 2.8;
      ctx.beginPath(); ctx.arc(22, -2, 11, -Math.PI * 0.45, Math.PI * 0.45); ctx.stroke();
      ctx.strokeStyle = '#e8dcc0'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(29.8, -9.8); ctx.lineTo(29.8, 5.8); ctx.stroke();
      break;
    }
    case 'cultist': case 'acolyte': {
      ctx.fillStyle = unit.cls === 'cultist' ? '#35204a' : '#4a3a2a'; // deep hood
      ctx.beginPath(); ctx.arc(0, -14, 9.6, Math.PI, 0); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-9.6, -14); ctx.lineTo(-7, -2); ctx.lineTo(-3, -12);
      ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(9.6, -14); ctx.lineTo(7, -2); ctx.lineTo(3, -12);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#3a2a20'; ctx.lineWidth = 3; // staff
      ctx.beginPath(); ctx.moveTo(14, 18); ctx.lineTo(15, -20); ctx.stroke();
      ctx.fillStyle = unit.cls === 'cultist' ? '#e05252' : '#ffb347';
      ctx.beginPath(); ctx.arc(15, -24, 4.2, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'warlord': {
      ctx.fillStyle = '#4a1420'; // cape
      ctx.beginPath(); ctx.moveTo(-9, -8); ctx.lineTo(-19, 20); ctx.lineTo(-6, 20);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = darkSteel; // horned helm
      ctx.beginPath(); ctx.arc(0, -16, 9, Math.PI, 0); ctx.fill();
      ctx.fillRect(-9, -16, 18, 6);
      ctx.fillStyle = '#2b3438'; ctx.fillRect(0, -14.5, 7.5, 2.4);
      ctx.strokeStyle = '#e8dcc0'; ctx.lineWidth = 3.6; // horns
      ctx.beginPath(); ctx.moveTo(-8, -20); ctx.quadraticCurveTo(-17, -24, -16, -32); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(8, -20); ctx.quadraticCurveTo(17, -24, 16, -32); ctx.stroke();
      ctx.strokeStyle = steel; ctx.lineWidth = 4.2; // greatsword
      ctx.beginPath(); ctx.moveTo(12, 6); ctx.lineTo(23, -22); ctx.stroke();
      ctx.strokeStyle = GOLD; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(8, -3); ctx.lineTo(16, 1); ctx.stroke();
      ctx.fillStyle = GOLD; // chest sigil
      ctx.beginPath(); ctx.moveTo(0, -5); ctx.lineTo(4.4, 1); ctx.lineTo(0, 7);
      ctx.lineTo(-4.4, 1); ctx.closePath(); ctx.fill();
      break;
    }
    default: { // raider
      ctx.fillStyle = '#a33b47'; // bandana
      ctx.beginPath(); ctx.arc(0, -16.5, 8.2, Math.PI, 0); ctx.fill();
      ctx.fillRect(-8.2, -17.5, 16.4, 4);
      ctx.beginPath(); ctx.moveTo(-8, -15); ctx.lineTo(-14, -6); ctx.lineTo(-7, -7);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#7a5a38'; ctx.lineWidth = 3.2; // axe haft
      ctx.beginPath(); ctx.moveTo(11, 10); ctx.lineTo(18, -12); ctx.stroke();
      ctx.fillStyle = steel; // axe head
      ctx.beginPath(); ctx.moveTo(18, -16); ctx.quadraticCurveTo(28, -12, 26, -3);
      ctx.quadraticCurveTo(21, -6, 17, -6); ctx.closePath(); ctx.fill();
    }
  }
  ctx.restore();
}

function drawUnitOnBoard(ctx, world, unit) {
  const { tile } = BOARD;
  const cx = BOARD.x + (unit.drawX + unit.lungeX) * tile + tile / 2;
  const cy = BOARD.y + (unit.drawY + unit.lungeY) * tile + tile / 2 + 4;
  ctx.save();
  if (!unit.alive) ctx.globalAlpha = Math.max(0, 1 - unit.deathT);
  if (unit.acted && unit.alive && world.phase === 'player' && unit.side === 'player') {
    ctx.globalAlpha = 0.62;
  }
  const bob = unit.alive && !world.shotFreeze
    ? Math.sin(world.time * 2.4 + unit.id * 1.7) * 1.1 : 0;
  drawFigure(ctx, unit, cx, cy + bob, 1.02);
  if (unit.flash > 0) {
    ctx.globalAlpha = Math.min(0.75, unit.flash * 2);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(cx, cy - 4, 21, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.restore();
  if (!unit.alive) return;

  // HP bar + level badge above the head.
  const barW = 42;
  const bx = cx - barW / 2;
  const by = cy - 42;
  ctx.fillStyle = 'rgba(8,16,18,0.85)';
  ctx.fillRect(bx - 1.5, by - 1.5, barW + 3, 9);
  const frac = unit.hp / unit.maxHp;
  ctx.fillStyle = frac > 0.5 ? '#7ed957' : frac > 0.25 ? '#f2c14e' : '#e05252';
  ctx.fillRect(bx, by, barW * frac, 6);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 10.5px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${unit.hp}`, cx, by - 3);
  if (unit.side === 'player' && unit.level > 1) {
    ctx.fillStyle = GOLD;
    ctx.beginPath(); ctx.arc(bx + barW + 4, by + 3, 8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#2a1e08';
    ctx.font = 'bold 10px Georgia, serif';
    ctx.fillText(`${unit.level}`, bx + barW + 4, by + 6.5);
  }
  if (unit.boss) {
    ctx.fillStyle = GOLD;
    ctx.font = 'bold 12px Georgia, serif';
    ctx.fillText('★ VESSKAR ★', cx, by - 16);
  }
  if (unit.acted && unit.side === 'player' && world.phase === 'player') {
    ctx.fillStyle = '#8fe3a8';
    ctx.font = 'bold 19px Georgia, serif';
    ctx.fillText('✓', cx + 20, cy - 22);
  }
  if (unit.stun > 0) {
    ctx.fillStyle = '#9fd8e8';
    ctx.font = 'bold 16px Georgia, serif';
    const spin = world.shotFreeze ? 0 : world.time * 3;
    for (let i = 0; i < 3; i += 1) {
      const a = spin + (i * Math.PI * 2) / 3;
      ctx.fillText('✦', cx + Math.cos(a) * 15, cy - 34 + Math.sin(a) * 4);
    }
  }
  if (unit.brace > 0) {
    ctx.strokeStyle = '#9fd8e8';
    ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.arc(cx, cy - 2, 25, Math.PI * 0.15, Math.PI * 0.85, true); ctx.stroke();
  }
  if (unit.smoke > 0) {
    ctx.fillStyle = 'rgba(176,190,197,0.4)';
    for (const [ox, oy, r] of [[-14, 8, 13], [12, 10, 15], [0, 0, 16]]) {
      ctx.beginPath(); ctx.arc(cx + ox, cy + oy, r, 0, Math.PI * 2); ctx.fill();
    }
  }
}

function drawBoard(ctx, world) {
  const { tile, cols, rows } = BOARD;
  // Frame.
  ctx.save();
  roundRect(ctx, BOARD.x - 7, BOARD.y - 7, cols * tile + 14, rows * tile + 14, 12);
  ctx.fillStyle = '#3a2c1c';
  ctx.fill();
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.beginPath();
  ctx.rect(BOARD.x, BOARD.y, cols * tile, rows * tile);
  ctx.clip();
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < cols; x += 1) drawTerrainTile(ctx, world, x, y);
  }

  const unit = world.selected();
  const actionable = unit && unit.side === 'player' && !unit.acted && world.phase === 'player';

  // Move range (blue) first, then the attack-range ring (red) on top, so both
  // read at once where they overlap.
  if (actionable && world.mode === 'move') {
    for (const dest of world.moveTiles.values()) {
      if (dest.x === unit.x && dest.y === unit.y) continue;
      ctx.fillStyle = 'rgba(64,156,255,0.34)';
      ctx.fillRect(BOARD.x + dest.x * tile + 2, BOARD.y + dest.y * tile + 2, tile - 4, tile - 4);
      ctx.strokeStyle = 'rgba(170,220,255,0.8)';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(BOARD.x + dest.x * tile + 3, BOARD.y + dest.y * tile + 3, tile - 6, tile - 6);
    }
  }
  if (actionable && (world.mode === 'move' || world.mode === 'action')) {
    for (const t of attackRing(world, unit, unit.x, unit.y)) {
      ctx.fillStyle = 'rgba(224,60,60,0.30)';
      ctx.fillRect(BOARD.x + t.x * tile + 2, BOARD.y + t.y * tile + 2, tile - 4, tile - 4);
      ctx.strokeStyle = 'rgba(255,110,110,0.75)';
      ctx.lineWidth = 1.8;
      ctx.strokeRect(BOARD.x + t.x * tile + 3, BOARD.y + t.y * tile + 3, tile - 6, tile - 6);
    }
  }
  if (world.mode === 'ability') {
    for (const t of world.abilityTiles) {
      ctx.fillStyle = 'rgba(255,150,50,0.34)';
      ctx.fillRect(BOARD.x + t.x * tile + 2, BOARD.y + t.y * tile + 2, tile - 4, tile - 4);
      ctx.strokeStyle = 'rgba(255,190,90,0.9)';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(BOARD.x + t.x * tile + 3, BOARD.y + t.y * tile + 3, tile - 6, tile - 6);
    }
    // Fireball blast preview follows the cursor.
    if (unit?.ability?.kind === 'area' && world.hover
        && world.abilityTiles.some((t) => t.x === world.hover.x && t.y === world.hover.y)) {
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          const tx = world.hover.x + dx;
          const ty = world.hover.y + dy;
          if (tx < 0 || ty < 0 || tx >= cols || ty >= rows) continue;
          ctx.fillStyle = dx === 0 && dy === 0 ? 'rgba(255,90,40,0.62)' : 'rgba(255,120,40,0.48)';
          ctx.fillRect(BOARD.x + tx * tile + 1, BOARD.y + ty * tile + 1, tile - 2, tile - 2);
          ctx.strokeStyle = '#ffd27a';
          ctx.lineWidth = 2.2;
          ctx.strokeRect(BOARD.x + tx * tile + 2, BOARD.y + ty * tile + 2, tile - 4, tile - 4);
        }
      }
    }
  }

  // Path preview.
  if (world.pathPreview.length > 1) {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.setLineDash([2, 9]);
    ctx.beginPath();
    world.pathPreview.forEach((p, i) => {
      const c = tileCenter(p.x, p.y);
      if (i === 0) ctx.moveTo(c.x, c.y); else ctx.lineTo(c.x, c.y);
    });
    ctx.stroke();
    ctx.setLineDash([]);
    const end = tileCenter(world.pathPreview.at(-1).x, world.pathPreview.at(-1).y);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(end.x, end.y, 6, 0, Math.PI * 2); ctx.fill();
  }

  // Banner tile marker (hold mission).
  const banner = world.mission.bannerTile;
  if (banner) {
    const c = tileCenter(banner.x, banner.y);
    const pulse = world.shotFreeze ? 0.5 : 0.5 + 0.5 * Math.sin(world.time * 3.4);
    ctx.strokeStyle = `rgba(242,193,78,${0.55 + pulse * 0.45})`;
    ctx.lineWidth = 3.4;
    ctx.strokeRect(BOARD.x + banner.x * tile + 3, BOARD.y + banner.y * tile + 3, tile - 6, tile - 6);
    ctx.strokeStyle = '#5a4030';
    ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.moveTo(c.x - 14, c.y + 20); ctx.lineTo(c.x - 14, c.y - 30); ctx.stroke();
    ctx.fillStyle = '#2e7f86';
    ctx.beginPath();
    ctx.moveTo(c.x - 14, c.y - 30);
    ctx.lineTo(c.x + 12, c.y - 23);
    ctx.lineTo(c.x - 14, c.y - 15);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = GOLD;
    ctx.beginPath();
    ctx.moveTo(c.x - 6, c.y - 26); ctx.lineTo(c.x - 1, c.y - 22.5); ctx.lineTo(c.x - 6, c.y - 19);
    ctx.lineTo(c.x - 11, c.y - 22.5); ctx.closePath(); ctx.fill();
  }

  // Target reticles on enemies the selected hero can strike right now.
  if (actionable && (world.mode === 'move' || world.mode === 'action' || world.mode === 'ability')) {
    const range = world.mode === 'ability' && unit.ability?.kind === 'strike'
      ? unit.ability.range : unit.range;
    for (const enemy of world.units) {
      if (!enemy.alive || enemy.side !== 'enemy') continue;
      const d = Math.abs(enemy.x - unit.x) + Math.abs(enemy.y - unit.y);
      const maxR = range[1] + (unit.ranged && world.grid[unit.y][unit.x] === 'H' ? 1 : 0);
      if (d < range[0] || d > maxR) continue;
      const c = tileCenter(enemy.x, enemy.y);
      const r = 25 + (world.shotFreeze ? 0 : Math.sin(world.time * 5) * 2);
      ctx.strokeStyle = '#ff5252';
      ctx.lineWidth = 3;
      for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        ctx.beginPath();
        ctx.moveTo(c.x + sx * r, c.y + sy * r - sy * 11);
        ctx.lineTo(c.x + sx * r, c.y + sy * r);
        ctx.lineTo(c.x + sx * r - sx * 11, c.y + sy * r);
        ctx.stroke();
      }
    }
  }

  // Units, back row first.
  const sorted = world.units.slice().sort((a, b) => a.drawY - b.drawY);
  for (const u of sorted) drawUnitOnBoard(ctx, world, u);

  // Selected ring + hover + keyboard cursor.
  if (unit && unit.alive) {
    const c = tileCenter(unit.x, unit.y);
    const pulse = world.shotFreeze ? 0 : Math.sin(world.time * 5) * 2.2;
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.ellipse(c.x, c.y + 22, 25 + pulse, 9 + pulse * 0.35, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = GOLD;
    ctx.beginPath();
    ctx.moveTo(c.x - 8, c.y - 56 + pulse);
    ctx.lineTo(c.x + 8, c.y - 56 + pulse);
    ctx.lineTo(c.x, c.y - 45 + pulse);
    ctx.closePath(); ctx.fill();
  }
  if (world.hover && world.phase === 'player') {
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 2.4;
    ctx.strokeRect(BOARD.x + world.hover.x * tile + 1.5, BOARD.y + world.hover.y * tile + 1.5, tile - 3, tile - 3);
  }
  if (world.cursorVisible) {
    const cx = BOARD.x + world.cursor.x * tile;
    const cy = BOARD.y + world.cursor.y * tile;
    ctx.strokeStyle = '#9fd8e8';
    ctx.lineWidth = 3;
    for (const [sx, sy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      ctx.beginPath();
      ctx.moveTo(cx + sx * tile + (sx ? -13 : 13), cy + sy * tile + (sy ? -2 : 2));
      ctx.lineTo(cx + sx * tile + (sx ? -2 : 2), cy + sy * tile + (sy ? -2 : 2));
      ctx.lineTo(cx + sx * tile + (sx ? -2 : 2), cy + sy * tile + (sy ? -13 : 13));
      ctx.stroke();
    }
  }

  // Projectiles.
  for (const p of world.projectiles) {
    const k = Math.min(1, p.t / p.dur);
    const from = tileCenter(p.fromX, p.fromY);
    const to = tileCenter(p.toX, p.toY);
    const px = from.x + (to.x - from.x) * k;
    const py = from.y + (to.y - from.y) * k - Math.sin(k * Math.PI) * 46;
    if (p.kind === 'arrow') {
      const angle = Math.atan2(to.y - from.y - Math.cos(k * Math.PI) * 46, to.x - from.x);
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(angle);
      ctx.strokeStyle = '#e8dcc0';
      ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.moveTo(-11, 0); ctx.lineTo(11, 0); ctx.stroke();
      ctx.fillStyle = '#c8d2d8';
      ctx.beginPath(); ctx.moveTo(15, 0); ctx.lineTo(8, -3.4); ctx.lineTo(8, 3.4); ctx.closePath(); ctx.fill();
      ctx.restore();
    } else {
      const colors = p.kind === 'fireball' ? ['#fff3b0', '#ffb347', '#e05252'] : ['#e8c8ff', '#9b6dd6', '#5b4a9e'];
      colors.forEach((color, i) => {
        ctx.fillStyle = color;
        ctx.beginPath(); ctx.arc(px, py, 11 - i * 3.2, 0, Math.PI * 2); ctx.fill();
      });
    }
  }

  // Particles + floaters.
  for (const p of world.particles) {
    const c = tileCenter(p.x, p.y);
    ctx.globalAlpha = Math.max(0, 1 - p.t / p.dur);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(c.x, c.y, p.size, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.textAlign = 'center';
  for (const f of world.floaters) {
    const c = tileCenter(f.x, f.y);
    ctx.globalAlpha = world.shotFreeze ? 1 : Math.max(0, 1 - (f.t / f.dur) ** 2);
    ctx.font = `bold ${f.size}px Georgia, serif`;
    ctx.lineWidth = 4.5;
    ctx.strokeStyle = 'rgba(8,16,18,0.9)';
    ctx.strokeText(f.text, c.x, c.y);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, c.x, c.y);
  }
  ctx.globalAlpha = 1;
  ctx.restore();

  // Phase banner across the board.
  if (world.banner) {
    const b = world.banner;
    const alpha = world.shotFreeze ? 1
      : Math.min(1, b.t / 0.22, Math.max(0, (b.dur - b.t) / 0.35));
    ctx.save();
    ctx.globalAlpha = alpha;
    const bw = 560;
    const bx = BOARD.x + (BOARD.cols * BOARD.tile - bw) / 2;
    const by = BOARD.y + 168;
    roundRect(ctx, bx, by, bw, 96, 14);
    ctx.fillStyle = 'rgba(10,29,31,0.88)';
    ctx.fill();
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.fillStyle = GOLD;
    ctx.font = 'bold 40px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText(b.title, bx + bw / 2, by + 46);
    ctx.fillStyle = INK;
    ctx.font = '17px Georgia, serif';
    ctx.fillText(b.sub, bx + bw / 2, by + 76);
    ctx.restore();
  }
}

function drawMiniMap(ctx, mission, x, y, w) {
  const cell = w / BOARD.cols;
  const h = cell * BOARD.rows;
  for (let ty = 0; ty < BOARD.rows; ty += 1) {
    for (let tx = 0; tx < BOARD.cols; tx += 1) {
      const ch = mission.rows[ty][tx];
      ctx.fillStyle = (TILE_COLORS[ch] ?? TILE_COLORS['.'])[(tx + ty) % 2];
      ctx.fillRect(x + tx * cell, y + ty * cell, cell + 0.6, cell + 0.6);
    }
  }
  for (const [dx, dy] of mission.deploy) {
    ctx.fillStyle = '#37c8d9';
    ctx.beginPath(); ctx.arc(x + (dx + 0.5) * cell, y + (dy + 0.5) * cell, cell * 0.34, 0, Math.PI * 2); ctx.fill();
  }
  for (const e of mission.enemies) {
    ctx.fillStyle = e.cls === 'warlord' ? GOLD : '#e05252';
    ctx.beginPath(); ctx.arc(x + (e.x + 0.5) * cell, y + (e.y + 0.5) * cell, cell * (e.cls === 'warlord' ? 0.46 : 0.34), 0, Math.PI * 2); ctx.fill();
  }
  ctx.strokeStyle = 'rgba(243,229,195,0.5)';
  ctx.lineWidth = 1.4;
  ctx.strokeRect(x, y, w, h);
  return h;
}

function drawTitle(ctx, world) {
  // Dawn sky over the Ashwater valley.
  const sky = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  sky.addColorStop(0, '#0d2b33');
  sky.addColorStop(0.55, '#17505a');
  sky.addColorStop(0.8, '#c97e4a');
  sky.addColorStop(1, '#2a3d2e');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.fillStyle = 'rgba(255,214,140,0.9)';
  ctx.beginPath(); ctx.arc(1164, 396, 46, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,214,140,0.25)';
  ctx.beginPath(); ctx.arc(1164, 396, 78, 0, Math.PI * 2); ctx.fill();
  // Hills + treeline silhouettes.
  ctx.fillStyle = '#123a3a';
  ctx.beginPath();
  ctx.moveTo(0, 500);
  for (let x = 0; x <= 1280; x += 80) ctx.lineTo(x, 470 + Math.sin(x * 0.011) * 34);
  ctx.lineTo(1280, 720); ctx.lineTo(0, 720); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#0a2426';
  for (let i = 0; i < 46; i += 1) {
    const tx = hash(i, 7) * 1280;
    const th = 34 + hash(i, 8) * 44;
    ctx.beginPath();
    ctx.moveTo(tx - 13, 560); ctx.lineTo(tx, 560 - th); ctx.lineTo(tx + 13, 560);
    ctx.closePath(); ctx.fill();
  }

  // The ninth banner itself, planted left of the title.
  const poleX = 128;
  ctx.strokeStyle = '#4a3626';
  ctx.lineWidth = 7;
  ctx.beginPath(); ctx.moveTo(poleX, 470); ctx.lineTo(poleX, 96); ctx.stroke();
  ctx.fillStyle = GOLD;
  ctx.beginPath(); ctx.arc(poleX, 90, 9, 0, Math.PI * 2); ctx.fill();
  const wave = world.shotFreeze ? 6 : Math.sin(world.time * 2.2) * 7;
  ctx.fillStyle = '#2e7f86';
  ctx.beginPath();
  ctx.moveTo(poleX, 104);
  ctx.quadraticCurveTo(poleX + 120, 92 + wave, poleX + 238, 118 + wave);
  ctx.quadraticCurveTo(poleX + 120, 140 + wave, poleX, 196);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = GOLD;
  ctx.beginPath();
  ctx.moveTo(poleX + 96, 112 + wave * 0.6);
  ctx.lineTo(poleX + 128, 146 + wave * 0.6);
  ctx.lineTo(poleX + 96, 180 + wave * 0.6);
  ctx.lineTo(poleX + 64, 146 + wave * 0.6);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#2e7f86';
  ctx.font = 'bold 34px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('IX', poleX + 96, 159 + wave * 0.6);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 76px Georgia, serif';
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 4;
  ctx.fillText('THE NINTH BANNER', 392, 168);
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  ctx.fillStyle = GOLD;
  ctx.font = 'italic 25px Georgia, serif';
  ctx.fillText('Eight banners burned. Yours still flies. A turn-based tactics campaign.', 396, 208);
  ctx.fillStyle = INK;
  ctx.font = '18px Georgia, serif';
  wrapText(ctx, 'Command six heroes — knight, spear, bow, fire, mend and shadow — across three missions. ' +
    'Blue tiles are movement, the red ring is your attack range, and every strike shows its hit chance, ' +
    'damage and counter before you commit. Forest covers, hills reach, forts heal, rivers block.',
    396, 242, 830, 25, 3);

  // Squad row.
  const squadCls = ['knight', 'spearman', 'archer', 'mage', 'healer', 'rogue'];
  squadCls.forEach((cls, i) => {
    const fake = {
      cls, side: 'player', color: CLASSES[cls].color, trim: CLASSES[cls].trim,
      facing: { x: 1, y: 0 }, boss: false,
    };
    const cx = 448 + i * 128;
    drawFigure(ctx, fake, cx, 392, 1.35);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 15px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText(CLASSES[cls].name, cx, 448);
    ctx.textAlign = 'left';
  });

  // Mission cards.
  MISSIONS.forEach((mission, i) => {
    const x = 64 + i * 400;
    const y = 478;
    const w = 368;
    const h = 196;
    const locked = i + 1 > world.unlocked;
    const hovered = world.missionHover === i && !locked;
    roundRect(ctx, x, y, w, h, 14);
    ctx.fillStyle = locked ? 'rgba(16,32,36,0.92)' : hovered ? 'rgba(23,69,74,0.96)' : 'rgba(18,46,51,0.94)';
    ctx.fill();
    ctx.strokeStyle = hovered ? GOLD : '#3f7d84';
    ctx.lineWidth = hovered ? 3 : 1.8;
    ctx.stroke();
    drawMiniMap(ctx, mission, x + 16, y + 52, 168);
    ctx.fillStyle = locked ? '#7d8a8d' : GOLD;
    ctx.font = 'bold 19px Georgia, serif';
    ctx.fillText(mission.title.replace('Mission ', '').toUpperCase(), x + 16, y + 34);
    ctx.fillStyle = locked ? '#7d8a8d' : INK;
    ctx.font = '14.5px Georgia, serif';
    wrapText(ctx, locked ? 'Win the previous mission to unlock.' : mission.objective,
      x + 198, y + 74, w - 214, 19, 5);
    ctx.font = '16px Georgia, serif';
    ctx.fillStyle = GOLD;
    ctx.fillText('★'.repeat(mission.difficulty) + '☆'.repeat(3 - mission.difficulty), x + 198, y + 176);
    ctx.fillStyle = '#9fd8e8';
    ctx.font = 'bold 14px Georgia, serif';
    ctx.fillText(locked ? 'LOCKED' : '▶ PLAY', x + 262, y + 176);
    world.buttons.push({ name: `mission-${i}`, x, y, w, h, enabled: !locked });
  });

  ctx.fillStyle = 'rgba(243,229,195,0.85)';
  ctx.font = '14.5px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('Click a mission or press 1 / 2 / 3 · Enter starts · H help · M mute · Heroes keep their levels between missions',
    VIEW.width / 2, 704);
  ctx.textAlign = 'left';
}

function drawEndScreen(ctx, world) {
  drawBoard(ctx, world);
  drawTopBar(ctx, world, drawFigure);
  drawSidePanel(ctx, world, drawFigure);
  drawBottomStrip(ctx, world);
  const result = world.result;
  ctx.save();
  ctx.fillStyle = 'rgba(6,18,20,0.72)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const w = 640;
  const h = 566;
  const x = (VIEW.width - w) / 2;
  const y = (VIEW.height - h) / 2;
  roundRect(ctx, x, y, w, h, 18);
  ctx.fillStyle = '#122e33';
  ctx.fill();
  ctx.strokeStyle = result.won ? GOLD : '#a33b47';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = result.won ? GOLD : '#ff9d9d';
  ctx.font = 'bold 58px Georgia, serif';
  ctx.fillText(result.won ? 'VICTORY' : 'DEFEAT', VIEW.width / 2, y + 72);
  ctx.fillStyle = INK;
  ctx.font = 'italic 19px Georgia, serif';
  ctx.fillText(result.won ? 'The ninth banner still flies.' : world.defeatReason || 'The banner falls.',
    VIEW.width / 2, y + 104);
  if (result.won) {
    ctx.font = '54px Georgia, serif';
    for (let i = 0; i < 3; i += 1) {
      ctx.fillStyle = i < result.stars ? GOLD : '#44565c';
      ctx.fillText('★', VIEW.width / 2 + (i - 1) * 74, y + 160);
    }
  }
  ctx.fillStyle = '#cfe3d8';
  ctx.font = '18px Georgia, serif';
  const stats = [
    [`Turns taken`, `${result.turns}`],
    [`Heroes standing`, `${result.heroesAlive} / ${result.heroesTotal}`],
    [`Enemies defeated`, `${result.kills}`],
    [`Damage dealt`, `${result.damageDealt}`],
    [`Heals cast`, `${result.heals}`],
  ];
  stats.forEach(([label, value], i) => {
    const sy = y + 198 + i * 28;
    ctx.textAlign = 'left';
    ctx.fillText(label, x + 150, sy);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(value, x + w - 150, sy);
    ctx.fillStyle = '#cfe3d8';
  });
  ctx.textAlign = 'left';
  ctx.fillStyle = GOLD;
  ctx.font = 'bold 15px Georgia, serif';
  ctx.fillText('SQUAD', x + 150, y + 356);
  ctx.font = '15px Georgia, serif';
  result.xpLines.forEach((line, i) => {
    ctx.fillStyle = line.alive ? INK : '#7d8a8d';
    ctx.fillText(`${line.name} (${line.cls}) — Lv ${line.level} · ${line.xp}/100 XP${line.alive ? '' : ' · fallen'}`,
      x + 150, y + 380 + i * 21);
  });
  const hasNext = result.won && world.missionIndex < MISSIONS.length - 1;
  if (hasNext) {
    drawButton(ctx, world, 'next', x + 47, y + h - 68, 200, 48, 'Next Mission ▶',
      { primary: true, fontSize: 19 });
    drawButton(ctx, world, 'retry', x + 263, y + h - 68, 180, 48, 'Replay', { fontSize: 18 });
    drawButton(ctx, world, 'title', x + 459, y + h - 68, 134, 48, 'Title', { fontSize: 18 });
  } else {
    drawButton(ctx, world, 'retry', x + 120, y + h - 68, 220, 48,
      result.won ? 'Replay' : 'Retry Mission', { primary: true, fontSize: 18 });
    drawButton(ctx, world, 'title', x + 360, y + h - 68, 160, 48, 'Title', { fontSize: 18 });
  }
  ctx.restore();
}

function drawHelp(ctx, world) {
  ctx.save();
  ctx.fillStyle = 'rgba(6,18,20,0.78)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const w = 980;
  const h = 600;
  const x = (VIEW.width - w) / 2;
  const y = (VIEW.height - h) / 2;
  roundRect(ctx, x, y, w, h, 16);
  ctx.fillStyle = '#122e33';
  ctx.fill();
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 2.4;
  ctx.stroke();
  ctx.fillStyle = GOLD;
  ctx.font = 'bold 34px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText('HOW TO COMMAND THE NINTH BANNER', x + 36, y + 52);

  ctx.fillStyle = INK;
  ctx.font = 'bold 19px Georgia, serif';
  ctx.fillText('Terrain', x + 36, y + 96);
  const terrainRows = [
    ['F', 'Forest — cover: +20 evade, +1 defense, costs 2 movement'],
    ['H', 'Hill — high ground: +2 damage, +1 range for ranged, +1 defense'],
    ['#', 'Fort — +3 defense, +10 evade, heals 4 HP at turn start'],
    ['~', 'River / Peak — impassable. Bridges and roads are plain ground'],
  ];
  terrainRows.forEach(([ch, text], i) => {
    const ty = y + 112 + i * 40;
    ctx.fillStyle = (TILE_COLORS[ch])[0];
    ctx.fillRect(x + 36, ty - 20, 30, 30);
    ctx.strokeStyle = '#3f7d84';
    ctx.strokeRect(x + 36, ty - 20, 30, 30);
    ctx.fillStyle = '#cfe3d8';
    ctx.font = '16.5px Georgia, serif';
    ctx.fillText(text, x + 80, ty + 2);
  });

  ctx.fillStyle = INK;
  ctx.font = 'bold 19px Georgia, serif';
  ctx.fillText('Your six heroes', x + 36, y + 296);
  const heroRows = [
    ['knight', 'Ser Aldric, Knight — Shield Bash stuns'],
    ['spearman', 'Mira, Spearman — range 1-2, Brace counters hard'],
    ['archer', 'Tamsin, Archer — range 2-3, Longshot reaches 4'],
    ['mage', 'Orin, Mage — Fireball burns a 3×3 area'],
    ['healer', 'Sister Wren, Healer — Mend restores 13 HP'],
    ['rogue', 'Kip, Rogue — moves 7, Backstab +5 from behind'],
  ];
  heroRows.forEach(([cls, text], i) => {
    const ty = y + 330 + i * 38;
    drawFigure(ctx, {
      cls, side: 'player', color: CLASSES[cls].color, trim: CLASSES[cls].trim,
      facing: { x: 1, y: 0 }, boss: false,
    }, x + 58, ty - 6, 0.82);
    ctx.fillStyle = '#cfe3d8';
    ctx.font = '16.5px Georgia, serif';
    ctx.fillText(text, x + 96, ty);
  });

  const rx = x + 560;
  ctx.fillStyle = INK;
  ctx.font = 'bold 19px Georgia, serif';
  ctx.fillText('Orders', rx, y + 96);
  ctx.fillStyle = '#cfe3d8';
  ctx.font = '16.5px Georgia, serif';
  const orders = [
    'Click hero → blue move tiles, red attack ring',
    'Hover an enemy → hit %, damage, counter',
    'Click enemy → strike. Undo before striking',
    'Ability button → then click the target',
    'END TURN (E) when every hero has acted',
    'Tab: next ready hero · Esc: cancel',
    'Arrows/WASD + Enter: keyboard cursor',
    'H: this help · M: mute · Speed: enemy 2×',
    '',
    'Enemies focus wounded heroes and hunt',
    'your healer — screen her with the Knight.',
    'Stunned units lose a turn. Units on forts',
    'heal. Heroes gain XP and levels that',
    'carry into the next mission.',
  ];
  orders.forEach((line, i) => ctx.fillText(line, rx, y + 126 + i * 27));

  drawButton(ctx, world, 'close-help', x + w - 210, y + h - 70, 170, 48, 'Close (H)',
    { primary: true, fontSize: 18 });
  ctx.restore();
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  function resize() {
    const scale = Math.min(window.innerWidth / VIEW.width, window.innerHeight / VIEW.height);
    canvas.width = VIEW.width;
    canvas.height = VIEW.height;
    canvas.style.width = `${Math.floor(VIEW.width * scale)}px`;
    canvas.style.height = `${Math.floor(VIEW.height * scale)}px`;
  }
  window.addEventListener('resize', resize);
  resize();

  return {
    draw(world) {
      world.buttons = [];
      ctx.fillStyle = '#0d2426';
      ctx.fillRect(0, 0, VIEW.width, VIEW.height);
      if (world.screen === 'title') {
        drawTitle(ctx, world);
      } else if (world.screen === 'victory' || world.screen === 'defeat') {
        drawEndScreen(ctx, world);
      } else {
        drawTopBar(ctx, world, drawFigure);
        drawBoard(ctx, world);
        drawSidePanel(ctx, world, drawFigure);
        drawBottomStrip(ctx, world);
      }
      if (world.helpOpen) drawHelp(ctx, world);
    },
  };
}
