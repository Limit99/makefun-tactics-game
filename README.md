# The Ninth Banner

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/Limit99/makefun-tactics-game/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/Limit99/makefun-tactics-game/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

Eight banners burned. Yours still flies.

**The Ninth Banner** is a complete turn-based tactics campaign in the browser:
command six named heroes — Ser Aldric the Knight, Mira the Spearman, Tamsin the
Archer, Orin the Mage, Sister Wren the Healer and Kip the Rogue — across three
missions with rising difficulty and different objectives (rout the raiders at
the ford, hold the banner fort for six turns, then defeat Warlord Vesskar).

## How it plays

- Click a hero: **blue tiles** are the movement range (terrain costs apply —
  forest and hills cost 2, rivers and peaks block), the **red ring** is the
  attack range, and a dashed line previews the exact path.
- Hover an enemy to see the full forecast before committing: hit chance,
  damage, crit chance, the counter-attack you would take, and why (forest
  cover, high ground, backstab, braced spear…). The battle log then shows the
  roll: "Hit 81% — rolled 37."
- Terrain matters: forest gives cover (+20 evade), hills give +2 damage and
  +1 range to ranged units, forts give +3 defense and heal 4 HP a turn.
- Every hero has an ability: Shield Bash (stun), Brace (counter stance),
  Longshot, Fireball (3×3 blast), Mend, and Smoke Bomb. The Rogue deals
  Backstab damage from behind or the flank — facing matters.
- The initiative bar across the top shows the acting order with HP and
  acted checkmarks. The enemy AI focuses wounded heroes, hunts your healer,
  avoids suicidal counters, heals its own, takes cover, and marches on the
  banner tile in the hold mission. Enemy turns animate step by step (2× speed
  button included).
- Heroes earn XP, level up, and keep their levels between missions
  (localStorage). Victory is rated in stars: win, no heroes lost, under par.

## Controls

Mouse: click to select / move / attack, hover for previews, right-click cancels.
Keyboard: arrows or WASD move the tile cursor, Enter confirms, Tab cycles ready
heroes, E ends the turn, Esc cancels, H opens help, M mutes. Synthesized
WebAudio sound effects and a quiet chord-pad soundtrack; no audio files.

## Running it

Open `game/index.html` in a desktop browser — it plays fully offline, no
build step, no libraries, pure canvas 2D. `?seed=N` fixes every combat roll.
For a local server: `node serve.ts` (Node 22). `node main.ts` packages the
entry into `MAKEFUN_OUTPUT_DIR` (or `/output`) with a `dossier.json`.

## Layout

- `game/src/config.js` — terrain, classes, tuning
- `game/src/maps.js` — the three missions
- `game/src/pathfinding.js` — Dijkstra movement, attack rings, AI distance fields
- `game/src/combat.js` — hit/damage/crit/backstab/counter math and previews
- `game/src/ai.js` — enemy decision scoring
- `game/src/world.js` — state, phases, abilities, XP, win/lose
- `game/src/render.js` / `panels.js` — board, unit art, HUD, screens
- `game/src/input.js`, `audio.js`, `shots.js`, `main.js` — input, sound, screenshot scenes, boot
