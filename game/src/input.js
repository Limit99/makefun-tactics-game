// Mouse + keyboard input. Clicks hit registered UI buttons first, then board
// tiles. Keyboard: arrows/WASD move a tile cursor, Enter confirms, Tab cycles
// ready heroes, E ends the turn, Esc cancels, H help, M mute.
import { BOARD, VIEW } from './config.js';

export function createInput(canvas, world, actions) {
  function toGameCoords(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * VIEW.width,
      y: ((event.clientY - rect.top) / rect.height) * VIEW.height,
    };
  }

  function tileAt(point) {
    const x = Math.floor((point.x - BOARD.x) / BOARD.tile);
    const y = Math.floor((point.y - BOARD.y) / BOARD.tile);
    if (x < 0 || y < 0 || x >= BOARD.cols || y >= BOARD.rows) return null;
    return { x, y };
  }

  function buttonAt(point) {
    for (let i = world.buttons.length - 1; i >= 0; i -= 1) {
      const b = world.buttons[i];
      if (point.x >= b.x && point.x <= b.x + b.w && point.y >= b.y && point.y <= b.y + b.h) {
        return b;
      }
    }
    return null;
  }

  canvas.addEventListener('pointermove', (event) => {
    const point = toGameCoords(event);
    world.mouse = point;
    if (world.screen === 'title') {
      const b = buttonAt(point);
      world.missionHover = b?.name.startsWith('mission-')
        ? Number(b.name.slice('mission-'.length)) : -1;
      return;
    }
    if (world.screen === 'battle') {
      const tile = tileAt(point);
      if (tile) {
        world.cursorVisible = false;
        world.hoverTile(tile.x, tile.y);
      } else {
        world.hover = null;
        world.pathPreview = [];
      }
    }
  });

  canvas.addEventListener('pointerdown', (event) => {
    actions.unlockAudio();
    const point = toGameCoords(event);
    world.mouse = point;
    if (event.button === 2) { // right-click cancels targeting/selection
      actions.cancel();
      return;
    }
    const button = buttonAt(point);
    if (button) {
      if (button.enabled) actions.button(button.name);
      return;
    }
    if (world.screen === 'battle' && !world.helpOpen) {
      const tile = tileAt(point);
      if (tile) world.clickTile(tile.x, tile.y);
    }
  });

  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  window.addEventListener('keydown', (event) => {
    const keyName = event.key.toLowerCase();
    if (['tab', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(keyName)) {
      event.preventDefault();
    }
    actions.unlockAudio();
    if (keyName === 'm') { actions.button('mute'); return; }
    if (keyName === 'h') { actions.button(world.helpOpen ? 'close-help' : 'help'); return; }
    if (world.helpOpen) {
      if (keyName === 'escape' || keyName === 'enter') actions.button('close-help');
      return;
    }
    if (world.screen === 'title') {
      if (keyName === 'enter' || keyName === ' ') actions.button('mission-0');
      if (['1', '2', '3'].includes(keyName)) actions.button(`mission-${Number(keyName) - 1}`);
      return;
    }
    if (world.screen === 'victory' || world.screen === 'defeat') {
      if (keyName === 'enter') {
        actions.button(world.result?.won && world.missionIndex < 2 ? 'next' : 'retry');
      }
      if (keyName === 'r') actions.button('retry');
      if (keyName === 'escape') actions.button('title');
      return;
    }
    // Battle keys.
    const moves = {
      arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1],
      arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0],
    };
    if (moves[keyName]) {
      const [dx, dy] = moves[keyName];
      world.cursor = {
        x: Math.max(0, Math.min(BOARD.cols - 1, world.cursor.x + dx)),
        y: Math.max(0, Math.min(BOARD.rows - 1, world.cursor.y + dy)),
      };
      world.cursorVisible = true;
      world.hoverTile(world.cursor.x, world.cursor.y);
      return;
    }
    if (keyName === 'enter' || keyName === ' ') {
      world.cursorVisible = true;
      world.clickTile(world.cursor.x, world.cursor.y);
      return;
    }
    if (keyName === 'tab') { actions.nextHero(); return; }
    if (keyName === 'escape') { actions.cancel(); return; }
    if (keyName === 'e') { actions.button('end-turn'); return; }
    if (keyName === 'r') { actions.button('restart'); }
  });

  return { tileAt, buttonAt };
}
