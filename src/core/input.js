// Unified input: floating virtual joystick (touch/mouse) + keyboard.
// move: screen-space vector (x right, y up), magnitude 0..1
export class Input {
  constructor(root) {
    this.move = { x: 0, y: 0 };
    this.keys = new Set();
    this.pressed = new Set();
    this.joy = { active: false, id: null, ox: 0, oy: 0, x: 0, y: 0 };
    this.radius = 56;
    this.enabled = true;

    this.base = document.createElement('div'); this.base.className = 'joy-base';
    this.knob = document.createElement('div'); this.knob.className = 'joy-knob';
    this.base.appendChild(this.knob); root.appendChild(this.base);
    this.zone = root;

    window.addEventListener('keydown', (e) => {
      if (e.target.closest?.('input, textarea, select') && e.code !== 'Escape') return; // typing a seed code, moving a slider
      if (this.menuKey?.(e.code)) { e.preventDefault(); return; } // a menu used it
      if (e.repeat) return;
      this.keys.add(e.code);
      const map = { Space: 'dash', ShiftLeft: 'dash', KeyQ: 'grenade', KeyE: 'medkit', KeyR: 'antirad', KeyF: 'interact', Tab: 'inventory', KeyI: 'inventory', Escape: 'pause', KeyP: 'pause', KeyM: 'map' };
      if (map[e.code] && !this.inMenu?.()) { this.pressed.add(map[e.code]); e.preventDefault(); }
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => { this.keys.clear(); this.endJoy(); });

    const onDown = (e) => {
      if (!this.enabled || this.joy.active) return;
      if (e.target.closest && e.target.closest('.btn, button, .panel, .hud-interactive')) return;
      // left ~65% of the screen, or anywhere in portrait below the top bar
      if (e.clientX > window.innerWidth * 0.68 && e.clientY > window.innerHeight * 0.55) return;
      if (e.clientY < 70) return;
      this.joy.active = true; this.joy.id = e.pointerId;
      this.joy.ox = e.clientX; this.joy.oy = e.clientY; this.joy.x = e.clientX; this.joy.y = e.clientY;
      this.base.style.left = e.clientX + 'px'; this.base.style.top = e.clientY + 'px';
      this.base.classList.add('on');
      this.updateKnob();
    };
    const onMove = (e) => {
      if (!this.joy.active || e.pointerId !== this.joy.id) return;
      this.joy.x = e.clientX; this.joy.y = e.clientY;
      // drag the base along if pulled far beyond radius
      const dx = this.joy.x - this.joy.ox, dy = this.joy.y - this.joy.oy, d = Math.hypot(dx, dy), lim = this.radius * 1.6;
      if (d > lim) { this.joy.ox += dx * (1 - lim / d); this.joy.oy += dy * (1 - lim / d); this.base.style.left = this.joy.ox + 'px'; this.base.style.top = this.joy.oy + 'px'; }
      this.updateKnob();
    };
    const onUp = (e) => { if (e.pointerId === this.joy.id) this.endJoy(); };
    root.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  }
  endJoy() { this.joy.active = false; this.joy.id = null; this.base.classList.remove('on'); }
  updateKnob() {
    let dx = this.joy.x - this.joy.ox, dy = this.joy.y - this.joy.oy;
    const d = Math.hypot(dx, dy);
    if (d > this.radius) { dx *= this.radius / d; dy *= this.radius / d; }
    this.knob.style.transform = `translate(${dx}px, ${dy}px)`;
  }
  press(action) { this.pressed.add(action); }
  consume(action) { if (this.pressed.has(action)) { this.pressed.delete(action); return true; } return false; }
  clearPressed() { this.pressed.clear(); }
  update() {
    let x = 0, y = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) y += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) y -= 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) x -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) x += 1;
    if (this.joy.active) {
      const dx = this.joy.x - this.joy.ox, dy = this.joy.y - this.joy.oy, d = Math.hypot(dx, dy);
      const dead = 8;
      if (d > dead) { const m = Math.min(1, (d - dead) / (this.radius - dead)); x = (dx / d) * m; y = (-dy / d) * m; }
    }
    const l = Math.hypot(x, y);
    if (l > 1) { x /= l; y /= l; }
    this.move.x = this.enabled ? x : 0; this.move.y = this.enabled ? y : 0;
  }
}
