// input-controls.js — keyboard stick, throttle keys, mouse-drag steering.
// Flight-sim convention: pull back (S / Down) to climb, push to dive.

export class InputControls {
  constructor(canvas, hooks) {
    this.keys = new Set();
    this.hooks = hooks;
    this.mouseStick = { x: 0, y: 0, active: false };
    this.dragging = false;

    window.addEventListener("keydown", (e) => {
      if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) {
        e.preventDefault();
      }
      if (!e.repeat) this.hooks.onKey(e.code);
      this.keys.add(e.code);
    });
    window.addEventListener("keyup", (e) => this.keys.delete(e.code));
    window.addEventListener("blur", () => this.keys.clear());

    canvas.addEventListener("pointerdown", (e) => {
      this.dragging = true;
      this.dragStart = [e.clientX, e.clientY];
      this.hooks.onFirstGesture();
    });
    window.addEventListener("pointermove", (e) => {
      if (!this.dragging) return;
      const dx = (e.clientX - this.dragStart[0]) / 190;
      const dy = (e.clientY - this.dragStart[1]) / 190;
      this.mouseStick.x = clampUnit(dx);
      this.mouseStick.y = clampUnit(dy);
      this.mouseStick.active = Math.abs(dx) > 0.04 || Math.abs(dy) > 0.04;
    });
    window.addEventListener("pointerup", () => {
      this.dragging = false;
      this.mouseStick = { x: 0, y: 0, active: false };
    });
  }

  read() {
    const k = this.keys;
    let roll = 0, pitch = 0, throttleDelta = 0, rudder = 0;
    if (k.has("KeyA") || k.has("ArrowLeft")) roll -= 1;
    if (k.has("KeyD") || k.has("ArrowRight")) roll += 1;
    if (k.has("KeyS") || k.has("ArrowDown")) pitch += 1;   // pull back: climb
    if (k.has("KeyW") || k.has("ArrowUp")) pitch -= 1;     // push: dive
    if (k.has("KeyQ")) rudder -= 1;
    if (k.has("KeyE")) rudder += 1;
    if (k.has("ShiftLeft") || k.has("ShiftRight") || k.has("KeyR")) throttleDelta += 0.85;
    if (k.has("ControlLeft") || k.has("ControlRight") || k.has("KeyF")) throttleDelta -= 0.85;
    if (this.mouseStick.active) {
      roll = this.mouseStick.x;
      pitch = this.mouseStick.y; // drag down pulls the stick back
    }
    return {
      roll, pitch, rudder, throttleDelta,
      brake: k.has("KeyB"),
    };
  }
}

function clampUnit(v) { return Math.min(1, Math.max(-1, v)); }
