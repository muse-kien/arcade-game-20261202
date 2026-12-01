// Keyboard + mouse input, kept as plain state the simulation reads.
// The canvas listens once; the world never touches the DOM itself.

export function createInput(canvas) {
  const input = {
    keys: new Set(),
    mouseX: 640,
    mouseY: 360,
    mouseDown: false,
    rightDown: false,
    pressed: new Set(), // keys pressed since last consume (edge-triggered)
    clicked: false, // left button pressed since last consume
    rightClicked: false,
  };

  const keyName = (e) => (e.key.length === 1 ? e.key.toLowerCase() : e.key);

  function onKeyDown(e) {
    const k = keyName(e);
    if ([' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) e.preventDefault();
    if (!input.keys.has(k)) input.pressed.add(k);
    input.keys.add(k);
  }
  function onKeyUp(e) {
    input.keys.delete(keyName(e));
  }
  function onMouseMove(e) {
    const rect = canvas.getBoundingClientRect();
    input.mouseX = ((e.clientX - rect.left) / rect.width) * 1280;
    input.mouseY = ((e.clientY - rect.top) / rect.height) * 720;
  }
  function onMouseDown(e) {
    if (e.button === 0) { input.mouseDown = true; input.clicked = true; }
    if (e.button === 2) { input.rightDown = true; input.rightClicked = true; }
  }
  function onMouseUp(e) {
    if (e.button === 0) input.mouseDown = false;
    if (e.button === 2) input.rightDown = false;
  }
  function onContext(e) { e.preventDefault(); }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);
  canvas.addEventListener('contextmenu', onContext);

  input.consumePressed = () => {
    const out = input.pressed;
    input.pressed = new Set();
    return out;
  };
  input.consumeClick = () => {
    const c = input.clicked;
    input.clicked = false;
    return c;
  };
  input.consumeRightClick = () => {
    const c = input.rightClicked;
    input.rightClicked = false;
    return c;
  };
  input.axis = () => {
    let x = 0;
    let y = 0;
    if (input.keys.has('a') || input.keys.has('ArrowLeft')) x -= 1;
    if (input.keys.has('d') || input.keys.has('ArrowRight')) x += 1;
    if (input.keys.has('w') || input.keys.has('ArrowUp')) y -= 1;
    if (input.keys.has('s') || input.keys.has('ArrowDown')) y += 1;
    if (x !== 0 && y !== 0) { x *= Math.SQRT1_2; y *= Math.SQRT1_2; }
    return { x, y };
  };
  return input;
}

/** Synthetic input for autopilot / tests: same shape, no DOM. */
export function createSyntheticInput() {
  return {
    keys: new Set(),
    mouseX: 640,
    mouseY: 360,
    mouseDown: false,
    rightDown: false,
    pressed: new Set(),
    clicked: false,
    rightClicked: false,
    consumePressed() { const p = this.pressed; this.pressed = new Set(); return p; },
    consumeClick() { const c = this.clicked; this.clicked = false; return c; },
    consumeRightClick() { const c = this.rightClicked; this.rightClicked = false; return c; },
    axis() { return { x: this.ax || 0, y: this.ay || 0 }; },
    ax: 0,
    ay: 0,
  };
}
