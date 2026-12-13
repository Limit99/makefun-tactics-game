// World state and rules flow: missions, selection, movement, abilities, the
// player/enemy phase machine, XP and campaign persistence, win/lose checks.
// Rendering reads this state; input calls these methods; animations run as a
// queue of timed steps so combat plays out step by step instead of teleporting.
import { CLASSES, SQUAD, SAVE_KEY, XP_PER_LEVEL, XP_HIT, XP_KILL, XP_HEAL, XP_SURVIVE } from './config.js';
import { MISSIONS } from './maps.js';
import { reachableTiles, inRange, attackRing, terrainAt, unitAt, key } from './pathfinding.js';
import { previewAttack, resolveAttack, previewHeal } from './combat.js';
import { planEnemyAction } from './ai.js';

let nextUnitId = 1;

function growthFor(level) {
  // Cumulative stat growth for a hero who has reached `level` (level 1 = base).
  const steps = Math.max(0, level - 1);
  return {
    hp: steps * 3, atk: steps, def: Math.floor(steps / 2),
    skl: steps * 2, eva: steps,
  };
}

function makeUnit(cls, name, side, x, y, campaignEntry, missionIndex) {
  const base = CLASSES[cls];
  const level = campaignEntry?.level ?? 1;
  const growth = growthFor(level);
  const enemyBonus = side === 'enemy' && !base.boss
    ? { hp: missionIndex * 2, atk: missionIndex >= 2 ? 1 : 0 }
    : { hp: 0, atk: 0 };
  const maxHp = base.hp + growth.hp + enemyBonus.hp;
  return {
    id: nextUnitId++, cls, name, side, x, y, drawX: x, drawY: y,
    className: base.name, glyph: base.glyph, color: base.color, trim: base.trim,
    boss: Boolean(base.boss), ranged: base.ranged, ability: base.ability ?? null,
    blurb: base.blurb,
    level, xp: campaignEntry?.xp ?? 0,
    maxHp, hp: maxHp,
    atk: base.atk + growth.atk + enemyBonus.atk,
    def: base.def + growth.def,
    mov: base.mov, skl: base.skl + growth.skl, eva: base.eva + growth.eva,
    range: base.range, ini: base.ini,
    facing: side === 'player' ? { x: 1, y: 0 } : { x: -1, y: 0 },
    alive: true, acted: false, hasMoved: false, movedFrom: null,
    stun: 0, brace: 0, smoke: 0, flash: 0, deathT: 0, lungeX: 0, lungeY: 0,
  };
}

export function createWorld(rng, audio) {
  const world = {
    rng, audio,
    screen: 'title', // title | battle | victory | defeat
    missionIndex: 0, mission: MISSIONS[0], grid: MISSIONS[0].rows,
    units: [], turn: 1, phase: 'player',
    selectedId: null, mode: 'select', // select | inspect | move | action | ability
    hover: null, cursor: { x: 1, y: 4 }, cursorVisible: false,
    moveTiles: new Map(), pathPreview: [], abilityTiles: [],
    logLines: [], floaters: [], particles: [], projectiles: [],
    banner: null, queue: [], busy: false,
    helpOpen: false, speed: 1, time: 0, shotFreeze: false,
    unlocked: 1, campaign: {}, result: null,
    stats: { kills: 0, heroesLost: 0, damageDealt: 0, heals: 0 },
    buttons: [], missionHover: -1, enemyQueue: [], phaseTimer: 0,
    defeatReason: '',
  };

  // ---------- campaign persistence ----------
  function loadCampaign() {
    try {
      const raw = window.localStorage.getItem(SAVE_KEY);
      if (!raw) return;
      const data = JSON.parse(raw);
      world.unlocked = Math.max(1, Math.min(3, data.unlocked ?? 1));
      world.campaign = data.heroes ?? {};
    } catch { /* storage unavailable: campaign lasts this visit */ }
  }
  function saveCampaign() {
    try {
      window.localStorage.setItem(SAVE_KEY, JSON.stringify({
        unlocked: world.unlocked, heroes: world.campaign,
      }));
    } catch { /* ignore */ }
  }
  loadCampaign();

  // ---------- small helpers ----------
  const selected = () => world.units.find((u) => u.id === world.selectedId) ?? null;
  world.selected = selected;
  const aliveOf = (side) => world.units.filter((u) => u.alive && u.side === side);
  world.aliveOf = aliveOf;

  function log(text, kind = 'info') {
    world.logLines.push({ text, kind });
    if (world.logLines.length > 80) world.logLines.shift();
  }
  world.log = log;

  function floater(x, y, text, color = '#ffffff', size = 21) {
    world.floaters.push({ x, y, text, color, size, t: 0, dur: 1.25 });
  }
  world.floater = floater;

  function burst(x, y, color, count = 14, spread = 1.6) {
    for (let i = 0; i < count; i += 1) {
      const angle = rng.next() * Math.PI * 2;
      const speed = (0.4 + rng.next()) * spread;
      world.particles.push({
        x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 0.7,
        t: 0, dur: 0.45 + rng.next() * 0.4, color, size: 2 + rng.next() * 3.4,
      });
    }
  }
  world.burst = burst;

  function showBanner(title, sub = '', dur = 1.5) {
    world.banner = { title, sub, t: 0, dur };
  }
  world.showBanner = showBanner;

  function enqueue(step) {
    world.queue.push({ t: 0, dur: step.dur ?? 0.3, started: false, ...step });
    world.busy = true;
  }
  world.enqueue = enqueue;

  function gainXp(unit, amount, why) {
    if (unit.side !== 'player' || !unit.alive) return;
    unit.xp += amount;
    log(`${unit.name} +${amount} XP (${why}).`, 'xp');
    while (unit.xp >= XP_PER_LEVEL) {
      unit.xp -= XP_PER_LEVEL;
      unit.level += 1;
      unit.maxHp += 3; unit.hp = Math.min(unit.maxHp, unit.hp + 6);
      unit.atk += 1; unit.skl += 2; unit.eva += 1;
      if (unit.level % 2 === 0) unit.def += 1;
      floater(unit.x, unit.y - 0.7, `LEVEL ${unit.level}!`, '#f2c14e', 24);
      burst(unit.x, unit.y, '#f2c14e', 22, 1.4);
      log(`${unit.name} reached level ${unit.level}! ATK ${unit.atk}, HP ${unit.maxHp}.`, 'xp');
      audio.levelUp();
    }
    world.campaign[unit.name] = { level: unit.level, xp: unit.xp };
  }

  // ---------- mission setup ----------
  world.startMission = (index) => {
    world.missionIndex = index;
    world.mission = MISSIONS[index];
    world.grid = world.mission.rows;
    world.units = [];
    world.turn = 1;
    world.phase = 'player';
    world.selectedId = null;
    world.mode = 'select';
    world.moveTiles = new Map();
    world.pathPreview = [];
    world.logLines = [];
    world.floaters = [];
    world.particles = [];
    world.projectiles = [];
    world.queue = [];
    world.busy = false;
    world.enemyQueue = [];
    world.result = null;
    world.defeatReason = '';
    world.stats = { kills: 0, heroesLost: 0, damageDealt: 0, heals: 0 };
    SQUAD.forEach((hero, i) => {
      const [x, y] = world.mission.deploy[i];
      world.units.push(makeUnit(hero.cls, hero.name, 'player', x, y, world.campaign[hero.name], index));
    });
    for (const e of world.mission.enemies) {
      world.units.push(makeUnit(e.cls, e.name, 'enemy', e.x, e.y, null, index));
    }
    world.screen = 'battle';
    world.cursor = { x: world.units[0].x, y: world.units[0].y };
    log(world.mission.title, 'title');
    log(`Objective: ${world.mission.objective}`, 'objective');
    log('Click a hero to move. Hover an enemy to preview damage before you strike.', 'info');
    showBanner(world.mission.short, world.mission.objective, 2.2);
    audio.endTurn();
  };

  world.toTitle = () => {
    world.screen = 'title';
    world.queue = [];
    world.busy = false;
    world.selectedId = null;
    world.mode = 'select';
  };

  // ---------- selection & movement ----------
  function refreshMoveTiles(unit) {
    world.moveTiles = unit.hasMoved ? new Map() : reachableTiles(world, unit);
    world.pathPreview = [];
  }

  world.selectUnit = (unit) => {
    if (!unit || !unit.alive) return;
    world.selectedId = unit.id;
    world.cursor = { x: unit.x, y: unit.y };
    if (unit.side === 'player' && !unit.acted && world.phase === 'player') {
      world.mode = unit.hasMoved ? 'action' : 'move';
      refreshMoveTiles(unit);
      audio.select();
    } else {
      world.mode = 'inspect';
      world.moveTiles = new Map();
      world.pathPreview = [];
    }
  };

  world.deselect = () => {
    world.selectedId = null;
    world.mode = 'select';
    world.moveTiles = new Map();
    world.pathPreview = [];
    world.abilityTiles = [];
  };

  function animateMove(unit, path, onDone) {
    if (path.length <= 1) { onDone?.(); return; }
    const dest = path[path.length - 1];
    const prev = path[path.length - 2];
    unit.facing = { x: Math.sign(dest.x - prev.x), y: Math.sign(dest.y - prev.y) };
    unit.x = dest.x;
    unit.y = dest.y;
    let segment = 0;
    enqueue({
      dur: path.length * 0.13,
      onStart: () => audio.move(),
      onUpdate: (k) => {
        const pos = k * (path.length - 1);
        segment = Math.min(path.length - 2, Math.floor(pos));
        const frac = pos - segment;
        unit.drawX = path[segment].x + (path[segment + 1].x - path[segment].x) * frac;
        unit.drawY = path[segment].y + (path[segment + 1].y - path[segment].y) * frac
          - Math.sin(frac * Math.PI) * 0.08; // little hop between tiles
      },
      onDone: () => {
        unit.drawX = unit.x;
        unit.drawY = unit.y;
        onDone?.();
      },
    });
  }
  world.animateMove = animateMove;

  function finishActivation(unit) {
    unit.acted = true;
    unit.movedFrom = null;
    if (world.selectedId === unit.id) world.deselect();
    if (checkEndConditions()) return;
    if (world.phase === 'player' && aliveOf('player').every((u) => u.acted)) {
      log('All heroes have acted. Press END TURN (E) when ready.', 'objective');
    }
  }

  // ---------- combat presentation ----------
  function presentAttack(attacker, defender, opts, onDone) {
    const ranged = attacker.ranged || Math.abs(attacker.x - defender.x) + Math.abs(attacker.y - defender.y) > 1;
    enqueue({
      dur: ranged ? 0.42 : 0.34,
      onStart: () => {
        attacker.facing = {
          x: Math.sign(defender.x - attacker.x), y: Math.sign(defender.y - attacker.y),
        };
        if (attacker.facing.x !== 0 && attacker.facing.y !== 0) attacker.facing.y = 0;
        if (ranged) {
          world.projectiles.push({
            fromX: attacker.x, fromY: attacker.y - 0.25,
            toX: defender.x, toY: defender.y - 0.25,
            t: 0, dur: 0.34, kind: attacker.cls === 'mage' || attacker.cls === 'cultist' ? 'hex' : 'arrow',
          });
          audio.bow();
        } else {
          audio.attack();
        }
      },
      onUpdate: (k) => {
        if (!ranged) {
          const lunge = Math.sin(Math.min(1, k * 1.15) * Math.PI) * 0.34;
          attacker.lungeX = Math.sign(defender.x - attacker.x) * lunge;
          attacker.lungeY = Math.sign(defender.y - attacker.y) * lunge;
        }
      },
      onDone: () => {
        attacker.lungeX = 0;
        attacker.lungeY = 0;
        const result = resolveAttack(world, attacker, defender, opts);
        const label = opts.abilityName ? `${opts.abilityName}: ` : '';
        if (result.hit) {
          defender.flash = 0.35;
          burst(defender.x, defender.y, result.crit ? '#f2c14e' : '#e05252', result.crit ? 24 : 13);
          floater(defender.x, defender.y - 0.75,
            result.crit ? `CRIT ${result.dmg}!` : `-${result.dmg}`,
            result.crit ? '#f2c14e' : '#ffffff', result.crit ? 27 : 22);
          if (result.crit) audio.crit(); else audio.hit();
          log(`${label}${attacker.name} hits ${defender.name} for ${result.dmg}` +
              `${result.crit ? ' (CRIT)' : ''}. Hit ${result.preview.hit}% — rolled ${result.roll}.`,
              attacker.side === 'player' ? 'good' : 'bad');
          if (attacker.side === 'player') {
            world.stats.damageDealt += result.dmg;
            gainXp(attacker, result.killed ? XP_KILL : XP_HIT, result.killed ? 'kill' : 'hit');
          }
          if (result.stunned) {
            floater(defender.x, defender.y - 1.25, 'STUNNED', '#9fd8e8', 19);
            log(`${defender.name} is stunned and will lose a turn.`, 'info');
            audio.stun();
          }
          if (result.killed) presentDeath(defender);
        } else {
          floater(defender.x, defender.y - 0.75, 'MISS', '#9fd8e8', 22);
          log(`${label}${attacker.name} misses ${defender.name}. ` +
              `Hit ${result.preview.hit}% — rolled ${result.roll}.`, 'info');
          audio.miss();
        }
        // Counter-attack, if the defender survived and can reach back.
        const canCounter = !opts.noCounter && !opts.isCounter && defender.alive
          && defender.stun === 0
          && inRange(world, defender, defender.x, defender.y, attacker);
        if (canCounter) {
          enqueue({ dur: 0.18, onDone: () => presentAttack(defender, attacker, { isCounter: true, noCounter: true }, onDone) });
        } else {
          onDone?.();
        }
      },
    });
  }

  function presentDeath(unit) {
    unit.alive = false;
    unit.deathT = 0.0001;
    burst(unit.x, unit.y, unit.color, 26, 2);
    floater(unit.x, unit.y - 0.8, unit.boss ? 'VESSKAR FALLS!' : `${unit.name} falls`, '#f2c14e', 20);
    log(unit.boss ? 'Warlord Vesskar has fallen!' : `${unit.name} has fallen.`,
        unit.side === 'enemy' ? 'good' : 'bad');
    audio.death();
    if (unit.side === 'enemy') world.stats.kills += 1;
    else world.stats.heroesLost += 1;
    if (world.selectedId === unit.id) world.deselect();
  }

  function presentHeal(healer, ally, onDone) {
    enqueue({
      dur: 0.55,
      onStart: () => {
        audio.heal();
        burst(ally.x, ally.y, '#8fe3a8', 18, 1.1);
      },
      onDone: () => {
        const { effective } = previewHeal(healer, ally);
        ally.hp = Math.min(ally.maxHp, ally.hp + (healer.ability?.heal ?? 10));
        floater(ally.x, ally.y - 0.75, `+${effective} HP`, '#8fe3a8', 22);
        log(`${healer.name} mends ${ally.name} for ${effective} HP (${ally.hp}/${ally.maxHp}).`,
            healer.side === 'player' ? 'good' : 'bad');
        if (healer.side === 'player') {
          world.stats.heals += 1;
          gainXp(healer, XP_HEAL, 'heal');
        }
        onDone?.();
      },
    });
  }

  function presentFireball(mage, tile, onDone) {
    enqueue({
      dur: 0.5,
      onStart: () => {
        world.projectiles.push({
          fromX: mage.x, fromY: mage.y - 0.3, toX: tile.x, toY: tile.y - 0.1,
          t: 0, dur: 0.42, kind: 'fireball',
        });
        audio.bow();
      },
      onDone: () => {
        audio.fireball();
        burst(tile.x, tile.y, '#ffb347', 42, 2.6);
        burst(tile.x, tile.y, '#e05252', 26, 1.8);
        const victims = aliveOf('enemy').filter(
          (u) => Math.abs(u.x - tile.x) <= 1 && Math.abs(u.y - tile.y) <= 1);
        log(`Orin\u2019s Fireball explodes — ${victims.length} ${victims.length === 1 ? 'enemy' : 'enemies'} caught.`, 'good');
        let pending = victims.length;
        if (!pending) { onDone?.(); return; }
        for (const victim of victims) {
          const result = resolveAttack(world, mage, victim, {
            abilityName: 'Fireball', dmgMod: mage.ability.dmgMod,
            hitMod: mage.ability.hitMod, noCounter: true,
          });
          if (result.hit) {
            victim.flash = 0.35;
            floater(victim.x, victim.y - 0.75, `-${result.dmg}`, '#ffb347', 22);
            log(`Fireball burns ${victim.name} for ${result.dmg}. Hit ${result.preview.hit}% — rolled ${result.roll}.`, 'good');
            world.stats.damageDealt += result.dmg;
            gainXp(mage, result.killed ? XP_KILL : XP_HIT, result.killed ? 'kill' : 'hit');
            if (result.killed) presentDeath(victim);
          } else {
            floater(victim.x, victim.y - 0.75, 'MISS', '#9fd8e8', 20);
            log(`Fireball misses ${victim.name}. Hit ${result.preview.hit}% — rolled ${result.roll}.`, 'info');
          }
          pending -= 1;
          if (pending === 0) onDone?.();
        }
      },
    });
  }

  // ---------- player actions ----------
  world.clickTile = (x, y) => {
    if (world.screen !== 'battle' || world.busy || world.phase !== 'player' || world.helpOpen) return;
    world.cursor = { x, y };
    const unit = selected();
    const clicked = unitAt(world, x, y);

    if (world.mode === 'ability' && unit) {
      if (tryAbilityAt(unit, x, y, clicked)) return;
      // Clicking elsewhere cancels targeting back to the action menu.
      world.mode = unit.hasMoved ? 'action' : 'move';
      world.abilityTiles = [];
      log('Ability cancelled.', 'info');
      return;
    }

    if (unit && (world.mode === 'move' || world.mode === 'action')
        && clicked && clicked.side === 'enemy'
        && inRange(world, unit, unit.x, unit.y, clicked)) {
      presentAttack(unit, clicked, {}, () => finishActivation(unit));
      world.mode = 'select';
      return;
    }

    if (unit && world.mode === 'move' && !clicked) {
      const dest = world.moveTiles.get(key(x, y));
      if (dest && (x !== unit.x || y !== unit.y)) {
        unit.movedFrom = { x: unit.x, y: unit.y };
        unit.hasMoved = true;
        world.moveTiles = new Map();
        world.pathPreview = [];
        animateMove(unit, dest.path, () => {
          world.mode = 'action';
          log(`${unit.name} moves to ${terrainAt(world, x, y).name}. Attack, use an ability, or Wait.`, 'info');
        });
        world.mode = 'moving';
        return;
      }
      if (dest && x === unit.x && y === unit.y) {
        unit.hasMoved = true;
        unit.movedFrom = { x, y };
        world.mode = 'action';
        world.moveTiles = new Map();
        return;
      }
    }

    if (clicked && clicked.side === 'player' && !clicked.acted) {
      world.selectUnit(clicked);
      return;
    }
    if (clicked) {
      world.selectUnit(clicked); // inspect
      return;
    }
    world.deselect();
  };

  world.hoverTile = (x, y) => {
    world.hover = { x, y };
    const unit = selected();
    if (unit && world.mode === 'move' && !world.busy) {
      const dest = world.moveTiles.get(key(x, y));
      world.pathPreview = dest ? dest.path : [];
    } else {
      world.pathPreview = [];
    }
  };

  world.abilityButton = () => {
    const unit = selected();
    if (!unit || world.busy || world.phase !== 'player') return;
    if (world.mode !== 'move' && world.mode !== 'action') return;
    const ability = unit.ability;
    if (!ability) return;
    if (ability.kind === 'self') {
      if (unit.cls === 'spearman') {
        unit.brace = 1;
        floater(unit.x, unit.y - 0.75, 'BRACED', '#9fd8e8', 20);
        log(`${unit.name} braces her spear: +3 defense, +5 counter damage.`, 'good');
      } else {
        unit.smoke = 1;
        burst(unit.x, unit.y, '#b0bec5', 24, 1.5);
        floater(unit.x, unit.y - 0.75, 'VANISHED', '#b0bec5', 20);
        log(`${unit.name} vanishes in smoke: +35 evade until next turn.`, 'good');
      }
      audio.select();
      finishActivation(unit);
      return;
    }
    world.mode = 'ability';
    world.abilityTiles = attackRing(world, unit, unit.x, unit.y, ability.range);
    world.moveTiles = new Map();
    world.pathPreview = [];
    log(`${ability.name}: ${ability.blurb} Click a highlighted target.`, 'objective');
    audio.select();
  };

  function tryAbilityAt(unit, x, y, clicked) {
    const ability = unit.ability;
    if (!ability) return false;
    if (ability.kind === 'strike') {
      if (!clicked || clicked.side !== 'enemy') return false;
      if (!inRange(world, unit, unit.x, unit.y, clicked, ability.range)) return false;
      world.abilityTiles = [];
      world.mode = 'select';
      presentAttack(unit, clicked, {
        abilityName: ability.name, dmgMod: ability.dmgMod ?? 0,
        hitMod: ability.hitMod ?? 0, stun: ability.stun,
      }, () => finishActivation(unit));
      return true;
    }
    if (ability.kind === 'ally') {
      if (!clicked || clicked.side !== 'player' || clicked.hp >= clicked.maxHp) return false;
      if (!inRange(world, unit, unit.x, unit.y, clicked, ability.range)) return false;
      world.abilityTiles = [];
      world.mode = 'select';
      presentHeal(unit, clicked, () => finishActivation(unit));
      return true;
    }
    if (ability.kind === 'area') {
      const inTiles = world.abilityTiles.some((t) => t.x === x && t.y === y);
      if (!inTiles) return false;
      world.abilityTiles = [];
      world.mode = 'select';
      presentFireball(unit, { x, y }, () => finishActivation(unit));
      return true;
    }
    return false;
  }

  world.waitButton = () => {
    const unit = selected();
    if (!unit || world.busy || world.phase !== 'player') return;
    if (world.mode !== 'move' && world.mode !== 'action' && world.mode !== 'ability') return;
    log(`${unit.name} waits.`, 'info');
    finishActivation(unit);
  };

  world.undoMove = () => {
    const unit = selected();
    if (!unit || world.busy || !unit.movedFrom || unit.acted) return;
    unit.x = unit.movedFrom.x;
    unit.y = unit.movedFrom.y;
    unit.drawX = unit.x;
    unit.drawY = unit.y;
    unit.hasMoved = false;
    unit.movedFrom = null;
    world.mode = 'move';
    refreshMoveTiles(unit);
    log(`${unit.name} steps back. Move undone.`, 'info');
    audio.select();
  };

  // ---------- phases ----------
  function beginSideTurn(side) {
    for (const unit of aliveOf(side)) {
      unit.acted = false;
      unit.hasMoved = false;
      unit.movedFrom = null;
      unit.brace = 0;
      unit.smoke = 0;
      const terrain = terrainAt(world, unit.x, unit.y);
      if (terrain.heal > 0 && unit.hp < unit.maxHp) {
        const healed = Math.min(terrain.heal, unit.maxHp - unit.hp);
        unit.hp += healed;
        floater(unit.x, unit.y - 0.75, `+${healed} fort`, '#8fe3a8', 17);
      }
      if (unit.stun > 0) {
        unit.stun -= 1;
        unit.acted = true;
        floater(unit.x, unit.y - 0.75, 'STUNNED', '#9fd8e8', 18);
        log(`${unit.name} is stunned and loses this turn.`, 'info');
      }
    }
  }

  world.endTurn = () => {
    if (world.screen !== 'battle' || world.busy || world.phase !== 'player') return;
    world.deselect();
    world.phase = 'enemy';
    beginSideTurn('enemy');
    showBanner('Enemy Phase', `Turn ${world.turn} — the warband moves`, 1.2);
    log(`— Enemy phase, turn ${world.turn} —`, 'title');
    audio.endTurn();
    world.enemyQueue = aliveOf('enemy').sort((a, b) => b.ini - a.ini).map((u) => u.id);
    world.phaseTimer = 0.85;
  };

  function runNextEnemy() {
    while (world.enemyQueue.length) {
      const id = world.enemyQueue.shift();
      const unit = world.units.find((u) => u.id === id);
      if (!unit || !unit.alive || unit.acted) continue;
      const plan = planEnemyAction(world, unit);
      const doAction = () => {
        const target = world.units.find((u) => u.id === plan.action.targetId);
        if (plan.action.type === 'attack' && target?.alive) {
          presentAttack(unit, target, {}, () => afterEnemy(unit));
        } else if (plan.action.type === 'ability' && target?.alive) {
          presentAttack(unit, target, {
            abilityName: unit.ability.name, dmgMod: unit.ability.dmgMod ?? 0,
            hitMod: unit.ability.hitMod ?? 0, stun: unit.ability.stun,
          }, () => afterEnemy(unit));
        } else if (plan.action.type === 'heal' && target?.alive) {
          presentHeal(unit, target, () => afterEnemy(unit));
        } else {
          afterEnemy(unit);
        }
      };
      if (plan.path.length > 1) {
        unit.hasMoved = true;
        animateMove(unit, plan.path, doAction);
      } else {
        doAction();
      }
      return;
    }
    finishEnemyPhase();
  }

  function afterEnemy(unit) {
    unit.acted = true;
    const banner = world.mission.bannerTile;
    if (banner && unit.alive && unit.x === banner.x && unit.y === banner.y
        && world.mission.objectiveKind === 'hold') {
      world.defeatReason = `${unit.name} seized the banner tile. The ninth banner falls.`;
      log(world.defeatReason, 'bad');
      endMission(false);
      return;
    }
    if (checkEndConditions()) return;
    world.phaseTimer = 0.22;
  }

  function finishEnemyPhase() {
    if (world.screen !== 'battle') return;
    world.turn += 1;
    // Hold objective: surviving into the turn after the last held turn wins.
    if (world.mission.objectiveKind === 'hold' && world.turn > world.mission.holdTurns) {
      log(`The banner still flies after ${world.mission.holdTurns} turns!`, 'good');
      endMission(true);
      return;
    }
    world.phase = 'player';
    beginSideTurn('player');
    spawnReinforcements();
    if (checkEndConditions()) return;
    const holdNote = world.mission.objectiveKind === 'hold'
      ? `Hold the banner: turn ${world.turn} of ${world.mission.holdTurns}`
      : world.mission.objective;
    showBanner(`Turn ${world.turn}`, holdNote, 1.3);
    log(`— Your turn ${world.turn} —`, 'title');
    audio.endTurn();
  }

  function spawnReinforcements() {
    for (const wave of world.mission.reinforcements ?? []) {
      if (wave.turn !== world.turn) continue;
      for (const e of wave.units) {
        if (unitAt(world, e.x, e.y)) continue;
        const unit = makeUnit(e.cls, e.name, 'enemy', e.x, e.y, null, world.missionIndex);
        world.units.push(unit);
        burst(e.x, e.y, '#e05252', 16, 1.4);
      }
      showBanner('Reinforcements!', 'More of the warband arrives', 1.4);
      log('Enemy reinforcements arrive!', 'bad');
      audio.stun();
    }
  }

  // ---------- end conditions ----------
  function checkEndConditions() {
    if (world.screen !== 'battle') return true;
    const heroes = aliveOf('player').length;
    const enemies = aliveOf('enemy').length;
    if (heroes === 0) {
      world.defeatReason = 'The whole squad has fallen. The banner is taken.';
      endMission(false);
      return true;
    }
    if (world.mission.objectiveKind === 'boss') {
      const boss = world.units.find((u) => u.boss);
      if (boss && !boss.alive) { endMission(true); return true; }
    }
    if (enemies === 0) { endMission(true); return true; }
    return false;
  }
  world.checkEndConditions = checkEndConditions;

  function endMission(won) {
    const heroesAlive = aliveOf('player');
    let stars = 0;
    if (won) {
      stars = 1;
      if (world.stats.heroesLost === 0) stars += 1;
      const par = world.mission.objectiveKind === 'hold'
        ? world.mission.holdTurns + 1 : world.mission.parTurns;
      if (world.turn <= par) stars += 1;
      for (const hero of heroesAlive) gainXp(hero, XP_SURVIVE, 'survived');
      world.unlocked = Math.max(world.unlocked, Math.min(3, world.missionIndex + 2));
      saveCampaign();
    }
    world.result = {
      won, stars, turns: world.turn,
      heroesAlive: heroesAlive.length,
      heroesTotal: SQUAD.length,
      kills: world.stats.kills,
      damageDealt: world.stats.damageDealt,
      heals: world.stats.heals,
      xpLines: world.units.filter((u) => u.side === 'player').map((u) => ({
        name: u.name, cls: u.className, level: u.level, xp: u.xp, alive: u.alive,
      })),
    };
    world.screen = won ? 'victory' : 'defeat';
    world.queue = [];
    world.busy = false;
    world.enemyQueue = [];
    if (won) audio.victory(); else audio.defeat();
    log(won ? 'VICTORY — the ninth banner stands.' : 'DEFEAT — the banner falls.', won ? 'good' : 'bad');
  }
  world.endMission = endMission;

  // ---------- per-frame update ----------
  world.update = (dt) => {
    world.time += dt;
    if (!world.shotFreeze) {
      for (const f of world.floaters) { f.t += dt; f.y -= dt * 0.55; }
      world.floaters = world.floaters.filter((f) => f.t < f.dur);
      for (const p of world.particles) {
        p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 2.2 * dt;
      }
      world.particles = world.particles.filter((p) => p.t < p.dur);
      for (const p of world.projectiles) p.t += dt;
      world.projectiles = world.projectiles.filter((p) => p.t < p.dur);
      if (world.banner) {
        world.banner.t += dt;
        if (world.banner.t >= world.banner.dur) world.banner = null;
      }
      for (const u of world.units) {
        if (u.flash > 0) u.flash -= dt;
        if (!u.alive && u.deathT > 0 && u.deathT < 1) u.deathT = Math.min(1, u.deathT + dt * 1.4);
      }
    }
    // Animation queue (enemy phase can run at 2x).
    const stepDt = dt * (world.phase === 'enemy' ? world.speed : 1);
    let guard = 0;
    while (world.queue.length && guard < 8) {
      guard += 1;
      const step = world.queue[0];
      if (!step.started) { step.started = true; step.onStart?.(); }
      step.t += stepDt;
      step.onUpdate?.(Math.min(1, step.t / step.dur));
      if (step.t < step.dur) break;
      world.queue.shift();
      step.onDone?.();
    }
    world.busy = world.queue.length > 0;
    if (!world.busy && world.screen === 'battle' && world.phase === 'enemy') {
      world.phaseTimer -= dt * world.speed;
      if (world.phaseTimer <= 0) runNextEnemy();
    }
  };

  // ---------- forecast helpers for the UI ----------
  /** Preview for the hovered enemy, if the selected hero could strike it now. */
  world.hoverPreview = () => {
    const unit = selected();
    if (!unit || !world.hover || world.busy || world.phase !== 'player') return null;
    const target = unitAt(world, world.hover.x, world.hover.y);
    if (!target) return null;
    if (world.mode === 'ability' && unit.ability) {
      const ability = unit.ability;
      if (ability.kind === 'strike' && target.side === 'enemy'
          && inRange(world, unit, unit.x, unit.y, target, ability.range)) {
        return {
          kind: 'strike', target,
          preview: previewAttack(world, unit, target, {
            abilityName: ability.name, dmgMod: ability.dmgMod ?? 0,
            hitMod: ability.hitMod ?? 0, stun: ability.stun,
          }),
        };
      }
      if (ability.kind === 'ally' && target.side === 'player'
          && inRange(world, unit, unit.x, unit.y, target, ability.range)) {
        return { kind: 'heal', target, heal: previewHeal(unit, target) };
      }
      return null;
    }
    if ((world.mode === 'move' || world.mode === 'action') && target.side === 'enemy'
        && inRange(world, unit, unit.x, unit.y, target)) {
      return { kind: 'strike', target, preview: previewAttack(world, unit, target, {}) };
    }
    return null;
  };

  world.snapshot = () => ({
    screen: world.screen,
    mission: world.missionIndex,
    missionTitle: world.mission.title,
    phase: world.phase,
    turn: world.turn,
    mode: world.mode,
    busy: world.busy,
    selected: selected()?.name ?? null,
    objective: world.mission.objective,
    heroesAlive: aliveOf('player').length,
    enemiesAlive: aliveOf('enemy').length,
    heroesActed: aliveOf('player').filter((u) => u.acted).length,
    unlocked: world.unlocked,
    helpOpen: world.helpOpen,
    result: world.result ? { won: world.result.won, stars: world.result.stars } : null,
    logTail: world.logLines.slice(-4).map((l) => l.text),
    units: world.units.map((u) => ({
      name: u.name, cls: u.cls, side: u.side, x: u.x, y: u.y,
      hp: u.hp, maxHp: u.maxHp, alive: u.alive, acted: u.acted, level: u.level,
    })),
  });

  return world;
}
