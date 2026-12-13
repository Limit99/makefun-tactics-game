// Enemy AI: for each enemy unit, score every (destination, target) pair it can
// reach this turn and pick the best. It focuses wounded heroes, prefers killing
// healers and mages, avoids suicidal counters, likes forest/fort cover, heals
// its own wounded, and walks toward the banner fort when it cannot attack.
import { reachableTiles, terrainAt, manhattan, inRange, distanceField, key } from './pathfinding.js';
import { previewAttack, previewHeal } from './combat.js';

const TARGET_VALUE = { healer: 26, mage: 22, archer: 16, rogue: 12, spearman: 10, knight: 6 };

function expectedDamage(preview) {
  const critExtra = (preview.critChance / 100) * (preview.critDmg - preview.dmg);
  return (preview.hit / 100) * (preview.dmg + critExtra);
}

function attackScore(world, unit, dest, target, opts = {}) {
  const preview = previewAttack(world, unit, target, { fromX: dest.x, fromY: dest.y, ...opts });
  let score = expectedDamage(preview) * 3;
  if (preview.lethal) score += 55 + (preview.hit / 100) * 40; // finishing blow
  score += TARGET_VALUE[target.cls] ?? 8;
  score += (1 - target.hp / target.maxHp) * 22; // focus the wounded
  if (opts.stun) score += 14;
  if (preview.counter) {
    const counterPain = expectedDamage(preview.counter);
    score -= counterPain * 2.2;
    if (preview.counter.lethal && !preview.lethal) score -= 70; // do not trade into death
  }
  return score;
}

function coverScore(world, dest) {
  const t = terrainAt(world, dest.x, dest.y);
  return t.evade * 0.22 + t.def * 2.4 + t.dmg * 1.2;
}

/** Rough danger: heroes who could plausibly reach and hit this tile next turn. */
function dangerScore(world, unit, dest) {
  let danger = 0;
  for (const hero of world.units) {
    if (!hero.alive || hero.side !== 'player') continue;
    const reach = hero.mov + hero.range[1];
    if (manhattan(dest.x, dest.y, hero.x, hero.y) <= reach) danger += hero.atk * 0.32;
  }
  // A healthy brute or boss cares much less about incoming hits.
  const toughness = unit.hp / 14;
  return danger / Math.max(1, toughness);
}

/**
 * Plan one enemy activation. Returns { path, dest, action } where action is
 * {type:'attack'|'ability'|'heal'|'wait', targetId?}. The world animates it.
 */
export function planEnemyAction(world, unit) {
  const reachable = reachableTiles(world, unit);
  const heroes = world.units.filter((u) => u.alive && u.side === 'player');
  const allies = world.units.filter((u) => u.alive && u.side === 'enemy');
  const ability = unit.ability;

  // Healers patch the most wounded ally they can reach, if it is worth it.
  if (ability?.kind === 'ally') {
    let bestHeal = null;
    for (const dest of reachable.values()) {
      for (const ally of allies) {
        if (ally === unit && ally.hp > ally.maxHp * 0.4) continue;
        if (!inRange(world, unit, dest.x, dest.y, ally, ability.range)) continue;
        const { effective } = previewHeal(unit, ally);
        if (effective < 5) continue;
        const score = effective * 3.2 + coverScore(world, dest) - dangerScore(world, unit, dest);
        if (!bestHeal || score > bestHeal.score) {
          bestHeal = { score, path: dest.path, dest, action: { type: 'heal', targetId: ally.id } };
        }
      }
    }
    if (bestHeal) return bestHeal;
  }

  let best = null;
  for (const dest of reachable.values()) {
    for (const hero of heroes) {
      if (inRange(world, unit, dest.x, dest.y, hero)) {
        const score = attackScore(world, unit, dest, hero)
          + coverScore(world, dest) - dangerScore(world, unit, dest) * 0.55;
        if (!best || score > best.score) {
          best = { score, path: dest.path, dest, action: { type: 'attack', targetId: hero.id } };
        }
      }
      // Boss Sunder / strike abilities, when adjacent and the trade is good.
      if (ability?.kind === 'strike' && inRange(world, unit, dest.x, dest.y, hero, ability.range)) {
        const score = attackScore(world, unit, dest, hero, {
          dmgMod: ability.dmgMod ?? 0, hitMod: ability.hitMod ?? 0, stun: ability.stun,
        }) + 6 + coverScore(world, dest) - dangerScore(world, unit, dest) * 0.55;
        if (!best || score > best.score) {
          best = { score, path: dest.path, dest, action: { type: 'ability', targetId: hero.id } };
        }
      }
    }
  }
  if (best && best.score > -30) return best;

  // No attack in reach: advance. In the hold mission the warband heads for the
  // banner tile; otherwise each enemy hunts the nearest hero it can hurt.
  const goals = world.mission.objectiveKind === 'hold' && world.mission.bannerTile
    ? [world.mission.bannerTile, ...heroes.map((h) => ({ x: h.x, y: h.y }))]
    : heroes.map((h) => ({ x: h.x, y: h.y }));
  const field = distanceField(world, goals);
  let bestMove = null;
  for (const dest of reachable.values()) {
    const dist = field.get(key(dest.x, dest.y)) ?? 99;
    const takesBanner = world.mission.bannerTile
      && dest.x === world.mission.bannerTile.x && dest.y === world.mission.bannerTile.y;
    const score = -dist * 4 + coverScore(world, dest) - dangerScore(world, unit, dest) * 0.4
      + (takesBanner ? 500 : 0);
    if (!bestMove || score > bestMove.score) {
      bestMove = { score, path: dest.path, dest, action: { type: 'wait' } };
    }
  }
  return bestMove ?? { path: [{ x: unit.x, y: unit.y }], dest: { x: unit.x, y: unit.y }, action: { type: 'wait' } };
}
