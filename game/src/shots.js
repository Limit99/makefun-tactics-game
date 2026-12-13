// Screenshot scenes behind ?shot=cover|title|ability|victory. Each stages a
// real mid-game state through the same world rules (selection overlays, damage
// preview, fireball targeting, victory tally) and freezes animation so the
// frame is stable and seed-reproducible.
import { attackRing } from './pathfinding.js';

function place(world, name, x, y, hp = null, acted = false) {
  const unit = world.units.find((u) => u.name === name);
  if (!unit) return null;
  unit.x = x; unit.y = y; unit.drawX = x; unit.drawY = y;
  if (hp !== null) unit.hp = Math.min(unit.maxHp, hp);
  unit.acted = acted;
  return unit;
}

function stageCover(world) {
  // Mission II mid-hold: the warband is at the walls, Tamsin on the fort has a
  // brute in her sights — move tiles, attack ring and damage preview all show.
  world.startMission(1);
  world.turn = 4;
  world.banner = null;
  place(world, 'Ser Aldric', 6, 3, 29, true);
  place(world, 'Mira', 6, 5, 24, true);
  const tamsin = place(world, 'Tamsin', 5, 3, 21);
  place(world, 'Orin', 4, 5, 18);
  place(world, 'Sister Wren', 4, 4, 25, true);
  place(world, 'Kip', 7, 6, 19);
  // Enemies share names, so address them by roster order.
  const enemies = world.units.filter((u) => u.side === 'enemy');
  const spots = [
    [8, 3, 17], // raider
    [8, 5, 22], // raider
    [7, 4, 14], // wolf on the road, inside Tamsin's range
    [9, 2, 22], // crossbow
    [9, 6, 16], // cultist
    [7, 1, 20], // north raider
    [7, 7, 13], // south wolf
    [10, 5, 23], // acolyte
  ];
  enemies.forEach((enemy, i) => {
    const [x, y, hp] = spots[i];
    enemy.x = x; enemy.y = y; enemy.drawX = x; enemy.drawY = y; enemy.hp = hp;
  });
  world.logLines = [];
  world.log('— Your turn 4 —', 'title');
  world.log('Hold the banner: turn 4 of 6. The warband is at the walls.', 'objective');
  world.log('Ser Aldric hits Raider for 8. Hit 81% — rolled 37.', 'good');
  world.log('Crossbow hits Mira for 6. Hit 74% — rolled 52.', 'bad');
  world.log('Sister Wren mends Ser Aldric for 9 HP (29/36).', 'good');
  world.log('Tamsin ready. Click a blue tile to move, or a red-ringed enemy to strike now.', 'info');
  // Deterministic XP so the frame does not depend on a saved campaign.
  world.units.filter((u) => u.side === 'player')
    .forEach((hero, i) => { hero.level = 1; hero.xp = [64, 38, 46, 52, 71, 29][i]; });
  world.selectUnit(tamsin);
  // Hover the wolf on the road: preview panel shows hit/damage/no-counter.
  world.hoverTile(7, 4);
  world.floater(8, 3.1, '-8', '#ffffff', 22);
  world.floater(6, 2.1, '✓', '#8fe3a8', 20);
  world.shotFreeze = true;
}

function stageTitle(world) {
  world.screen = 'title';
  world.unlocked = 3; // show all three missions open on the cover card row
  world.missionHover = 1;
  world.shotFreeze = true;
}

function stageAbility(world) {
  // Mission III: Orin lines up a Fireball over Vesskar's guard.
  world.startMission(2);
  world.turn = 3;
  world.banner = null;
  place(world, 'Ser Aldric', 4, 4, 31, true);
  place(world, 'Mira', 4, 3, 26);
  place(world, 'Tamsin', 3, 6, 24, true);
  const orin = place(world, 'Orin', 4, 5, 20);
  place(world, 'Sister Wren', 3, 4, 23);
  place(world, 'Kip', 5, 6, 22);
  const enemies = world.units.filter((u) => u.side === 'enemy');
  const spots = [
    [7, 3, 49], // Vesskar
    [6, 4, 38], // brute
    [5, 3, 18], // raider
    [7, 5, 21], // raider
    [8, 2, 22], // crossbow
    [8, 4, 15], // cultist
    [8, 3, 20], // acolyte
    [6, 6, 12], // wolf
    [6, 1, 20], // wolf
  ];
  enemies.forEach((enemy, i) => {
    const [x, y, hp] = spots[i];
    enemy.x = x; enemy.y = y; enemy.drawX = x; enemy.drawY = y; enemy.hp = hp;
  });
  orin.level = 3;
  orin.xp = 66;
  world.logLines = [];
  world.log('— Your turn 3 —', 'title');
  world.log('Kip backstabs War Wolf for 13. Hit 88% — rolled 24.', 'good');
  world.log('Vesskar hits Ser Aldric for 9. Hit 79% — rolled 41.', 'bad');
  world.log('Fireball: explodes over a 3x3 area at range 2-3. Click a highlighted target.', 'objective');
  world.selectUnit(orin);
  world.mode = 'ability';
  world.abilityTiles = attackRing(world, orin, orin.x, orin.y, orin.ability.range);
  world.moveTiles = new Map();
  world.hoverTile(6, 4); // blast covers brute, raider, cultist, wolf…
  world.floater(5.7, 5.45, 'BACKSTAB -13', '#f2c14e', 19);
  world.shotFreeze = true;
}

function stageVictory(world) {
  world.startMission(1);
  world.turn = 6;
  world.banner = null;
  const heroes = world.units.filter((u) => u.side === 'player');
  const levels = [3, 2, 3, 2, 2, 3];
  heroes.forEach((hero, i) => {
    hero.level = levels[i];
    hero.xp = [40, 65, 22, 80, 54, 31][i];
    hero.hp = Math.max(9, hero.maxHp - [5, 8, 3, 6, 0, 11][i]);
  });
  for (const enemy of world.units.filter((u) => u.side === 'enemy')) {
    enemy.alive = false;
    enemy.deathT = 1;
  }
  world.stats = { kills: 10, heroesLost: 0, damageDealt: 214, heals: 5 };
  world.logLines = [];
  world.log('The banner still flies after 6 turns!', 'good');
  world.endMission(true);
  world.shotFreeze = true;
}

export function stageShot(name, world) {
  if (name === 'cover') stageCover(world);
  else if (name === 'ability') stageAbility(world);
  else if (name === 'victory') stageVictory(world);
  else stageTitle(world);
}
