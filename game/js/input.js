// input.js — keyboard and mouse state, one clear job: read the player's hands.
export const keys = Object.create(null);
export const mouse = { x: 0, y: 0, clicked: false, clickX: 0, clickY: 0 };

const KEYMAP = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  KeyX: 'pass', KeyJ: 'pass',
  Space: 'shoot', KeyK: 'shoot',
  ShiftLeft: 'sprint', ShiftRight: 'sprint',
  KeyR: 'restart', KeyM: 'mute', Enter: 'start',
};

// Edge presses are queued at event time, so a quick tap that lands between
// two frames is never lost.
const pressQueue = new Set();

export function initInput(canvas) {
  window.addEventListener('keydown', (e) => {
    const action = KEYMAP[e.code];
    if (action) {
      keys[action] = true;
      if (!e.repeat) pressQueue.add(action);
      if (action === 'shoot' || action === 'up' || action === 'down') e.preventDefault();
    }
  });
  window.addEventListener('keyup', (e) => {
    const action = KEYMAP[e.code];
    if (action) keys[action] = false;
  });
  window.addEventListener('blur', () => {
    for (const k of Object.keys(keys)) keys[k] = false;
  });
  canvas.addEventListener('mousemove', (e) => {
    const r = canvas.getBoundingClientRect();
    mouse.x = (e.clientX - r.left) * (canvas.width / r.width);
    mouse.y = (e.clientY - r.top) * (canvas.height / r.height);
  });
  canvas.addEventListener('mousedown', (e) => {
    const r = canvas.getBoundingClientRect();
    mouse.clickX = (e.clientX - r.left) * (canvas.width / r.width);
    mouse.clickY = (e.clientY - r.top) * (canvas.height / r.height);
    mouse.clicked = true;
  });
}

// Edge-triggered press: true once per physical key-down.
export function wasPressed(action) {
  if (pressQueue.has(action)) {
    pressQueue.delete(action);
    return true;
  }
  return false;
}

export function moveVector() {
  let x = 0;
  let y = 0;
  if (keys.left) x -= 1;
  if (keys.right) x += 1;
  if (keys.up) y -= 1;
  if (keys.down) y += 1;
  if (x !== 0 && y !== 0) {
    x *= 0.7071;
    y *= 0.7071;
  }
  return { x, y };
}
