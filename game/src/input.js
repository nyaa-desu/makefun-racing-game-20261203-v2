// Keyboard and mouse: arrows/WASD to drive, Shift to drift, Space for nitro, P to
// pause, Enter to confirm. Mouse clicks land on the title cards and results buttons
// (the renderer owns those hit boxes); the game also steers toward a held mouse
// position while racing, so the mouse alone can drive.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;

const KEYMAP = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  ShiftLeft: 'drift', ShiftRight: 'drift',
  Space: 'nitro',
};

export function createInput(canvas) {
  const held = new Set();
  const actions = { bits: 0 };
  const clicks = [];
  let mouse = null;

  window.addEventListener('keydown', (event) => {
    if (event.code === 'Enter') actions.bits |= ACTION_CONFIRM;
    if (event.code === 'KeyP') actions.bits |= ACTION_PAUSE;
    if (KEYMAP[event.code]) {
      held.add(KEYMAP[event.code]);
      if (event.code === 'Space' || event.code.startsWith('Arrow')) event.preventDefault();
    }
  });
  window.addEventListener('keyup', (event) => {
    if (KEYMAP[event.code]) held.delete(KEYMAP[event.code]);
  });
  window.addEventListener('blur', () => held.clear());
  canvas.addEventListener('pointerdown', (event) => {
    const rect = canvas.getBoundingClientRect();
    mouse = { x: event.clientX - rect.left, y: event.clientY - rect.top, down: true };
    clicks.push({ x: mouse.x, y: mouse.y });
  });
  canvas.addEventListener('pointermove', (event) => {
    if (!mouse) return;
    const rect = canvas.getBoundingClientRect();
    mouse.x = event.clientX - rect.left;
    mouse.y = event.clientY - rect.top;
  });
  window.addEventListener('pointerup', () => {
    if (mouse) mouse.down = false;
  });

  // The drive state for this frame: throttle 0..1, brake, steer -1..1, drift, nitro.
  function drive() {
    const steerKeys = (held.has('left') ? -1 : 0) + (held.has('right') ? 1 : 0);
    return {
      throttle: held.has('up') ? 1 : 0,
      brake: held.has('down'),
      steer: steerKeys,
      drift: held.has('drift'),
      nitro: held.has('nitro'),
      mouse,
    };
  }

  function takeActions() {
    const bits = actions.bits;
    actions.bits = 0;
    return bits;
  }

  function takeClick() {
    return clicks.shift() ?? null;
  }

  return { drive, takeActions, takeClick };
}
