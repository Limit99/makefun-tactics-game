// Boot and the one loop. ?seed=N fixes every combat roll. ?shot=cover|title|
// ability|victory stages a frozen scene for screenshots. window.__banner is the
// playtest hook: snapshot() plus tile/button centers for real mouse clicks.
import { createRandom } from './random.js';
import { createAudio } from './audio.js';
import { createWorld } from './world.js';
import { createRenderer, tileCenter } from './render.js';
import { createInput } from './input.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const audio = createAudio();
const world = createWorld(createRandom(seed), audio);
const renderer = createRenderer(canvas);

const actions = {
  unlockAudio: () => audio.unlock(),
  cancel: () => {
    if (world.helpOpen) { world.helpOpen = false; return; }
    const unit = world.selected();
    if (world.mode === 'ability' && unit) {
      world.mode = unit.hasMoved ? 'action' : 'move';
      world.abilityTiles = [];
      if (world.mode === 'move') world.selectUnit(unit);
      return;
    }
    world.deselect();
  },
  nextHero: () => {
    if (world.screen !== 'battle' || world.phase !== 'player' || world.busy) return;
    const ready = world.units.filter((u) => u.alive && u.side === 'player' && !u.acted);
    if (!ready.length) return;
    const current = ready.findIndex((u) => u.id === world.selectedId);
    world.selectUnit(ready[(current + 1) % ready.length]);
  },
  button: (name) => {
    if (name.startsWith('mission-')) {
      const index = Number(name.slice('mission-'.length));
      if (index + 1 <= world.unlocked) world.startMission(index);
      return;
    }
    if (name.startsWith('chip-')) {
      const unit = world.units.find((u) => u.id === Number(name.slice(5)));
      if (unit && world.screen === 'battle' && !world.busy) world.selectUnit(unit);
      return;
    }
    switch (name) {
      case 'ability': world.abilityButton(); break;
      case 'wait': world.waitButton(); break;
      case 'undo': world.undoMove(); break;
      case 'end-turn': world.endTurn(); break;
      case 'speed': world.speed = world.speed === 1 ? 2 : 1; audio.select(); break;
      case 'help': world.helpOpen = true; break;
      case 'close-help': world.helpOpen = false; break;
      case 'mute': audio.toggleMute(); break;
      case 'restart': if (world.screen === 'battle') world.startMission(world.missionIndex); break;
      case 'retry': world.startMission(world.missionIndex); break;
      case 'next': world.startMission(Math.min(2, world.missionIndex + 1)); break;
      case 'title': world.toTitle(); break;
      default: break;
    }
  },
};

createInput(canvas, world, actions);

window.__banner = {
  world,
  snapshot: () => world.snapshot(),
  tileCenter: (x, y) => tileCenter(x, y),
  buttonCenter: (name) => {
    const b = world.buttons.find((btn) => btn.name === name);
    return b ? { x: b.x + b.w / 2, y: b.y + b.h / 2, enabled: b.enabled } : null;
  },
  startMission: (index) => world.startMission(index),
};

let lastStatus = '';
function announce() {
  const snap = world.snapshot();
  const text = snap.screen === 'title'
    ? 'The Ninth Banner. Choose a mission.'
    : `${snap.missionTitle}. Turn ${snap.turn}, ${snap.phase} phase. ` +
      `${snap.heroesAlive} heroes standing, ${snap.enemiesAlive} enemies remain. ${snap.objective}`;
  if (text !== lastStatus) {
    lastStatus = text;
    status.textContent = text;
  }
}

if (shot) {
  stageShot(shot, world);
  let painted = 0;
  const paint = () => {
    renderer.draw(world);
    painted += 1;
    if (painted < 3) requestAnimationFrame(paint);
    else window.__shotReady = true;
  };
  requestAnimationFrame(paint);
} else {
  let last = performance.now();
  const frame = (now) => {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    world.update(dt);
    audio.updateMusic(dt, world.screen === 'battle');
    renderer.draw(world);
    announce();
  };
  requestAnimationFrame(frame);
}
