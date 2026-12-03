// Keyboard and pointer input. Held keys steer and drive; one-shot presses
// (start, pause, menus) are queued as bit flags and taken once by the loop,
// so a press between two frames is never lost and never counted twice.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_RESPAWN = 4;
export const ACTION_MUTE = 8;
export const ACTION_LEFT = 16;
export const ACTION_RIGHT = 32;
export const ACTION_UP = 64;
export const ACTION_DOWN = 128;

const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const RESPAWN = new Set(['KeyR']);
const MUTE = new Set(['KeyM']);
const BOOST = new Set(['ShiftLeft', 'ShiftRight', 'KeyB']);

export function createInput(target) {
  let left = false;
  let right = false;
  let up = false;
  let down = false;
  let handbrake = false;
  let boost = false;
  let actions = 0;
  let mouse = { x: 0, y: 0, clicked: false };

  function onKeyDown(event) {
    if (LEFT.has(event.code)) {
      left = true;
      if (!event.repeat) actions |= ACTION_LEFT;
    } else if (RIGHT.has(event.code)) {
      right = true;
      if (!event.repeat) actions |= ACTION_RIGHT;
    } else if (UP.has(event.code)) {
      up = true;
      if (!event.repeat) actions |= ACTION_UP;
    } else if (DOWN.has(event.code)) {
      down = true;
      if (!event.repeat) actions |= ACTION_DOWN;
    } else if (CONFIRM.has(event.code)) {
      if (event.code === 'Space') handbrake = true;
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (RESPAWN.has(event.code)) {
      if (!event.repeat) actions |= ACTION_RESPAWN;
    } else if (MUTE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_MUTE;
    } else if (BOOST.has(event.code)) boost = true;
    else return;
    event.preventDefault();
  }

  function onKeyUp(event) {
    if (LEFT.has(event.code)) left = false;
    else if (RIGHT.has(event.code)) right = false;
    else if (UP.has(event.code)) up = false;
    else if (DOWN.has(event.code)) down = false;
    else if (event.code === 'Space') handbrake = false;
    else if (BOOST.has(event.code)) boost = false;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', () => {
    left = false;
    right = false;
    up = false;
    down = false;
    handbrake = false;
    boost = false;
  });
  target.addEventListener('pointerdown', (event) => {
    const rect = target.getBoundingClientRect();
    mouse = { x: event.clientX - rect.left, y: event.clientY - rect.top, clicked: true };
    actions |= ACTION_CONFIRM;
  });
  target.addEventListener('pointermove', (event) => {
    const rect = target.getBoundingClientRect();
    mouse.x = event.clientX - rect.left;
    mouse.y = event.clientY - rect.top;
  });

  return {
    /** The driving input car.step wants: throttle, brake, steer, handbrake, boost. */
    drive() {
      return {
        throttle: up ? 1 : 0,
        brake: down ? 1 : 0,
        steer: (right ? 1 : 0) - (left ? 1 : 0),
        handbrake,
        boost,
      };
    },
    /** One-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** The last pointer position in canvas CSS pixels, and whether it just clicked. */
    pointer() {
      const p = mouse;
      mouse = { x: p.x, y: p.y, clicked: false };
      return p;
    },
    /** Menu nudges (left/right/up/down) as one-shot flags, for car/track pickers. */
    takeMenu() {
      const taken = actions & (ACTION_LEFT | ACTION_RIGHT | ACTION_UP | ACTION_DOWN);
      actions &= ~(ACTION_LEFT | ACTION_RIGHT | ACTION_UP | ACTION_DOWN);
      return taken;
    },
  };
}
