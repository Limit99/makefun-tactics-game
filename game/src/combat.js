// Combat math: hit chance, damage, crits, facing/backstab, terrain effects and
// counter-attacks. previewAttack is what the UI shows before you commit;
// resolveAttack rolls the same numbers and applies them, so the preview never lies.
import { terrainAt, inRange } from './pathfinding.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** Where the attacker stands relative to the defender's facing: front, side or back. */
export function facingRelation(attackerTile, defender) {
  const dx = Math.sign(attackerTile.x - defender.x);
  const dy = Math.sign(attackerTile.y - defender.y);
  const dot = dx * defender.facing.x + dy * defender.facing.y;
  if (dot > 0) return 'front';
  if (dot < 0) return 'back';
  return 'side';
}

/**
 * Full forecast of one attack from (fromX, fromY) — by default the attacker's tile.
 * opts: { dmgMod, hitMod, abilityName, isCounter, rangeOverride, noCounter }
 */
export function previewAttack(world, attacker, defender, opts = {}) {
  const fromX = opts.fromX ?? attacker.x;
  const fromY = opts.fromY ?? attacker.y;
  const atkTerrain = terrainAt(world, fromX, fromY);
  const defTerrain = terrainAt(world, defender.x, defender.y);
  const notes = [];

  let hit = 62 + attacker.skl - defender.eva - defTerrain.evade + (opts.hitMod ?? 0);
  if (defTerrain.evade > 0) notes.push(`${defTerrain.name} cover -${defTerrain.evade} hit`);
  if (defender.smoke > 0) { hit -= 35; notes.push('smoke -35 hit'); }
  if (opts.isCounter && attacker.brace > 0) { hit += 15; notes.push('Braced +15 hit'); }
  hit = clamp(Math.round(hit), 5, 99);

  let dmg = attacker.atk + atkTerrain.dmg + (opts.dmgMod ?? 0)
    - defender.def - defTerrain.def - (defender.brace > 0 ? 3 : 0);
  if (atkTerrain.dmg > 0) notes.push(`${atkTerrain.name} +${atkTerrain.dmg} dmg`);
  if (defTerrain.def > 0) notes.push(`${defTerrain.name} -${defTerrain.def} dmg taken`);
  if (defender.brace > 0) notes.push('Braced -3 dmg taken');
  if (opts.isCounter && attacker.brace > 0) { dmg += 5; notes.push('Braced counter +5 dmg'); }

  const relation = facingRelation({ x: fromX, y: fromY }, defender);
  if (attacker.cls === 'rogue' && relation === 'back') { dmg += 5; notes.push('BACKSTAB +5 dmg'); }
  else if (attacker.cls === 'rogue' && relation === 'side') { dmg += 3; notes.push('flank +3 dmg'); }
  else if (relation === 'back') { dmg += 1; notes.push('from behind +1 dmg'); }

  dmg = Math.max(1, Math.round(dmg));
  const critChance = clamp(Math.round((attacker.skl - defender.eva) / 3) + (relation === 'back' ? 8 : 0), 0, 35);
  const critDmg = Math.round(dmg * 1.6);

  let counter = null;
  if (!opts.noCounter && defender.alive && !opts.isCounter
      && inRange(world, defender, defender.x, defender.y, { x: fromX, y: fromY })) {
    counter = previewAttack(world, defender, attacker, {
      fromX: defender.x, fromY: defender.y, isCounter: true, noCounter: true,
    });
    // The counter forecast must assume the attacker is standing on the preview tile.
    counter = { ...counter, targetTile: { x: fromX, y: fromY } };
  }

  return {
    attackerId: attacker.id, defenderId: defender.id,
    abilityName: opts.abilityName ?? null,
    hit, dmg, critChance, critDmg, relation, notes,
    lethal: dmg >= defender.hp,
    counter,
  };
}

/**
 * Roll and apply one attack. Returns the result for animation/log/XP handling.
 * Damage is applied here; death is flagged but the world owns removal + banners.
 */
export function resolveAttack(world, attacker, defender, opts = {}) {
  const preview = previewAttack(world, attacker, defender, opts);
  const roll = world.rng.roll100();
  const hit = roll <= preview.hit;
  let dmg = 0;
  let crit = false;
  if (hit) {
    crit = world.rng.roll100() <= preview.critChance;
    dmg = crit ? preview.critDmg : preview.dmg;
    defender.hp = Math.max(0, defender.hp - dmg);
  }
  const killed = hit && defender.hp <= 0;
  let stunned = false;
  if (hit && !killed && opts.stun) {
    defender.stun = Math.max(defender.stun, 1);
    stunned = true;
  }
  // Being attacked turns you toward the attacker (unless it came from behind).
  if (!killed && preview.relation !== 'back') {
    defender.facing = {
      x: Math.sign((opts.fromX ?? attacker.x) - defender.x),
      y: Math.sign((opts.fromY ?? attacker.y) - defender.y),
    };
    if (defender.facing.x !== 0 && defender.facing.y !== 0) defender.facing.y = 0;
    if (defender.facing.x === 0 && defender.facing.y === 0) defender.facing = { x: -1, y: 0 };
  }
  return { preview, roll, hit, crit, dmg, killed, stunned };
}

/** How much a Mend-style ability would restore, capped at missing HP. */
export function previewHeal(healer, ally) {
  const amount = healer.ability?.heal ?? 10;
  return { amount, effective: Math.min(amount, ally.maxHp - ally.hp) };
}
