// HUD panels: initiative bar, selected-unit card, action buttons, damage
// preview, battle log and the bottom objective strip. Every clickable thing
// registers itself in world.buttons so input (and playtests) can hit it.
import { BOARD, PANEL, TERRAIN, CLASSES } from './config.js';
import { terrainAt, unitAt } from './pathfinding.js';

export const INK = '#f3e5c3';
export const GOLD = '#f2c14e';
export const TEAL = '#2e7f86';

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function wrapText(ctx, text, x, y, maxWidth, lineHeight, maxLines = 3) {
  const words = String(text).split(' ');
  let line = '';
  let lines = 0;
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      ctx.fillText(line, x, y + lines * lineHeight);
      lines += 1;
      if (lines >= maxLines) return lines;
      line = word;
    } else {
      line = trial;
    }
  }
  if (line && lines < maxLines) {
    ctx.fillText(line, x, y + lines * lineHeight);
    lines += 1;
  }
  return lines;
}

/** Draw a button and register its hit-rect. Returns nothing; input dispatches by name. */
export function drawButton(ctx, world, name, x, y, w, h, label, opts = {}) {
  const enabled = opts.enabled !== false;
  const hovered = world.mouse && world.mouse.x >= x && world.mouse.x <= x + w
    && world.mouse.y >= y && world.mouse.y <= y + h;
  world.buttons.push({ name, x, y, w, h, enabled });
  ctx.save();
  roundRect(ctx, x, y, w, h, 8);
  if (opts.primary) {
    const pulse = opts.pulse ? 0.75 + 0.25 * Math.sin(world.time * 5) : 1;
    ctx.fillStyle = enabled ? `rgba(242,193,78,${pulse})` : '#5a5340';
  } else {
    ctx.fillStyle = enabled ? (hovered ? '#26555c' : '#1b4046') : '#22343a';
  }
  ctx.fill();
  ctx.strokeStyle = opts.primary ? '#ffe9a8' : '#3f7d84';
  ctx.lineWidth = hovered && enabled ? 2.4 : 1.4;
  ctx.stroke();
  ctx.fillStyle = opts.primary ? '#2a1e08' : (enabled ? INK : '#7d8a8d');
  ctx.font = `bold ${opts.fontSize ?? 16}px Georgia, serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + w / 2, y + h / 2 + 1);
  ctx.restore();
}

function hpBar(ctx, x, y, w, h, hp, maxHp) {
  const frac = Math.max(0, hp / maxHp);
  ctx.fillStyle = '#10181a';
  ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
  ctx.fillStyle = frac > 0.5 ? '#7ed957' : frac > 0.25 ? '#f2c14e' : '#e05252';
  ctx.fillRect(x, y, w * frac, h);
}

/** Top strip: game title, initiative order chips, turn/phase box. */
export function drawTopBar(ctx, world, drawFigure) {
  ctx.save();
  ctx.fillStyle = '#0a1d1f';
  ctx.fillRect(0, 0, 1280, 78);
  ctx.strokeStyle = '#3f7d84';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(0, 78); ctx.lineTo(1280, 78); ctx.stroke();

  ctx.fillStyle = GOLD;
  ctx.font = 'bold 22px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText('THE NINTH BANNER', 18, 34);
  ctx.fillStyle = '#9fd8e8';
  ctx.font = '13px Georgia, serif';
  ctx.fillText(world.mission.title, 18, 56);

  // Initiative order: fastest first; acted units dim with a check.
  const order = world.units.filter((u) => u.alive)
    .sort((a, b) => b.ini - a.ini || a.id - b.id);
  ctx.fillStyle = '#cfe3d8';
  ctx.font = 'bold 11px Georgia, serif';
  ctx.fillText('INITIATIVE', 332, 15);
  const chipW = 44;
  order.slice(0, 15).forEach((unit, i) => {
    const x = 332 + i * (chipW + 3);
    const y = 20;
    const isSelected = unit.id === world.selectedId;
    const phaseSide = world.phase === 'player' ? 'player' : 'enemy';
    roundRect(ctx, x, y, chipW, 50, 7);
    ctx.fillStyle = unit.side === 'player' ? '#17454a' : '#4a2027';
    ctx.fill();
    ctx.strokeStyle = isSelected ? GOLD : (unit.side === phaseSide ? '#7fb6ad' : '#44565c');
    ctx.lineWidth = isSelected ? 3 : 1.4;
    ctx.stroke();
    ctx.save();
    if (unit.acted) ctx.globalAlpha = 0.42;
    drawFigure(ctx, unit, x + chipW / 2, y + 30, 0.62);
    ctx.restore();
    hpBar(ctx, x + 5, y + 42, chipW - 10, 4, unit.hp, unit.maxHp);
    if (unit.acted) {
      ctx.fillStyle = '#8fe3a8';
      ctx.font = 'bold 17px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText('✓', x + chipW / 2, y + 22);
      ctx.textAlign = 'left';
    }
    if (unit.stun > 0) {
      ctx.fillStyle = '#9fd8e8';
      ctx.font = 'bold 13px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText('✦', x + chipW - 8, y + 15);
      ctx.textAlign = 'left';
    }
    world.buttons.push({ name: `chip-${unit.id}`, x, y, w: chipW, h: 50, enabled: true });
  });

  // Turn / phase box.
  const bx = 1062;
  roundRect(ctx, bx, 10, 200, 58, 9);
  ctx.fillStyle = world.phase === 'player' ? '#14532d' : '#5e1a24';
  ctx.fill();
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 21px Georgia, serif';
  ctx.textAlign = 'center';
  const hold = world.mission.objectiveKind === 'hold'
    ? `TURN ${world.turn} / ${world.mission.holdTurns}` : `TURN ${world.turn}`;
  ctx.fillText(hold, bx + 100, 36);
  ctx.font = 'bold 14px Georgia, serif';
  ctx.fillStyle = world.phase === 'player' ? '#8fe3a8' : '#ff9d9d';
  ctx.fillText(world.phase === 'player' ? '● YOUR MOVE' : '● ENEMY PHASE', bx + 100, 58);
  ctx.restore();
}

function modeHint(world) {
  const unit = world.selected();
  if (world.phase === 'enemy') return 'The warband is moving… (Speed button makes it 2×.)';
  if (!unit) return 'Click a hero (teal) to select. Blue tiles = move range, red ring = attack range.';
  if (world.mode === 'inspect') return `${unit.name} — ${unit.side === 'enemy' ? 'enemy' : 'already acted'}. Click a ready hero to command.`;
  if (world.mode === 'ability') return `${unit.ability.name}: click a highlighted target. Esc/right-click cancels.`;
  if (world.mode === 'action') return `${unit.name} has moved. Click a red-ringed enemy to attack, use the ability, or Wait. Undo steps back.`;
  if (world.mode === 'move') return `${unit.name} ready. Click a blue tile to move, or a red-ringed enemy to strike now.`;
  return '';
}

/** Right-hand panel: mission, selected unit, actions, preview, log. */
export function drawSidePanel(ctx, world, drawFigure) {
  const { x, y, width, height } = PANEL;
  ctx.save();
  roundRect(ctx, x, y, width, height, 12);
  ctx.fillStyle = '#122e33';
  ctx.fill();
  ctx.strokeStyle = '#3f7d84';
  ctx.lineWidth = 2;
  ctx.stroke();

  let cy = y + 14;
  ctx.fillStyle = GOLD;
  ctx.font = 'bold 19px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText(world.mission.short.toUpperCase(), x + 16, cy + 16);
  ctx.fillStyle = '#cfe3d8';
  ctx.font = '14.5px Georgia, serif';
  wrapText(ctx, `Objective: ${world.mission.objective}`, x + 16, cy + 36, width - 32, 17, 2);
  cy += 66;

  // Selected / inspected unit card.
  const unit = world.selected();
  roundRect(ctx, x + 12, cy, width - 24, 124, 10);
  ctx.fillStyle = '#0d2429';
  ctx.fill();
  ctx.strokeStyle = unit ? (unit.side === 'player' ? TEAL : '#a33b47') : '#2c4a50';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  if (unit) {
    drawFigure(ctx, unit, x + 58, cy + 72, 1.5);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 23px Georgia, serif';
    ctx.fillText(unit.name, x + 112, cy + 30);
    ctx.fillStyle = GOLD;
    ctx.font = 'bold 15px Georgia, serif';
    ctx.fillText(`${unit.className} · Lv ${unit.level}${unit.boss ? ' · BOSS' : ''}`, x + 112, cy + 51);
    hpBar(ctx, x + 112, cy + 60, 240, 13, unit.hp, unit.maxHp);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 14px Georgia, serif';
    ctx.fillText(`HP ${unit.hp}/${unit.maxHp}`, x + 362, cy + 72);
    ctx.fillStyle = '#cfe3d8';
    ctx.font = '15px Georgia, serif';
    const rangeText = unit.range[0] === unit.range[1] ? `${unit.range[0]}` : `${unit.range[0]}-${unit.range[1]}`;
    ctx.fillText(`ATK ${unit.atk}   DEF ${unit.def}   MOV ${unit.mov}   SKL ${unit.skl}   EVA ${unit.eva}   RNG ${rangeText}`,
      x + 112, cy + 93);
    ctx.fillStyle = '#9fd8e8';
    ctx.font = 'italic 13.5px Georgia, serif';
    const status = [
      unit.ability ? `${unit.ability.name}: ${unit.ability.blurb}` : unit.blurb,
      unit.stun > 0 ? 'STUNNED.' : '', unit.brace > 0 ? 'BRACED.' : '',
      unit.smoke > 0 ? 'IN SMOKE.' : '', unit.acted ? 'Already acted.' : '',
    ].join(' ');
    wrapText(ctx, status, x + 112, cy + 112, width - 140, 15, 1);
    if (unit.side === 'player') {
      ctx.fillStyle = '#8a9a8d';
      ctx.font = '12px Georgia, serif';
      ctx.fillText(`XP ${unit.xp}/100`, x + width - 84, cy + 32);
    }
  } else {
    ctx.fillStyle = INK;
    ctx.font = 'bold 18px Georgia, serif';
    ctx.fillText('Your squad — the Ninth Banner', x + 20, cy + 30);
    ctx.font = '14.5px Georgia, serif';
    ctx.fillStyle = '#cfe3d8';
    const heroes = world.units.filter((u) => u.side === 'player');
    heroes.forEach((hero, i) => {
      const hx = x + 24 + i * 84;
      ctx.save();
      if (!hero.alive || hero.acted) ctx.globalAlpha = 0.4;
      drawFigure(ctx, hero, hx + 30, cy + 76, 1.0);
      ctx.restore();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 12px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText(hero.name.replace('Ser ', '').replace('Sister ', ''), hx + 30, cy + 108);
      ctx.fillStyle = hero.alive ? '#8fe3a8' : '#e05252';
      ctx.font = '11px Georgia, serif';
      ctx.fillText(hero.alive ? `${hero.hp}/${hero.maxHp} HP` : 'FALLEN', hx + 30, cy + 121);
      ctx.textAlign = 'left';
    });
  }
  cy += 132;

  // Action buttons.
  const canAct = unit && unit.side === 'player' && !unit.acted
    && world.phase === 'player' && !world.busy
    && (world.mode === 'move' || world.mode === 'action' || world.mode === 'ability');
  const bw = (width - 48) / 3;
  drawButton(ctx, world, 'ability', x + 12, cy, bw, 40,
    unit?.ability ? `✦ ${unit.ability.name}` : '✦ Ability',
    { enabled: Boolean(canAct && unit?.ability), fontSize: 16 });
  drawButton(ctx, world, 'wait', x + 24 + bw, cy, bw, 40, 'Wait', { enabled: Boolean(canAct) });
  drawButton(ctx, world, 'undo', x + 36 + bw * 2, cy, bw, 40, '↩ Undo move',
    { enabled: Boolean(canAct && unit?.movedFrom && !unit.acted) });
  cy += 48;
  const allActed = world.units.filter((u) => u.alive && u.side === 'player')
    .every((u) => u.acted);
  drawButton(ctx, world, 'end-turn', x + 12, cy, width - 160, 46,
    world.phase === 'player' ? 'END TURN  (E)  ▶' : 'ENEMY MOVING…',
    { primary: true, enabled: world.phase === 'player' && !world.busy, pulse: allActed, fontSize: 21 });
  drawButton(ctx, world, 'speed', x + width - 136, cy, 58, 46, `${world.speed}×`, { fontSize: 17 });
  drawButton(ctx, world, 'help', x + width - 70, cy, 58, 46, '? Help', { fontSize: 15 });
  cy += 56;

  // Preview / terrain / hint box.
  roundRect(ctx, x + 12, cy, width - 24, 96, 10);
  ctx.fillStyle = '#0d2429';
  ctx.fill();
  ctx.strokeStyle = '#2c4a50';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  const forecast = world.hoverPreview();
  if (forecast?.kind === 'strike') {
    const p = forecast.preview;
    const target = forecast.target;
    ctx.fillStyle = '#ff9d9d';
    ctx.font = 'bold 18px Georgia, serif';
    ctx.fillText(`${p.abilityName ? `${p.abilityName} → ` : 'Attack → '}${target.name} (${target.className})`, x + 24, cy + 24);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 19px Georgia, serif';
    ctx.fillText(`Hit ${p.hit}%    Damage ${p.dmg}${p.lethal ? '  — LETHAL!' : ''}    Crit ${p.critChance}% (${p.critDmg})`,
      x + 24, cy + 48);
    ctx.font = '15px Georgia, serif';
    ctx.fillStyle = p.counter ? '#ffb347' : '#8fe3a8';
    ctx.fillText(p.counter
      ? `Counter: Hit ${p.counter.hit}% · Damage ${p.counter.dmg}${p.counter.lethal ? ' — WOULD KILL YOU!' : ''}`
      : 'No counter-attack.', x + 24, cy + 70);
    ctx.fillStyle = '#9fd8e8';
    ctx.font = 'italic 13.5px Georgia, serif';
    ctx.fillText(p.notes.length ? p.notes.join(' · ') : 'Clean shot. Click to strike.', x + 24, cy + 88);
  } else if (forecast?.kind === 'heal') {
    ctx.fillStyle = '#8fe3a8';
    ctx.font = 'bold 18px Georgia, serif';
    ctx.fillText(`Mend → ${forecast.target.name}`, x + 24, cy + 26);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 19px Georgia, serif';
    ctx.fillText(`Restores ${forecast.heal.effective} HP (${forecast.target.hp} → ${forecast.target.hp + forecast.heal.effective})`,
      x + 24, cy + 54);
    ctx.fillStyle = '#9fd8e8';
    ctx.font = 'italic 13.5px Georgia, serif';
    ctx.fillText('Click to heal.', x + 24, cy + 80);
  } else if (world.mode === 'ability' && unit?.ability?.kind === 'area' && world.hover) {
    const victims = world.units.filter((u) => u.alive && u.side === 'enemy'
      && Math.abs(u.x - world.hover.x) <= 1 && Math.abs(u.y - world.hover.y) <= 1);
    ctx.fillStyle = '#ffb347';
    ctx.font = 'bold 18px Georgia, serif';
    ctx.fillText(`Fireball — 3×3 blast`, x + 24, cy + 24);
    ctx.fillStyle = '#ffffff';
    ctx.font = '15.5px Georgia, serif';
    wrapText(ctx, victims.length
      ? `Catches: ${victims.map((v) => `${v.name} (${v.hp} HP)`).join(', ')}`
      : 'No enemy inside the blast. Move the cursor over a cluster.',
    x + 24, cy + 46, width - 48, 19, 2);
    ctx.fillStyle = '#9fd8e8';
    ctx.font = 'italic 13.5px Georgia, serif';
    ctx.fillText('Each enemy rolls against the blast separately. Click to cast.', x + 24, cy + 88);
  } else {
    ctx.fillStyle = INK;
    ctx.font = 'bold 15.5px Georgia, serif';
    wrapText(ctx, modeHint(world), x + 24, cy + 25, width - 48, 19, 2);
    if (world.hover) {
      const terrain = terrainAt(world, world.hover.x, world.hover.y);
      const occupant = unitAt(world, world.hover.x, world.hover.y);
      ctx.fillStyle = '#9fd8e8';
      ctx.font = '14px Georgia, serif';
      ctx.fillText(`${terrain.name}${occupant ? ` — ${occupant.name} (${occupant.hp}/${occupant.maxHp} HP)` : ''}: ${terrain.blurb}`,
        x + 24, cy + 76);
    }
  }
  cy += 106;

  // Battle log.
  ctx.fillStyle = GOLD;
  ctx.font = 'bold 13px Georgia, serif';
  ctx.fillText('BATTLE LOG', x + 16, cy + 6);
  cy += 14;
  const lines = world.logLines.slice(-4);
  ctx.font = '13.5px Georgia, serif';
  lines.forEach((entry, i) => {
    ctx.fillStyle = {
      good: '#a8e6b0', bad: '#ff9d9d', xp: '#f2c14e', objective: '#9fd8e8',
      title: '#ffffff', info: '#c8d6cf',
    }[entry.kind] ?? '#c8d6cf';
    const alpha = 0.55 + 0.45 * ((i + 1) / Math.max(1, lines.length));
    ctx.globalAlpha = alpha;
    let text = entry.text;
    while (ctx.measureText(text).width > width - 36 && text.length > 10) text = text.slice(0, -2);
    if (text !== entry.text) text += '…';
    ctx.fillText(text, x + 16, cy + 15 + i * 18);
  });
  ctx.globalAlpha = 1;
  ctx.restore();
}

/** Bottom strip under the board: objective reminder + controls. */
export function drawBottomStrip(ctx, world) {
  const y = BOARD.y + BOARD.rows * BOARD.tile + 8;
  ctx.save();
  roundRect(ctx, BOARD.x, y, BOARD.cols * BOARD.tile, 96, 10);
  ctx.fillStyle = '#122e33';
  ctx.fill();
  ctx.strokeStyle = '#2c4a50';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.fillStyle = GOLD;
  ctx.font = 'bold 15px Georgia, serif';
  ctx.textAlign = 'left';
  const enemies = world.units.filter((u) => u.alive && u.side === 'enemy').length;
  const heroes = world.units.filter((u) => u.alive && u.side === 'player').length;
  ctx.fillText(`Heroes ${heroes}/6 standing   ·   Enemies ${enemies} remaining`, BOARD.x + 16, y + 26);
  ctx.fillStyle = '#cfe3d8';
  ctx.font = '14px Georgia, serif';
  wrapText(ctx, world.mission.intro, BOARD.x + 16, y + 48, BOARD.cols * BOARD.tile - 168, 18, 2);
  ctx.fillStyle = '#8a9a8d';
  ctx.font = '12.5px Georgia, serif';
  ctx.fillText('Click select/move/attack · Tab next hero · E end turn · Esc cancel · H help · M mute · Arrows/WASD + Enter',
    BOARD.x + 16, y + 88);
  drawButton(ctx, world, 'restart', BOARD.x + BOARD.cols * BOARD.tile - 118, y + 10, 104, 34, '↻ Restart', { fontSize: 14 });
  drawButton(ctx, world, 'mute', BOARD.x + BOARD.cols * BOARD.tile - 118, y + 50, 104, 34,
    world.audio.muted ? 'Sound: off' : 'Sound: on', { fontSize: 14 });
  ctx.restore();
}

export { TERRAIN, CLASSES };
