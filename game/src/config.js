// The Ninth Banner — tuning table: board geometry, terrain rules, unit classes.
// Everything balance-shaped lives here so combat, AI and rendering read one source.

export const VIEW = { width: 1280, height: 720 };
export const BOARD = { cols: 12, rows: 9, tile: 58, x: 18, y: 86 };
export const PANEL = { x: 728, y: 86, width: 534, height: 522 };
export const SAVE_KEY = 'ninth-banner-campaign-v1';

// Terrain: moveCost null means impassable. evade/def feed combat, dmg/rangeBonus
// apply to a unit standing on the tile, heal is granted at the start of its side's turn.
export const TERRAIN = {
  '.': { name: 'Plain', moveCost: 1, evade: 0, def: 0, dmg: 0, rangeBonus: 0, heal: 0,
         blurb: 'Open ground. No bonuses.' },
  '=': { name: 'Road', moveCost: 1, evade: 0, def: 0, dmg: 0, rangeBonus: 0, heal: 0,
         blurb: 'Packed dirt road. No bonuses.' },
  F: { name: 'Forest', moveCost: 2, evade: 20, def: 1, dmg: 0, rangeBonus: 0, heal: 0,
         blurb: 'Cover: +20 evade, +1 defense. Costs 2 to enter.' },
  H: { name: 'Hill', moveCost: 2, evade: 5, def: 1, dmg: 2, rangeBonus: 1, heal: 0,
         blurb: 'High ground: +2 damage, +1 range for ranged, +1 defense. Costs 2.' },
  '~': { name: 'River', moveCost: null, evade: 0, def: 0, dmg: 0, rangeBonus: 0, heal: 0,
         blurb: 'Deep water. No unit can enter.' },
  B: { name: 'Bridge', moveCost: 1, evade: 0, def: 0, dmg: 0, rangeBonus: 0, heal: 0,
         blurb: 'A plank bridge over the river.' },
  '#': { name: 'Fort', moveCost: 1, evade: 10, def: 3, dmg: 0, rangeBonus: 0, heal: 4,
         blurb: 'Stone walls: +3 defense, +10 evade, heals 4 HP each turn.' },
  '^': { name: 'Peak', moveCost: null, evade: 0, def: 0, dmg: 0, rangeBonus: 0, heal: 0,
         blurb: 'Sheer rock. No unit can enter.' },
};

// Unit classes. range is [min, max] in Manhattan tiles. ini orders the initiative bar.
// ability.kind: 'strike' (target an enemy), 'area' (target a tile), 'ally' (target a
// friendly unit), 'self' (instant stance).
export const CLASSES = {
  knight: { name: 'Knight', glyph: 'K', hp: 36, atk: 12, def: 7, mov: 4, skl: 82, eva: 6,
            range: [1, 1], ini: 5, ranged: false, color: '#2e7f86', trim: '#f2c14e',
            ability: { name: 'Shield Bash', kind: 'strike', range: [1, 1], dmgMod: -3, hitMod: 15,
                       stun: true, blurb: 'A shield slam: less damage, +15 hit, stuns the target for a turn.' },
            blurb: 'Armored wall. Shield Bash stuns.' },
  spearman: { name: 'Spearman', glyph: 'S', hp: 29, atk: 11, def: 5, mov: 5, skl: 84, eva: 11,
            range: [1, 2], ini: 7, ranged: false, color: '#3f8f5f', trim: '#e8dcc0',
            ability: { name: 'Brace', kind: 'self', blurb: 'Set the spear: +3 defense and +5 counter damage until next turn.' },
            blurb: 'Strikes at 1-2 tiles. Counters hard when Braced.' },
  archer: { name: 'Archer', glyph: 'A', hp: 24, atk: 11, def: 3, mov: 5, skl: 90, eva: 15,
            range: [2, 3], ini: 9, ranged: true, color: '#7a9a3d', trim: '#f2c14e',
            ability: { name: 'Longshot', kind: 'strike', range: [2, 4], dmgMod: 3, hitMod: -12,
                       blurb: 'One long arrow: range 2-4, +3 damage, -12 hit.' },
            blurb: 'Range 2-3. Hills extend her reach.' },
  mage: { name: 'Mage', glyph: 'M', hp: 22, atk: 14, def: 2, mov: 4, skl: 86, eva: 9,
            range: [1, 2], ini: 6, ranged: true, color: '#5b4a9e', trim: '#ffb347',
            ability: { name: 'Fireball', kind: 'area', range: [2, 3], radius: 1, dmgMod: -2, hitMod: -5,
                       blurb: '3x3 blast at range 2-3, every enemy inside.' },
            blurb: 'Glass cannon. Fireball clears clusters.' },
  healer: { name: 'Healer', glyph: 'H', hp: 25, atk: 8, def: 3, mov: 5, skl: 88, eva: 12,
            range: [1, 2], ini: 8, ranged: true, color: '#c9b458', trim: '#ffffff',
            ability: { name: 'Mend', kind: 'ally', range: [1, 2], heal: 13,
                       blurb: 'Restore 13 HP to an ally at range 1-2.' },
            blurb: 'Keeps the banner standing. Mend heals 13.' },
  rogue: { name: 'Rogue', glyph: 'R', hp: 27, atk: 11, def: 4, mov: 7, skl: 92, eva: 22,
            range: [1, 1], ini: 11, ranged: false, color: '#37474f', trim: '#e05252',
            ability: { name: 'Smoke Bomb', kind: 'self', blurb: 'Vanish in smoke: +35 evade until next turn.' },
            blurb: 'Moves 7. Backstab: +5 from behind, +3 from the side.' },
  raider: { name: 'Raider', glyph: 'r', hp: 26, atk: 11, def: 4, mov: 5, skl: 80, eva: 10,
            range: [1, 1], ini: 7, ranged: false, color: '#8e3b34', trim: '#d8c9a3',
            blurb: 'A river-bandit with a notched axe.' },
  brute: { name: 'Brute', glyph: 'b', hp: 44, atk: 14, def: 6, mov: 4, skl: 74, eva: 3,
            range: [1, 1], ini: 3, ranged: false, color: '#6e3a2a', trim: '#c0c0c0',
            blurb: 'Slow, huge, and very hard to move.' },
  crossbow: { name: 'Crossbow', glyph: 'x', hp: 22, atk: 11, def: 3, mov: 4, skl: 86, eva: 10,
            range: [2, 3], ini: 6, ranged: true, color: '#7a4a3a', trim: '#e8dcc0',
            blurb: 'Picks at your healers from the treeline.' },
  cultist: { name: 'Cultist', glyph: 'c', hp: 21, atk: 13, def: 2, mov: 4, skl: 84, eva: 8,
            range: [1, 2], ini: 6, ranged: true, color: '#4a2a5e', trim: '#e05252',
            blurb: 'Throws hex-fire that ignores cover less than it should.' },
  acolyte: { name: 'Acolyte', glyph: 'a', hp: 23, atk: 7, def: 3, mov: 5, skl: 85, eva: 11,
            range: [1, 2], ini: 8, ranged: true, color: '#5e4a3a', trim: '#ffb347',
            ability: { name: 'Dark Mend', kind: 'ally', range: [1, 2], heal: 11,
                       blurb: 'Restore 11 HP to an ally.' },
            blurb: 'Patches up the warband. Kill her first.' },
  wolf: { name: 'War Wolf', glyph: 'w', hp: 20, atk: 10, def: 2, mov: 7, skl: 84, eva: 18,
            range: [1, 1], ini: 12, ranged: false, color: '#7d7d8c', trim: '#e05252',
            blurb: 'Fast teeth. Circles around your line.' },
  warlord: { name: 'Warlord', glyph: 'W', hp: 58, atk: 16, def: 8, mov: 5, skl: 88, eva: 8,
            range: [1, 2], ini: 8, ranged: false, color: '#7a1f2b', trim: '#f2c14e', boss: true,
            ability: { name: 'Sunder', kind: 'strike', range: [1, 1], dmgMod: 4, hitMod: -5, stun: true,
                       blurb: 'A cleaving blow: +4 damage and stuns.' },
            blurb: 'Vesskar, who burned eight banners. Yours is the ninth.' },
};

// The six named heroes of the Ninth Banner, in deployment order.
export const SQUAD = [
  { cls: 'knight', name: 'Ser Aldric' },
  { cls: 'spearman', name: 'Mira' },
  { cls: 'archer', name: 'Tamsin' },
  { cls: 'mage', name: 'Orin' },
  { cls: 'healer', name: 'Sister Wren' },
  { cls: 'rogue', name: 'Kip' },
];

export const XP_PER_LEVEL = 100;
export const XP_HIT = 18;
export const XP_KILL = 34;
export const XP_HEAL = 22;
export const XP_SURVIVE = 12;
