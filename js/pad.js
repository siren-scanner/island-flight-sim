// Game controllers and flight sticks. Reads whichever one was used last, turns its buttons into the game's actions,
// lets each controller have its own button layout, and moves a highlight round the menus.
const Pad = (() => {
  // What the game can be told to do. how: what to do while setting it up; axis: needs a stick or lever, not a button.
  const ACTS = [
    ['roll', 'Bank left and right', 'Push the stick fully right', 1], ['pitch', 'Nose up and down', 'Pull the stick fully down, towards you', 1],
    ['more', 'More throttle'], ['less', 'Less throttle'], ['lever', 'Throttle lever (optional)', 'Push the lever to full power', 1],
    ['yawL', 'Yaw left'], ['yawR', 'Yaw right'], ['main', 'Autopilot, fire (in a dogfight)'], ['brake', 'Brake'], ['gear', 'Landing gear'], ['view', 'Change view'],
    ['down', 'More flaps'], ['up', 'Less flaps'], ['left', 'Menu left, autopilot left'], ['right', 'Menu right, autopilot right'],
    ['lookX', 'Look left and right', 'Push the stick fully right', 1], ['lookY', 'Look up and down', 'Pull the stick fully down', 1], ['map', 'World map'], ['pause', 'Pause']
  ];
  const b = i => ({ b: i }), a = (i, s = 1) => ({ a: i, s, r: 0 });
  const STANDARD = { roll: a(0), pitch: a(1), lookX: a(2), lookY: a(3), more: b(7), less: b(6), yawL: b(4), yawR: b(5), main: b(0), brake: b(1), gear: b(2), view: b(3), up: b(12), down: b(13), left: b(14), right: b(15), map: b(8), pause: b(9) };
  // A type the browser does not recognise: only the parts that are nearly always the same
  const UNKNOWN = { roll: a(0), pitch: a(1), main: b(0), brake: b(1), gear: b(2), view: b(3), yawL: b(4), yawR: b(5), less: b(6), more: b(7), map: b(8), pause: b(9) };
  const DPAD = ['D-pad up', 'D-pad down', 'D-pad left', 'D-pad right'], NAMES = {
    xbox: ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'View', 'Menu', 'Left stick press', 'Right stick press', ...DPAD, 'Home'],
    ps: ['Cross', 'Circle', 'Square', 'Triangle', 'L1', 'R1', 'L2', 'R2', 'Create', 'Options', 'L3', 'R3', ...DPAD, 'PS'],
    nin: ['B', 'A', 'Y', 'X', 'L', 'R', 'ZL', 'ZR', 'Minus', 'Plus', 'Left stick press', 'Right stick press', ...DPAD, 'Home']
  };
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  let store = { get: (k, d) => d, set() { } }, on = false, pad = null, binds = STANDARD, now = {}, was = {}, fresh = false, listening = null;
  const seen = new Map(); // by slot: how each one rests, so a trigger that sits at -1 is not mistaken for a push
  const all = () => { try { return [...navigator.getGamepads()].filter(p => p?.connected && p.buttons.length + p.axes.length); } catch { return []; } };
  const key = p => p.id.slice(0, 80), custom = p => { const c = store.get('pads', {})[key(p)]; return c && typeof c === 'object' ? c : null; };
  const load = () => { binds = pad ? custom(pad) || (pad.mapping === 'standard' ? STANDARD : UNKNOWN) : STANDARD; };
  // How far one binding is pushed. Sticks give -1 to 1, everything else 0 to 1.
  function read(p, k, both) {
    if (!k) return 0; if ('b' in k) return p.buttons[k.b]?.value || (p.buttons[k.b]?.pressed ? 1 : 0); const v = p.axes[k.a]; if (!Number.isFinite(v)) return 0;
    if ('v' in k) return Math.abs(v - k.v) < .08 ? 1 : 0; return clamp((v - k.r) / (k.s - k.r), both ? -1 : 0, 1);
  }
  // Once a frame. Returns true if a controller is in use.
  function poll() {
    let use = null; const list = all();
    for (const p of list) {
      let o = seen.get(p.index); if (!o || o.id !== p.id) seen.set(p.index, o = { id: p.id, rest: [...p.axes], held: p.buttons.map(() => false) });
      if (p.buttons.some((q, i) => q.pressed && !o.held[i]) || p.axes.some((v, i) => Math.abs(v - o.rest[i]) > .5 && Math.abs(v) > .4)) use = p;
      o.held = p.buttons.map(q => q.pressed);
    }
    if (use && (!pad || use.index !== pad.index || use.id !== pad.id)) { pad = use; load(); now = {}; } else if (pad) pad = list.find(p => p.index === pad.index && p.id === pad.id) || null;
    fresh = !!use && !on; if (use) on = true; if (!pad) on = false; was = now; now = {};
    if (pad) for (const [id, , , axis] of ACTS) now[id] = read(pad, binds[id], axis);
    if (listening && pad) hear(); return on;
  }
  const v = id => on ? now[id] || 0 : 0, hit = id => on && (now[id] || 0) > .5 && !((was[id] || 0) > .5);
  const lever = () => on && binds.lever ? (now.lever + 1) / 2 : null;

  // ---------- your own layout ----------
  function hear() {
    const L = listening; if (performance.now() > L.end) { listening = null; return L.done(null); }
    if (!L.rest) { if (pad.buttons.some(q => q.pressed)) { L.calm = 0; return; } if (++L.calm > 8) { L.rest = [...pad.axes]; L.want = null; } return; } // wait until nothing is pressed
    let k = null; if (!L.axis) { const i = pad.buttons.findIndex(q => q.pressed); if (i >= 0) k = b(i); }
    if (!k) { let far = .55, i = -1; pad.axes.forEach((q, j) => { const d = Math.abs(q - L.rest[j]); if (d > far) { far = d; i = j; } }); if (i >= 0) { const r = L.rest[i], q = pad.axes[i]; k = Math.abs(r) > 1.05 ? { a: i, v: Math.round(q * 100) / 100 } : a(i, Math.sign(q - r)); if (!('v' in k) && !L.lever && Math.abs(r) > .3) k.r = Math.round(r); } }
    if (!k) return; listening = null; const next = { ...binds }, same = JSON.stringify(k), old = next[L.id];
    for (const id in next) if (id !== L.id && JSON.stringify(next[id]) === same) { if (old) next[id] = old; else delete next[id]; } // a button does one job: swap
    next[L.id] = k; const mine = store.get('pads', {}); mine[key(pad)] = next; store.set('pads', mine); load(); was = now = Object.fromEntries(ACTS.map(([id]) => [id, 1])); L.done(k);
  }
  const listen = (id, done) => { const act = ACTS.find(q => q[0] === id); listening = { id, done, axis: act[3], lever: id === 'lever', calm: 0, end: performance.now() + 12000 }; };
  const reset = () => { if (!pad) return; const mine = store.get('pads', {}); delete mine[key(pad)]; store.set('pads', mine); load(); };

  // ---------- what things are called ----------
  const brand = () => { const c = store.get('padNames', ''); if (NAMES[c]) return c; const id = pad?.id || ''; return /054c|playstation|dualshock|dualsense|^wireless controller/i.test(id) ? 'ps' : /057e|nintendo|joy-?con|switch/i.test(id) ? 'nin' : 'xbox'; };
  function label(id) {
    const k = binds[id]; if (!k) return 'not set'; const std = !pad || pad.mapping === 'standard'; if ('b' in k) return std && NAMES[brand()][k.b] || 'Button ' + (k.b + 1);
    if (std && k.a < 4) return k.a < 2 ? 'Left stick' : 'Right stick'; return `Stick ${(k.a >> 1) + 1}`;
  }
  const title = () => pad ? pad.id.replace(/\s*\(.*$/, '').replace(/^[0-9a-f]{4}-[0-9a-f]{4}-/i, '').trim().replace(/^(android|unknown.*|)$/i, 'Controller') : '';
  const pressed = () => { if (!pad) return ''; const i = pad.buttons.findIndex(q => q.pressed); return i < 0 ? '' : pad.mapping === 'standard' && NAMES[brand()][i] || 'Button ' + (i + 1); };

  // ---------- menus ----------
  let at = null, dir = '', rep = 0;
  const box = e => (e.type === 'radio' ? e.closest('label') : e).getBoundingClientRect(), shown = e => e.isConnected && !e.disabled && box(e).width > 0;
  const mark = e => { if (at === e) return; if (at) (at.closest('label') || at).classList.remove('pad-at'); at = e; if (e) (e.closest('label') || e).classList.add('pad-at'); };
  const items = root => [...root.querySelectorAll('button,input,select,textarea')].filter(shown);
  function move(root, d) {
    const A = box(at), side = d === 'left' || d === 'right', sg = d === 'down' || d === 'right' ? 1 : -1, stuck = e => e.id === 'fly'; let best = null, bs = 1e9;
    if (stuck(at) && d === 'down') return;
    for (const e of items(root)) {
      if (e === at) continue; const B = box(e), go = side ? (B.left + B.right - A.left - A.right) / 2 * sg : (B.top + B.bottom - A.top - A.bottom) / 2 * sg; if (go < 6) continue;
      const gap = side ? Math.max(B.top - A.bottom, A.top - B.bottom, 0) : Math.max(B.left - A.right, A.left - B.right, 0), off = side ? 0 : Math.abs(B.left + B.right - A.left - A.right) / 2; if (side && B.top > A.bottom - 6 || side && B.bottom < A.top + 6) continue;
      const n = go + gap * 3 + off * .15 + (stuck(e) ? 1e5 : 0); if (n < bs) { bs = n; best = e; }
    }
    if (best) { mark(best); (best.closest('label') || best).scrollIntoView({ block: 'center', inline: 'nearest' }); } else if (side && at.tagName === 'SELECT') turn(sg);
  }
  function turn(by) { const o = [...at.options].filter(q => !q.disabled), i = o.findIndex(q => q.selected); at.value = o[(i + by + o.length) % o.length].value; at.dispatchEvent(new Event('change', { bubbles: true })); }
  // root: the menu or card that is open. back: what the back button does there.
  function menu(root, dt, back) {
    if (listening) return; if (!on) return mark(null); const list = items(root); if (!list.length) return mark(null);
    if (!at || !root.contains(at) || !shown(at)) mark(root.querySelector('.next:not(:disabled)') || root.querySelector('.go:not(:disabled)') || list[0]);
    if (fresh) return; // the first press only wakes the highlight
    const x = v('roll') + v('right') - v('left'), y = v('pitch') + v('down') - v('up'), d = Math.max(Math.abs(x), Math.abs(y)) < .55 ? '' : Math.abs(x) > Math.abs(y) ? x > 0 ? 'right' : 'left' : y > 0 ? 'down' : 'up';
    if (d !== dir) { dir = d; rep = .38; if (d) move(root, d); } else if (d && (rep -= dt) < 0) { rep = .11; move(root, d); }
    const sc = v('lookY'); if (Math.abs(sc) > .2) root.scrollTop += sc * dt * 1100;
    if (hit('main')) { const e = at; if (e.tagName === 'SELECT') turn(1); else if (e.type === 'text' || e.tagName === 'TEXTAREA') e.focus(); else { document.activeElement?.blur?.(); e.click(); } } else if (hit('brake')) back?.();
  }
  const buzz = (strong, ms) => { if (on) try { pad.vibrationActuator?.playEffect('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: strong * .6 })?.catch?.(() => { }); } catch { } };
  const off = () => { on = false; mark(null); }; // keys, mouse or a finger took over
  return { ACTS, init: s => { store = s; }, poll, v, hit, lever, listen, stop: () => { listening = null; }, reset, label, title, pressed, menu, buzz, off, get on() { return on; }, get here() { return !!pad; }, get known() { return !pad || pad.mapping === 'standard' || !!custom(pad); }, get custom() { return !!pad && !!custom(pad); }, get listening() { return !!listening; } };
})();
