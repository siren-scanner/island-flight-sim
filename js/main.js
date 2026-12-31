// Game flow: menu, input, cameras, coaching, scoring and sound.
{
  const $ = id => document.getElementById(id), { clamp, fields, height } = World, KT = 1.944, FT = 3.281;
  const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('flightsim.' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('flightsim.' + k, JSON.stringify(v)); } catch { } } };
  const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;

  // ---------- options ----------
  const OPTS = [
    ['craft', 'Aircraft', Object.fromEntries(Object.entries(Craft).map(([k, c]) => [k, c.name]))],
    ['mode', 'Flight', { free: 'Free flight', rings: 'Ring course', canyon: 'Canyon run', land: 'Landing', circuit: 'Takeoff and landing', dog: 'Dogfight', orbit: 'Shuttle from orbit', ...Net.ready ? { multi: 'Multiplayer' } : {} }],
    ['level', 'Enemy pilot', Object.fromEntries(Object.entries(Dogfight.LEVELS).map(([k, l]) => [k, l.name]))],
    ['gorge', 'Canyon', Object.fromEntries(World.canyons.map(g => [g.id, g.name]))],
    ['field', 'Airfield', Object.fromEntries(fields.map(f => [f.id, f.name]))],
    ['start', 'Start', { ground: 'On the runway', air: 'In the air' }],
    ['entry', 'Begin', { orbit: 'In space', final: 'At 40,000 feet' }],
    ['look', 'Starting time', { day: 'Day', golden: 'Golden hour', night: 'Night' }],
    ['wind', 'Wind', { calm: 'Calm', breeze: 'Breezy' }],
    ['hands', 'Handling', { assist: 'Assisted', direct: 'Direct' }],
    ['pull', 'To climb', { down: 'Pull stick down', up: 'Push stick up' }],
    ['hud', 'Head-up display in the cockpit', { on: 'On', off: 'Off' }]
  ];
  const cfg = { craft: 'trainer', mode: 'free', level: 'easy', gorge: 'rift', field: 'maren', start: 'ground', entry: 'orbit', look: 'golden', wind: 'calm', hands: 'assist', pull: 'down', hud: 'on' };
  const saved = store.get('cfg', {}); for (const [k, , v] of OPTS) if (saved[k] in v) cfg[k] = saved[k];
  let plain = 'trainer'; const pair = () => { if ((cfg.craft === 'shuttle') !== (cfg.mode === 'orbit')) cfg.mode = cfg.craft === 'shuttle' ? 'orbit' : 'free'; if (cfg.craft !== 'shuttle') plain = cfg.craft; }; pair(); // the shuttle only ever comes home from orbit, and nothing else does
  const LANDS = [['Meridian Islands', f => !f.c], ['Military bases', f => f.mil], ['Aurelia', f => ['aurelia', 'cedar'].includes(f.id)], ['Khepri', f => ['khepri', 'oasis'].includes(f.id)], ['Nordmark', f => ['frost', 'summit'].includes(f.id)], ['Selva', f => ['verde', 'southcape'].includes(f.id)], ['Kaimana', f => ['kaimana', 'mesa'].includes(f.id)], ['Far islands and ice', () => true]];
  function fieldList() { // airfields this aircraft can use, by continent
    const left = fields.filter(f => !f.twin && (f.water ? Craft[cfg.craft].floats : f.len >= (Craft[cfg.craft].run || 0))), e = document.getElementById('field'); if (!left.some(f => f.id === cfg.field)) cfg.field = left[0].id;
    e.innerHTML = LANDS.map(([name, is]) => { const l = left.filter(is); l.forEach(f => left.splice(left.indexOf(f), 1)); return l.length ? `<optgroup label="${name}">${l.map(f => `<option value="${f.id}" id="field-${f.id}">${f.name}</option>`).join('')}</optgroup>` : ''; }).join(''); e.value = cfg.field;
  }
  $('opts').innerHTML = OPTS.map(([k, name, v]) => `<fieldset id="o-${k}"><legend>${name}</legend>${k === 'field' ? '<div class="row"><select id="field" name="field" aria-label="Airfield"></select><button type="button" id="mMap">Map</button></div>' : `<div class="seg">${Object.entries(v).map(([id, t]) => `<label><input type="radio" name="${k}" id="${k}-${id}" value="${id}" ${cfg[k] === id ? 'checked' : ''}><span>${t}</span></label>`).join('')}</div>`}</fieldset>`).join(''); fieldList();
  $('o-craft').insertAdjacentHTML('beforeend', '<p id="about"></p>');
  $('o-level').insertAdjacentHTML('beforeend', '<p id="foeSays"></p>');
  const K = () => Craft[cfg.craft], glide = () => !!K().glider, knots = v => Math.round(v * KT / 5) * 5, own = k => (cfg.craft === 'trainer' ? k : k + '.' + cfg.craft) + Scores.suffix(); // scores are kept per aircraft
  Pad.init(store); const how = (finger, keys, pad) => Pad.on ? pad : touch ? finger : keys, B = Pad.label; // wording for whatever is in your hands
  const padHelp = () => { const T = [[B('roll'), 'Bank and climb'], [`${B('more')}, ${B('less')}`, glide() ? 'Speed brake open, close' : 'Throttle up, down'], [`${B('yawL')}, ${B('yawR')}`, 'Yaw left, right'], ...armed() ? [[B('main'), 'Fire'], [B('brake'), 'Airbrake']] : [[B('main'), 'Autopilot on, off'], [B('brake'), 'Wheel brakes, airbrake in flight'], [B('gear'), 'Landing gear'], [`${B('down')}, ${B('up').replace('D-pad ', '')}`, 'More flaps, less flaps'], ['With autopilot', 'The same buttons, and left and right, change height and heading']], [B('view'), 'Change view'], [B('lookX'), 'Look around'], ...armed() ? [] : [[B('map'), 'World map']], [B('pause'), 'Pause']]; return `<dl class="pads">${T.filter(q => !/not set/.test(q[0])).map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('')}</dl>`; };
  const KEYS = '<dl><dt>↓ ↑</dt><dd>Nose up, nose down</dd><dt>← →</dt><dd>Bank left, right</dd><dt>W S</dt><dd>Throttle up, down</dd><dt>A D</dt><dd>Yaw (rudder) left, right</dd><dt>N</dt><dd>World map</dd><dt>H</dt><dd>Autopilot on, off</dd><dt>U</dt><dd>Head-up display on, off</dd><dt>F V</dt><dd>Flaps down, up</dd><dt>Space</dt><dd>Wheel brakes, airbrake in flight</dd><dt>G</dt><dd>Landing gear up, down</dd><dt>T Y</dt><dd>Trim (direct handling)</dd><dt>C M P R</dt><dd>View, mute, pause, restart</dd></dl>';
  const TOUCH = '<dl><dt>Right thumb</dt><dd>Stick: bank and climb</dd><dt>Left thumb</dt><dd>Throttle</dd><dt>Flaps</dt><dd>Tap for slow flight and landing</dd><dt>Gear</dt><dd>Tap to raise or lower the wheels, on planes that can</dd><dt>Yaw</dt><dd>Slide to swing the nose left or right</dd><dt>Small map</dt><dd>Tap for the world map and waypoints</dd><dt>Autopilot</dt><dd>Tap in the air to hold height, heading and speed. Move the stick to take over</dd><dt>Drag the view</dt><dd>Look around</dd></dl>';

  const DOGKEYS = '<dl><dt>↓ ↑ ← →</dt><dd>Steer</dd><dt>Space</dt><dd>Fire</dd><dt>W S</dt><dd>Throttle up, down</dd><dt>B</dt><dd>Airbrake</dd><dt>C M P R</dt><dd>View, mute, pause, restart</dd></dl>', DOGTOUCH = '<dl><dt>Right thumb</dt><dd>Stick: bank and climb</dd><dt>Left thumb</dt><dd>Hold Fire, set the throttle</dd><dt>Brake</dt><dd>Airbrake, to turn tighter</dd></dl>';

  // ---------- layout ----------
  let touch = matchMedia('(pointer:coarse)').matches;
  let ready = false, renderer, scale = 1;
  const cam = new THREE.PerspectiveCamera(60, 1, .5, 200000);
  function layout() {
    const b = document.body, tall = innerHeight > innerWidth * 1.05;
    b.classList.toggle('touch', touch); b.classList.toggle('tall', tall); b.classList.toggle('wide', !tall);
    $('how').innerHTML = $('o-hands').querySelector(':checked').value === 'direct' ? 'Direct: raw controls. You can loop, roll, stall and spin.' : 'Assisted: let go of the stick and the wings level themselves.';
    if (!ready) return;
    const w = $('view').clientWidth, h = $('view').clientHeight, d = Math.min(devicePixelRatio || 1, touch ? 1.75 : 2) * scale;
    renderer.setPixelRatio(d); renderer.setSize(w, h, false); Scene3.resize(h, d);
    cam.aspect = w / h; cam.clearViewOffset();
    if (state === 'menu') { const m = $('menu'), side = m.clientWidth < w * .9; cam.setViewOffset(w, h, side ? -m.clientWidth / 2 : 0, side ? 0 : m.clientHeight / 2, w, h); }
    cam.updateProjectionMatrix();
  }
  const seeTouch = e => { if (e.pointerType === 'touch' && !touch) { touch = true; layout(); } };
  addEventListener('pointerdown', seeTouch, true);
  addEventListener('resize', layout);
  for (const e of ['gesturestart', 'contextmenu', 'dblclick']) addEventListener(e, x => x.preventDefault());
  document.addEventListener('touchmove', e => { if (!e.target.closest('#menu,#card')) e.preventDefault(); }, { passive: false });

  // ---------- game state ----------
  let state = 'menu', s, camMode = 0, t = 0, ringAt = 0, clock = 0, flown = false, bounces = 0, endT = 0, coach = 0, lastTouch = null;
  let wind = [0, 0, 0], look = { yaw: 0, pitch: 0, hold: 0 };
  const fits = f => f.water ? !!K().floats : f.len >= (K().run || 0); // only seaplanes can use the water, and jumbos need a long runway
  const field = () => fields.find(f => f.id === cfg.field && fits(f)) || fields.find(fits);
  const face = d => String(Math.round(d) % 360 || 360).padStart(3, '0') + '°', runway = f => (f.water ? 'Water lane ' : 'Runway ') + f.num;
  const armed = () => !!duel || Net.room?.m === 'fight';
  const COURSE = [[700, -2100, 130], [-150, -3700, 120], [-1500, -5100, 150], [-3300, -5100, 140], [-4900, -4100, 110], [-5700, -2600, 60], [-5100, -900, 60], [-3500, 500, 90], [-1700, 1900, 80], [-300, 3400, 70], [1500, 3500, 60], [2900, 1900, 80], [2500, 100, 95]]
    .map(([x, z, up], i, a) => { const p = a[Math.max(i - 1, 0)], n = a[Math.min(i + 1, a.length - 1)]; return { x, z, y: Math.max(height(x, z), 0) + up, ry: Math.atan2(n[0] - p[0], n[1] - p[1]) }; });

  // Takeoff and landing: gates round the airfield as [along, across, height above it], measured from the runway centre.
  // Stonehook has a mountain beyond its far end, so there you leave and come back over the low side.
  function circuit(f) {
    const L = f.len / 2, k = f.id === 'lantern' || f.big || f.mil ? -1 : 1, z = K().loop; // faster aircraft get a wider circuit
    const g = f.id === 'stonehook' ? [[-700, 0, 85], [-1700, -400, 140], [-2800, -750, 170], [-3300, -350, 170], [-2300, 0, 135], [-1300, 0, 80]]
      : [[700, 0, 75], [1250, k * 750, 150], [0, k * 1300, 200], [-1300, k * 1250, 190], [-2000, k * 600, 140], [-1300, 0, 80]];
    for (const q of g) { q[0] = q[0] * z + Math.sign(q[0]) * L; q[1] *= z; q[2] *= z; }
    const at = ([a, c]) => [f.x + f.dx * a + f.rx * c, f.z + f.dz * a + f.rz * c];
    return g.map((q, i) => { const [x, z] = at(q), p = at(g[Math.max(i - 1, 0)]), n = at(g[Math.min(i + 1, 5)]), end = i === 0 || i === 5; return { x, z, y: Math.max(f.elev + q[2], height(x, z) + 60), ry: end ? Math.atan2(f.dx, f.dz) : Math.atan2(n[0] - p[0], n[1] - p[1]) }; });
  }
  let duel = null, arena = null, spotN = 0, camp = null, kept = null; // camp: the campaign mission being flown; kept: the menu's settings meanwhile
  // Rings along the river of a canyon, low and then high, starting a little way in
  const race = () => cfg.mode === 'rings' || cfg.mode === 'canyon', gorge = () => World.canyons.find(g => g.id === cfg.gorge), runKey = () => cfg.mode === 'rings' ? 'rings' : cfg.gorge;
  function canyonRun(g) {
    const from = g.chart ? 2700 : 1750, to = Math.min(World.span(g) - (g.chart ? 1200 : 350), from + 18500), n = Math.max(8, Math.min(16, Math.round((to - from) / 1250)));
    return Array.from({ length: n }, (_, i) => { const q = World.along(g, from + (to - from) * i / (n - 1)); return { x: q.x, z: q.z, y: Math.max(height(q.x, q.z), 0) + [95, 130, 175, 120][i % 4], ry: Math.atan2(q.dx, q.dz) }; });
  }
  let course = [], hits = 0, swerve = 0, leftTar = false;
  const spot = () => glide() ? Entry.SPOT : 190, landingScore = (l, f) => { const vs = Math.abs(lastTouch.vs), past = l.along + f.len / 2, big = glide() ? 2.5 : 1; return clamp(100 - Math.max(0, vs - .7 * big) * 16 - Math.max(0, Math.abs(l.across) - .8 * big) * 3 / big - Math.min(Math.abs(past - spot()) / 9 / big, 30) - (bounces - 1) * 6, 0, 100); };

  function begin(demo) {
    const f = field(); t = clock = ringAt = bounces = endT = coach = 0; Scene3.setLook(cfg.look); flown = false; lastTouch = null; look.yaw = look.pitch = 0;
    acc = 0; camQ = null; flyby = null;
    const k = K(), id = cfg.craft, make = (x, y, z, hdg, v, thr, flap = 0) => Flight.create(x, y, z, hdg, v, thr, id, flap); Scene3.setCraft(id); duel = arena = null; Scene3.setFoe(null); Scene3.tracers([]); $('bFire').hidden = demo || cfg.mode !== 'dog' && Net.room?.m !== 'fight'; if (!demo) Net.craft(id); $('bFlap').hidden = !$('bFire').hidden;
    World.use(cfg.mode === 'canyon' && !demo ? gorge().chart : demo || ['rings', 'dog'].includes(cfg.mode) || Net.room?.m === 'fight' ? 0 : f.c);
    if (demo) { s = make(2500, 330, 2600, -20, Math.min(k.cruise, 105), k.level / 100); wind = [0, 0, 0]; Scene3.setRings([]); Scene3.arrive(s.p); return; }
    // A breeze blows partly across the runway
    const a = (f.hdg + 55) * Math.PI / 180; wind = cfg.wind === 'breeze' ? [-Math.sin(a) * 5.5, 0, Math.cos(a) * 5.5] : [0, 0, 0];
    course = cfg.mode === 'rings' ? COURSE : cfg.mode === 'canyon' && !demo ? canyonRun(gorge()) : cfg.mode === 'circuit' ? circuit(f) : []; hits = swerve = 0; leftTar = false;
    Scene3.setRings(course, k.gate);
    const back = f.id === 'stonehook' && cfg.mode !== 'land' ? -1 : 1; // depart away from the mountain
    if (cfg.mode === 'dog') { let g = 0; for (let i = 0; i < 9; i++) g = Math.max(g, height(700 + (i % 3 - 1) * 900, 3300 + ((i / 3 | 0) - 1) * 900)); const o = Dogfight.setup(id, cfg.level, 700, 3300, g); duel = o.F; s = make(...o.me, 0, Dogfight.pace(k), k.fight || k.air); s.keepUp = true; flown = true; Scene3.setFoe(id); }
    else if (Net.room?.m === 'fight') { const old = lastArena; arena = Arena.create(); if (old?.code === Net.room.code) { arena.lost = old.lost; if (old.hp === 100) arena.safe = Math.max(0, s.crashed ? 4 : old.safe); else if (old.hp > 0) { arena.lost++; if (old.by) Net.down(old.by); } } // starting again while damaged counts as being shot down
      arena.code = Net.room.code; lastArena = arena; let g = 0; for (let i = 0; i < 25; i++) g = Math.max(g, height(700 + (i % 5 - 2) * 950, 3300 + ((i / 5 | 0) - 2) * 950)); const o = Arena.spot(Net.room.slot + spotN++, g); s = make(o.x, o.y, o.z, o.hdg, Dogfight.pace(k), k.fight || k.air); s.keepUp = true; flown = true; }
    else if (camp) {
      const m = camp.m.from; camp = Campaign.create(camp.m); const st = camp.m.steps[0];
      if (st.do === 'rings') { course = st.at.map(([x, z, up], i, a) => { const p = a[Math.max(i - 1, 0)], n = a[Math.min(i + 1, a.length - 1)]; return { x, z, y: Math.max(height(x, z), 0) + up, ry: Math.atan2(n[0] - p[0], n[1] - p[1]) }; }); Scene3.setRings(course, k.gate); }
      if (m === 'runway') { const d = f.len / 2 - 40; s = make(f.x - f.dx * d, f.water ? k.wl : f.elev + k.h + .02, f.z - f.dz * d, f.hdg, 0, 0, k.takeoffFlap || 0); if (f.water) { s.gear = 0; s.gearDown = false; } }
      else {
        const d = f.len / 2 + (m.back || 0) * 1000, w = (m.side || 0) * 1000, y = m.ft / FT + (m.xz ? 0 : f.elev), thin = Math.sqrt(1.225 / Flight.air(y).rho), v = m.v || (m.slow ? k.vref * 1.21 : k.cruise * (m.back ? .85 : 1) * thin);
        s = make(...m.xz ? [m.xz[0], y, m.xz[1]] : [f.x - f.dx * d + f.rx * w, y, f.z - f.dz * d + f.rz * w], m.hdg ?? f.hdg, v, m.slow ? k.down / 100 : m.v ? 1 : k.air, m.slow && k.lift[2] ? 1 : 0); flown = true;
      }
    }
    else if (cfg.mode === 'canyon') { const g = gorge(), v = Math.min(k.cruise, k.jet ? g.chart ? 125 : 95 : 80), q = World.along(g, g.chart ? Math.max(900, 2700 - v * 20) : 750); s = make(q.x, Math.max(height(q.x, q.z), 0) + 125, q.z, Math.atan2(q.dx, -q.dz) * 180 / Math.PI, v, k.air); flown = true; } // already between the walls
    else if (cfg.mode === 'rings') s = make(700, 150, 100, 0, Math.min(k.cruise, k.jet ? 110 : 80), k.level / 100);
    else if (cfg.mode === 'orbit') {
      const D = cfg.entry === 'final' ? 29500 : Entry.TOP, o = Entry.begin(f, D), nose = cfg.entry === 'final' ? .06 : .6; s = make(o.x, o.y, o.z, o.hdg, o.v, 0); s.hold = o.path; flown = true; warp = 1; sonic = 0;
      s.v = [s.v[0] * Math.cos(o.path), o.v * Math.sin(o.path), s.v[2] * Math.cos(o.path)]; const q = o.path + nose; s.q = Flight.mul([0, Math.sin(-s.line / 2), 0, Math.cos(s.line / 2)], [Math.sin(q / 2), 0, 0, Math.cos(q / 2)]); s.thr = cfg.entry === 'final' ? .35 : 0;
      World.spin(wind, World.across(f.c, World.chart, f.x, f.z)[2]); course = Entry.gates(f, D); Scene3.setRings(course, 1);
    }
    else if (cfg.mode === 'land') { const far = 2700 * k.vref / 33, d = f.len / 2 + far; s = make(f.x - f.dx * d, f.elev + far * .061, f.z - f.dz * d, f.hdg, k.vref * 1.21, k.down / 100, k.lift[2] ? 1 : 0); if (!f.water) { s.gear = 1; s.gearDown = true; } flown = true; }
    else if (cfg.start === 'air') { const n = cfg.mode === 'multi' && Net.room ? Net.room.slot : 0, d = -back * Math.ceil(n / 2) * 70, c = n ? (n % 2 ? 1 : -1) * Math.ceil(n / 2) * 60 : 0; // in company, a V formation
      s = make(f.x + f.dx * d + f.rx * c, Math.max(f.elev, 0) + 330, f.z + f.dz * d + f.rz * c, f.hdg + (back < 0 ? 180 : 0), k.cruise, k.air); flown = true; }
    else { const n = cfg.mode === 'multi' && Net.room ? Net.room.slot : 0, d = back * (f.len / 2 - 40 - Math.ceil(n / 2) * 45), c = n ? (n % 2 ? 1 : -1) * f.wid * .22 : 0; // in company, line up in a staggered row
      s = make(f.x - f.dx * d + f.rx * c, f.water ? k.wl : f.elev + k.h + .02, f.z - f.dz * d + f.rz * c, f.hdg + (back < 0 ? 180 : 0), 0, 0, k.takeoffFlap || 0); if (f.water) { s.gear = 0; s.gearDown = false; } }
    setThr(s.thr); flapLabel(); gearLabel(); $('bGear').hidden = !folds() || s.keepUp; document.body.classList.toggle('geared', !$('bGear').hidden); Scene3.arrive(s.p); headTo = -1; ap = null; $('thr').querySelector('span').textContent = glide() ? 'Airbrake' : 'Throttle'; $('thr').setAttribute('aria-label', glide() ? 'Speed brake' : 'Throttle'); if (cfg.mode === 'orbit' && cfg.entry === 'orbit') ap = Entry.create(); apShow();
  }
  function setState(n) {
    if (n !== state) Atlas.close(); state = n; document.body.classList.toggle('in-menu', n === 'menu'); $('shade').hidden = n !== 'card'; if (n !== 'fly') { hint(''); $('marker').hidden = true; held.clear(); }
    layout();
  }
  function card(title, body, buttons) {
    setState('card'); $('cTitle').textContent = title; $('cBody').innerHTML = body; $('cBtns').innerHTML = '';
    buttons.forEach(([label, fn], i) => { const b = document.createElement('button'); b.textContent = label; if (!i) b.className = 'go'; b.onclick = fn; $('cBtns').append(b); if (!i && !touch) b.focus({ preventScroll: true }); });
  }
  const fly = () => { setState('fly'); };
  const again = () => { begin(); fly(); }, toMenu = () => { if (camp) { camp = null; Object.assign(cfg, kept); Scene3.setLook(cfg.look); } Net.leave(); lastArena = null; begin(true); setState('menu'); };
  const out = () => camp ? ['Missions', () => { toMenu(); openCamp(); }] : [Net.room ? 'Leave room' : 'Change flight', toMenu];
  const pause = () => { if (state === 'fly' && Net.room) return roomCard(); if (state === 'fly') card('Paused', Pad.on ? padHelp() : duel ? touch ? DOGTOUCH : DOGKEYS : glide() ? (touch ? TOUCH : KEYS).replace('Throttle up, down', 'Speed brake open, close').replace('<dd>Throttle</dd>', '<dd>Speed brake: up to slow down</dd>').replace(/<dt>(Flaps|F V)<.*?<\/dd>/, '').replace(/<dt>Autopilot<.*?<\/dd>/, '<dt>Autopilot</dt><dd>The computer flies the way down. Move the stick to take over</dd>') : touch ? TOUCH : KEYS, [['Resume', fly], ['Start again', again], out()]); };

  $('menu').addEventListener('change', e => { cfg[e.target.name] = e.target.value; if (e.target.name === 'craft' && (cfg.craft === 'shuttle') !== (cfg.mode === 'orbit')) { cfg.mode = cfg.craft === 'shuttle' ? 'orbit' : 'free'; $('mode-' + cfg.mode).checked = true; } if (e.target.name === 'mode' && (cfg.craft === 'shuttle') !== (cfg.mode === 'orbit')) { cfg.craft = cfg.mode === 'orbit' ? 'shuttle' : plain; $('craft-' + cfg.craft).checked = true; if (ready) begin(true); } if (cfg.craft !== 'shuttle') plain = cfg.craft; store.set('cfg', cfg); showOpts(); if (ready && e.target.name === 'look') Scene3.setLook(cfg.look); if (ready && e.target.name === 'craft') begin(true); layout(); });
  const log = () => Campaign.clean(store.get('campaign' + Scores.suffix(), {})), starry = n => '★'.repeat(n) + '☆'.repeat(3 - n); // each pilot has their own campaign
  const campBtn = () => { const n = Object.keys(log()).length; $('bCamp').lastChild.textContent = n ? n === Campaign.LIST.length ? 'All missions complete' : `${n} of ${Campaign.LIST.length} missions` : 'Start with the trainer, earn the rest'; };
  const showOpts = () => { const slow = !!K().run && !glide(); $('o-entry').hidden = cfg.mode !== 'orbit'; for (const m of ['rings', 'canyon', 'dog']) $('mode-' + m).closest('label').hidden = slow; if (slow && ['rings', 'canyon', 'dog'].includes(cfg.mode)) { cfg.mode = 'free'; $('mode-free').checked = true; } /* jumbos and the SR-71 turn too wide for the ring course and dogfights */ $('o-gorge').hidden = cfg.mode !== 'canyon'; $('o-field').hidden = race() || cfg.mode === 'dog'; fieldList(); $('o-level').hidden = cfg.mode !== 'dog'; $('o-start').hidden = cfg.mode !== 'free' && cfg.mode !== 'multi'; $('about').textContent = `${K().about} ${glide() ? '' : `Ceiling ${feet(K().ceil)} ft.`}`; campBtn(); $('foeSays').textContent = Dogfight.LEVELS[cfg.level].about; };
  $('menu').addEventListener('submit', e => { e.preventDefault(); if (!ready) return; Sound.start(); document.activeElement?.blur(); if (cfg.mode === 'multi') openRooms(); else again(); });

  // ---------- pilots and scores ----------
  const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
  // A card over the menu. Names come from other people, so everything here is set as text, never as markup.
  function sheet(title, body, buttons) {
    $('cTitle').textContent = title; $('cBody').replaceChildren(...body); $('cBtns').replaceChildren(...buttons.map(([label, fn], i) => el('button', { textContent: label, className: i ? '' : 'go', type: 'button', onclick: fn }))); $('shade').hidden = false; $('card').scrollTop = 0;
  }
  const close = () => { Net.unwatch(); $('shade').hidden = true; who(); };
  const who = () => { $('bWho').textContent = Scores.me ? 'Pilot: ' + Scores.me : 'Add your name'; campBtn(); };
  function openPilot(then = close) {
    const box = el('input', { type: 'text', id: 'pName', maxLength: 16, placeholder: 'Nickname', autocomplete: 'off', enterKeyHint: 'done' }), note = el('p', { textContent: Scores.me ? 'Sharing this device? Give each person their own pilot.' : 'Pick a nickname for the scoreboard. No account or password.' });
    box.setAttribute('aria-label', 'Nickname');
    const add = () => { if (Scores.add(box.value)) { who(); then(); } else { note.textContent = 'Type a nickname first.'; box.focus(); } }; box.onkeydown = e => { if (e.key === 'Enter') add(); };
    const list = Scores.pilots.map(([id, n]) => el('button', { type: 'button', textContent: n, className: 'plain' + (id === Scores.id ? ' on' : ''), onclick() { Scores.use(id); close(); } }));
    sheet(Scores.me ? 'Who is flying?' : 'Your pilot name', [note, ...list.length ? [el('div', { className: 'row', style: 'flex-wrap:wrap' }, ...list)] : [], box],
      [[Scores.me ? 'Add this pilot' : 'Save', add], ...Scores.me ? [['Rename ' + Scores.me, () => { if (Scores.rename(box.value)) close(); else { note.textContent = 'Type the new nickname first.'; box.focus(); } }]] : [], ['Close', close]]);
  }
  async function send(all) {
    const url = Scores.link(all), text = all ? 'Our Island flight sim scores. Open this to add them to your scoreboard:' : `${Scores.me}'s Island flight sim scores. Can you beat them?`;
    if (touch && navigator.share) try { return await navigator.share({ title: 'Island flight sim', text, url }); } catch (e) { if (e.name === 'AbortError') return; }
    const area = el('textarea', { value: text + ' ' + url, readOnly: true }); area.setAttribute('aria-label', 'Link to copy'); let ok = false; try { await navigator.clipboard.writeText(area.value); ok = true; } catch { }
    sheet(ok ? 'Link copied' : 'Copy this link', [el('p', { textContent: 'Paste it into a message. When they open it, these scores join their scoreboard.' }), area], [['Back to scores', () => openScores()], ['Close', close]]); if (!ok) area.select();
  }
  let evShown = 'rings', craftShown = '', world = null; // world: the online board while it is shown
  function openScores(ev, news) {
    if (ev) { evShown = Scores.EVENTS[ev] ? ev : 'rings'; craftShown = cfg.craft; } craftShown ||= cfg.craft;
    const pick = (label, list, val, fn) => { const e = el('select', { onchange() { fn(e.value); fill(); } }, ...list.map(([v, t]) => el('option', { value: v, textContent: t, selected: v === val }))); e.setAttribute('aria-label', label); return e; };
    const tab = (t, everyone) => el('button', { type: 'button', textContent: t, className: 'plain' + (!!world === everyone ? ' on' : ''), async onclick() {
      if (!everyone) { world = null; return openScores(); } world = []; openScores(); const e = $('board').previousSibling; e.hidden = false; e.textContent = 'Fetching scores…';
      try { await Net.publish(Scores.id, Scores.mine).catch(() => { }); world = await Net.board(); if (e.isConnected) openScores(); } catch { e.textContent = 'Could not reach the online scoreboard. Check your connection.'; }
    } });
    const board = el('ol', { id: 'board' }), empty = el('p', {}), fill = () => {
      const rows = world ? Scores.rank(world, evShown, craftShown) : Scores.table(evShown, craftShown); empty.textContent = rows.length ? '' : 'No scores here yet. Fly this one to set the first.'; empty.hidden = !!rows.length;
      board.replaceChildren(...rows.map((r, i) => { const x = r.mine ? el('i') : el('button', { type: 'button', textContent: '×', onclick() { Scores.remove(r.id); fill(); } }); if (!r.mine) x.setAttribute('aria-label', 'Remove ' + r.n); return el('li', { className: r.me ? 'me' : '' }, String(i + 1), el('span', { textContent: r.n }, ...r.tag ? [el('small', { textContent: r.tag })] : []), el('b', { textContent: Scores.EVENTS[evShown][1] === 'time' ? time(r.v) : r.v }), x); }));
    }; fill();
    sheet('Scores', [...news ? [el('p', { textContent: news })] : [], ...Net.ready ? [el('div', { className: 'row' }, tab('This device', false), tab('Everyone online', true))] : [], el('div', { className: 'row' }, pick('Event', Object.entries(Scores.EVENTS).map(([k, v]) => [k, v[0]]), evShown, v => evShown = v), pick('Aircraft', Object.entries(Craft).map(([k, c]) => [k, c.name]), craftShown, v => craftShown = v)), empty, board],
      [Scores.me ? ['Send my scores', () => send(false)] : ['Add your name', () => openPilot(() => openScores())], ...Scores.me ? [["Send everyone's scores", () => send(true)]] : [], ['Close', close]]);
  }
  // ---------- controller ----------
  let padLive = null; // redraws the controller screen while it is open
  function openPad(note) {
    Pad.stop(); const head = el('p', { textContent: '' }), live = el('p', { className: 'padLive' }), body = el('div'), names = el('select', { onchange() { store.set('padNames', names.value); openPad(); } }, ...[['', 'Button names: automatic'], ['xbox', 'Button names: Xbox'], ['ps', 'Button names: PlayStation'], ['nin', 'Button names: Nintendo']].map(([value, textContent]) => el('option', { value, textContent, selected: store.get('padNames', '') === value }))); names.setAttribute('aria-label', 'Button names');
    let had = null; const show = () => {
      if (had !== null && had !== Pad.here) return openPad(); if (had === null) { had = Pad.here; if (had) { body.innerHTML = padHelp(); body.append(el('div', { className: 'row', style: 'margin-top:12px' }, names)); } else body.replaceChildren(el('p', { textContent: 'Connect it by Bluetooth or cable in your phone or computer settings, come back here, then press any button on it. Browsers hide a controller until you press something.' })); }
      head.textContent = note || (!had ? 'No controller found yet.' : `${Pad.title()} is connected.${Pad.known ? '' : ' This browser does not know its layout, so set up the buttons once.'}`); const t = had ? `Pressed: ${Pad.pressed() || 'nothing'}` : ''; if (live.textContent !== t) live.textContent = t; live.hidden = !had;
    };
    sheet('Controller', [head, live, body], [...Pad.here ? [['Set up buttons', () => setPad()]] : [], ...Pad.custom ? [['Use the standard layout', () => { Pad.reset(); openPad('Back to the standard layout.'); }]] : [], ['Close', close]]); padLive = { is: head, show }; show();
  }
  function setPad(focus) { // choose what each button does
    const msg = el('p', { textContent: 'Choose an action, then press the button you want for it.' }), rows = {};
    const ask = (id, after) => { const a = Pad.ACTS.find(q => q[0] === id), row = rows[id]; for (const k in rows) rows[k].classList.toggle('on', k === id); row.lastChild.textContent = '…'; row.scrollIntoView({ block: 'center' }); msg.textContent = a[2] ? `${a[1].split(' (')[0]}: ${a[2].toLowerCase()}${id === 'lever' ? '' : ', then let go'}.` : `Press the button for: ${a[1].toLowerCase()}.`; Pad.listen(id, k => { if (!row.isConnected) return; for (const q in rows) { rows[q].classList.remove('on'); rows[q].lastChild.textContent = B(q); } msg.textContent = k ? `Saved: ${a[1].split(/,| \(/)[0].toLowerCase()} is ${B(id)}.` : 'Nothing was pressed, so that one stays as it was.'; }); };
    const list = Pad.ACTS.map(([id, name]) => rows[id] = el('button', { type: 'button', className: 'plain', onclick: () => ask(id) }, el('span', { textContent: name }), el('small', { textContent: B(id) })));
    msg.className = 'padAsk'; sheet('Set up buttons', [msg, el('div', { className: 'camp' }, ...list)], [['Done', () => openPad()]]); $('cBtns').firstChild.className = '';
  }
  $('bPad').onclick = () => openPad();
  // Once a frame, whatever is on the screen
  const apRep = {}; let padRoot = $('menu'), padHold = 0, awake = null;
  function padStep(dt) {
    const was = Pad.on, on = Pad.poll(), map = Atlas.open, root = map ? $('atlas') : !$('shade').hidden ? $('card') : state === 'menu' ? $('menu') : null;
    if (padLive) if (padLive.is.isConnected && !$('shade').hidden) padLive.show(); else { padLive = null; }
    if (on !== was) { document.body.classList.toggle('padded', on); Atlas.aim(on ? B('main') : '', `${B('more')} and ${B('less')} zoom, ${B('gear')} removes the last one, ${B('brake')} closes the map.`); if (on) { Sound.wake(); if (state === 'fly' && !map) say(Pad.known ? `Controller ready. ${B('pause')} pauses and shows the buttons.` : 'Controller found. Open Controller on the first menu to set up its buttons.', 4); } }
    padHold -= dt; if (root !== padRoot) { if (!padRoot && root === $('card')) padHold = .6; padRoot = root; } // buttons still being pressed from the flight must not choose something on a card
    look.pad = false; if (!on) return Pad.menu($('menu'), dt); if (Pad.hit('main')) Sound.wake();
    if (map) return Atlas.steer(dt, Pad);
    if (root) {
      if (padHold > 0) return; if (Pad.hit('pause') && !Pad.listening) { if (root === $('menu')) return $('fly').click(); if ($('cTitle').textContent === 'Paused') return fly(); }
      return Pad.menu(root, dt, root === $('menu') ? null : () => { if ($('cTitle').textContent === 'Paused') fly(); else if (state === 'menu') $('cBtns').lastChild?.click(); });
    }
    if (Pad.hit('pause')) return pause(); if (s.crashed) return;
    if (Pad.hit('view')) nextCam(); if (Pad.hit('map') && !duel) return openMap(); if (Pad.hit('gear')) gear(); if (Pad.hit('main') && !armed()) pilot();
    for (const [id, k, d] of [['up', 'alt', 1], ['down', 'alt', -1], ['left', 'hdg', -1], ['right', 'hdg', 1]]) {
      if (Pad.v(id) < .5) { apRep[id] = 0; continue; } const first = Pad.hit(id);
      if (ap) { if (first) apRep[id] = .42; else if ((apRep[id] -= dt) > 0) continue; else apRep[id] = .11; AP.nudge(ap, K(), k, d); apShow(); }
      else if (first && k === 'alt') { flap(-d); if (K().lift[2]) say(FL[s.flap], 1.5); }
      else if (first && cfg.hands === 'direct') { s.trim = clamp(s.trim + d * .02, -.4, .4); say(`Trim ${d > 0 ? 'nose up' : 'nose down'}`, 1); }
    }
    const x = Pad.v('lookX'), y = Pad.v('lookY'); if (Math.hypot(x, y) > .18) { const k = 1 - Math.exp(-dt * 9); look.pad = true; look.yaw += (-x * 2.7 - look.yaw) * k; look.pitch += ((camMode === 1 ? -y : y) * 1.1 - look.pitch) * k; }
  }
  addEventListener('gamepaddisconnected', e => { if (Pad.on && !(Pad.poll(), Pad.here)) { document.body.classList.remove('padded'); Atlas.aim(''); if (state === 'fly') { pause(); $('cBody').prepend(el('p', { textContent: 'The controller disconnected. Turn it back on and press a button, or carry on without it.' })); } } });
  const byHand = () => { if (!Pad.on || Pad.pressed()) return; Pad.off(); document.body.classList.remove('padded'); Atlas.aim(''); }; addEventListener('keydown', byHand, true); addEventListener('pointerdown', byHand, true);
  // Nobody touches the screen with a controller or the autopilot, so ask the phone not to go to sleep in flight
  let waking = false; async function stayAwake() {
    const want = state === 'fly' && !document.hidden; if (waking || !navigator.wakeLock || want === !!awake) return; waking = true;
    try { if (want) { const w = awake = await navigator.wakeLock.request('screen'); w.addEventListener('release', () => { if (awake === w) awake = null; }); } else { const w = awake; awake = null; await w.release(); } } catch { setTimeout(() => { waking = false; }, 20000); return; } waking = false;
  }

  $('bWho').onclick = () => openPilot(); $('bScores').onclick = () => openScores(cfg.mode === 'canyon' ? cfg.gorge : cfg.mode);
  // ---------- multiplayer rooms ----------
  const KIND = { fly: 'Fly together', fight: 'Dogfight' }; let lastArena = null;
  const TROUBLE = { gone: 'Nobody is in that room now. Check the code, or start your own.', full: `That room is full. Rooms hold ${Net.MOST + 1} players.`, code: 'Codes are five letters and numbers.', load: 'Could not load multiplayer. Check your connection and try again.', slow: 'The connection is too slow. Try again in a moment.' };
  function openRooms(note) {
    if (!Scores.me) return openPilot(() => openRooms());
    const msg = el('p', { textContent: note || `Flying the ${K().name} as ${Scores.me}. Pick a room, or start one.` }), list = el('div', { className: 'rooms' }, el('p', { textContent: 'Looking for open rooms…' }));
    const box = el('input', { type: 'text', id: 'rCode', maxLength: 5, placeholder: 'Room code', autocomplete: 'off', autocapitalize: 'characters', enterKeyHint: 'go' }); box.setAttribute('aria-label', 'Room code'); box.onkeydown = e => { if (e.key === 'Enter') enter(box.value); };
    const kind = el('select', {}, ...Object.entries(KIND).map(([value, textContent]) => el('option', { value, textContent }))); kind.setAttribute('aria-label', 'Kind of room');
    const b = (textContent, onclick, className = 'plain') => el('button', { type: 'button', textContent, onclick, className });
    sheet('Multiplayer', [msg, el('h3', { textContent: 'Open rooms' }), list, el('h3', { textContent: 'Join with a code' }), el('div', { className: 'row' }, box, b('Join', () => enter(box.value))),
      el('h3', { textContent: 'Start a room' }), el('div', { className: 'row' }, kind), el('div', { className: 'row two' }, b('Private room', () => enter(Net.newCode(), { o: false, m: kind.value })), b('Open room', () => enter(Net.newCode(), { o: true, m: kind.value }))),
      el('p', { className: 'fine', textContent: 'Private: only people with the code can join. Open: anyone playing can join and see your nickname, so do not use your full name.' })], [['Close', close]]);
    $('cBtns').firstChild.className = '';
    Net.watch(rooms => {
      if (!list.isConnected) return; if (!rooms) return list.replaceChildren(el('p', { textContent: TROUBLE.load }));
      list.replaceChildren(...rooms.length ? rooms.map(r => { const x = b('', () => enter(r.code)); x.disabled = r.full; x.append(el('b', { textContent: KIND[r.m] }), el('small', { textContent: `${r.full ? 'Full: ' : ''}${r.names.join(', ')}` })); return x; }) : [el('p', { textContent: 'No open rooms right now. Start one and others can join you.' })]);
    }).catch(e => { if (list.isConnected) list.replaceChildren(el('p', { textContent: TROUBLE[e.message] || TROUBLE.load })); });
  }
  let joining = false;
  async function enter(code, make) {
    if (glide()) { cfg.craft = plain; $('craft-' + plain).checked = true; }
    if (joining) return; code = String(code).trim().toUpperCase(); if (!Net.valid(code)) return openRooms(TROUBLE.code); joining = true; Net.unwatch();
    sheet(make ? 'Starting a room' : 'Joining', [el('p', { textContent: 'Connecting…' })], []);
    try { await Net.join(code, { n: Scores.me, c: cfg.craft }, make); cfg.mode = 'multi'; $('mode-multi').checked = true; showOpts(); store.set('cfg', cfg); meet = !make; again(); if (make && !make.o) roomCard(); else say(make ? 'Your open room is ready. Others can join any time.' : Net.room.m === 'fight' ? 'You are in. Everyone is a target.' : 'You are in. Look for the names in the sky.', 5); }
    catch (e) { if (!TROUBLE[e.message]) console.error(e); openRooms(TROUBLE[e.message] || 'Could not join. Try again in a moment.'); } finally { joining = false; }
  }
  function roomCard(note) {
    const r = Net.room, url = Scores.SITE + '#room=' + r.code; card('Paused', '', [['Resume', fly], ['Invite someone', async () => {
      const text = `Come and fly with me. Room ${r.code}:`; if (touch && navigator.share) try { return await navigator.share({ title: 'Island flight sim', text, url }); } catch (e) { if (e.name === 'AbortError') return; }
      let ok = false; try { await navigator.clipboard.writeText(text + ' ' + url); ok = true; } catch { } if (Net.room) roomCard(ok ? 'Link copied. Paste it into a message.' : url);
    }], ['Start again', again], ['Leave room', toMenu]]);
    const kills = p => r.m === 'fight' ? `, ${p.k} shot down` : '';
    $('cBody').replaceChildren(el('p', { textContent: `${r.o ? 'Open' : 'Private'} room, ${KIND[r.m].toLowerCase()}. ${note || 'Others keep flying while you pause.'}` }), el('p', { className: 'big', textContent: r.code }), el('ul', { id: 'crew' }, el('li', { textContent: `${r.n} (you), ${K().name}${kills(r)}` }), ...[...Net.peers.values()].map(p => el('li', { textContent: `${p.n}, ${Craft[p.c].name}${kills(p)}` }))));
  }
  Net.on.join = p => { if (state === 'fly') say(`${p.n} is here.`, 3); }; Net.on.gone = p => { if (state === 'fly') say(`${p.n} left.`, 3); };
  Net.on.lost = () => say('Connection lost. Trying again…', 6); Net.on.back = () => say('Connected again.', 2);
  Net.on.kill = p => { if (state !== 'fly') return; say(`You shot down ${p.n}.`, 3); Sound.chime(660); };
  Net.on.hit = (p, d) => { if (!arena || s.crashed) return; const dead = Arena.hurt(arena, p.id, d); if (arena.safe <= 0) { Sound.burst(240, .2, .9); if (!dead) say(`${p.n} is hitting you. Turn hard.`, 1); } if (dead) { s.crashed = 'shot'; boom(s.p, s.v); Net.down(p.id); } };
  let away; document.addEventListener('visibilitychange', () => { clearTimeout(away); if (document.hidden && Net.room) away = setTimeout(() => { if (Net.room) toMenu(); }, 60000); }); // do not leave an empty aircraft hanging there
  addEventListener('pagehide', () => Net.leave());
  addEventListener('pageshow', e => { if (e.persisted && ready && state !== 'menu' && cfg.mode === 'multi' && !Net.room) { toMenu(); openRooms('You left the room when you went to another page.'); } });

  // Everyone else in the room, as they are drawn this frame
  let crew = [], tagEls = new Map(), meet = false;
  function company(dt) {
    const T = Net.now(); crew = Net.room ? [...Net.peers.values()].filter(p => p.buf.length && T - p.seen < 6).map(p => { const x = Net.sample(p, T); return Object.assign(x, { id: p.id, n: p.n }); }) : [];
    for (const p of crew) { const peer = Net.peers.get(p.id); if (p.crashed && !peer.fell && state === 'fly') { boom(p.p, p.v); if (Math.hypot(p.p[0] - s.p[0], p.p[2] - s.p[2]) < 2500) Sound.burst(120, 1.2, .5); } peer.fell = !!p.crashed; }
    if (meet && crew.length) { // join in where the others are
      meet = false; if (Net.room?.m === 'fly' && s.ground) { const at = World.here(crew[0]), f = fields.filter(f => !f.twin && fits(f)).map(f => [World.course(at, World.place(f)).d, f]).sort((a, b) => a[0] - b[0])[0][1]; if (f.c !== field().c) { cfg.field = f.id; $('field').value = f.id; begin(); say(`Starting at ${f.name}, near ${crew[0].n}.`, 5); } }
    }
    if (Net.room) Net.send(s, arena ? arena.hp : 100, inp.fire && !!arena);
    if (!arena) return;
    const ev = Arena.step(arena, s, crew, inp.fire && state === 'fly', dt); if (ev.shot) Sound.burst(700, .09, .5); if (ev.theirs) Sound.burst(420, .09, .15);
    if (ev.hit) { const f = ev.hit; Sound.burst(2600, .08, .3); Scene3.puff(...f.p, { spread: 5, vx: f.v[0], up: f.v[1], vz: f.v[2], size: 1.4, grow: 5, life: .35, a: .9, c: [1, .8, .4] }); }
    for (const [id, d] of ev.post) Net.hit(id, d);
    if ((smoke -= dt) < 0) { smoke = .07; for (const [hp, q] of [...crew.map(p => [p.hp, p]), [arena.hp, s]]) if (hp < 50 && !q.crashed) Scene3.puff(...q.p, { spread: 1, size: 1.6, grow: 3, life: 1.5, a: .2 + (50 - hp) * .009, c: hp < 25 ? [.12, .11, .11] : [.5, .5, .5] }); }
  }
  function tags(w, h) { // names over the other aircraft
    const seen = new Set(); for (const p of crew) {
      if (p.crashed || p === arena?.target) continue; // the target already has its marker
      const v = V(p.p); v.y += K().cam * .1 + 4; const d = v.distanceTo(cam.position); Scene3.bend(v, cam.position).applyMatrix4(cam.matrixWorldInverse); if (v.z > 0) continue; v.applyMatrix4(cam.projectionMatrix); if (Math.abs(v.x) > 1 || Math.abs(v.y) > 1) continue;
      seen.add(p.id); let e = tagEls.get(p.id); if (!e) { tagEls.set(p.id, e = el('div', { className: 'tag' })); $('view').append(e); }
      const t = `${p.n}  ${d < 950 ? Math.round(d / 50) * 50 + ' m' : (d / 1000).toFixed(1) + ' km'}`; if (e.textContent !== t) e.textContent = t; e.style.transform = `translate(${(v.x + 1) / 2 * w}px,${(1 - v.y) / 2 * h}px) translate(-50%,-100%)`; e.classList.toggle('foe', !!arena);
    }
    for (const [id, e] of tagEls) if (!seen.has(id)) { e.remove(); tagEls.delete(id); }
  }

  function arrived() { // opened from a friend's link
    const inv = /^#room=([A-Za-z0-9]{5})$/.exec(location.hash);
    if (inv && Net.ready) { history.replaceState(null, '', location.pathname + location.search); const code = inv[1].toUpperCase(); if (Net.room?.code === code) return; if (state !== 'menu') toMenu(); return Scores.me ? invited(code) : openPilot(() => invited(code)); }
    const names = Scores.take(location.hash); if (!names) return; history.replaceState(null, '', location.pathname + location.search); const at = Scores.first(names);
    if (state === 'fly') pause(); if (state === 'card') toMenu(); if (at) [evShown, craftShown] = at; openScores('', names.length ? `Added scores from ${names.join(', ')}.` : 'There were no new pilots in that link.');
  }
  const invited = code => sheet('Join room ' + code, [el('p', { textContent: `You will fly the ${Craft[glide() ? plain : cfg.craft].name} as ${Scores.me}. To use another aircraft, choose it on the menu first, then open the link again.` })], [['Join', () => { Sound.start(); enter(code); }], ['Close', close]]);
  addEventListener('hashchange', arrived); who();

  // ---------- input ----------
  const held = new Set(), stick = { x: 0, y: 0 }, inp = { x: 0, y: 0, r: 0, steer: 0, brake: 0 }, hands = { x: 0, y: 0 }; let brakeBtn = false; // hands: what the pilot asks for, whoever is flying
  const FL = ['Flaps up', 'Flaps 10°', 'Flaps 20°', 'Flaps 30°'];
  const flapLabel = () => { $('bFlap').disabled = !K().lift[2]; $('bFlap').textContent = K().lift[2] ? FL[s.flap] : 'No flaps'; $('bFlap').classList.toggle('on', s.flap > 0); };
  const flap = d => { if (!K().lift[2]) return; s.flap = d ? clamp(s.flap + d, 0, 3) : (s.flap + 1) % 4; flapLabel(); };
  const folds = () => K().vGear || K().floats, gearLabel = () => { $('bGear').textContent = s.gearDown ? 'Gear down' : 'Gear up'; $('bGear').classList.toggle('on', s.gearDown); };
  function gear() {
    if (!folds() || s.keepUp || s.crashed) return;
    if (s.gearDown && s.ground && !s.water) return say('The landing gear stays down while the plane is standing on it.', 3);
    s.gearDown = !s.gearDown; gearLabel(); say(s.gearDown ? 'Landing gear coming down' : 'Landing gear coming up', 1.8); Sound.burst(170, 1.1, .25);
  }
  // Where this descent would touch down: is the landing gear wrong for it?
  function gearWarning() {
    if (!folds() || s.keepUp || s.gearDown || s.ground || s.vs > -.5 || s.agl > 150 || s.ias > K().vref * 1.7) return false;
    const T = Math.min(s.agl / -s.vs, 60); return !K().floats || height(s.p[0] + s.v[0] * T, s.p[2] + s.v[2] * T) > -.5;
  }
  function setThr(v) { s.thr = clamp(v, 0, 1); const p = Math.round(s.thr * 100), e = $('thr'); e.querySelector('b').textContent = p; e.setAttribute('aria-valuenow', p); e.querySelector('i').style.top = `calc(24px + (100% - 74px) * ${1 - s.thr})`; }
  const KEYMAP = {
    KeyF: () => flap(1), KeyV: () => flap(-1), KeyC: () => nextCam(), KeyN: openMap, KeyM: () => $('bSound').click(), KeyR: again, KeyP: pause, Escape: pause,
    KeyT: () => { s.trim = clamp(s.trim + .02, -.4, .4); }, KeyG: gear, KeyH: () => pilot(), KeyU: () => { cfg.hud = cfg.hud === 'on' ? 'off' : 'on'; $('hud-' + cfg.hud).checked = true; store.set('cfg', cfg); say(`Head-up display ${cfg.hud}.`, 2); }, KeyY: () => { s.trim = clamp(s.trim - .02, -.4, .4); }
  };
  const inFlight = new Set(); // keys pressed while flying: letting one go must not press a button on a card that has just opened
  addEventListener('keydown', e => {
    if (!e.repeat) inFlight[state === 'fly' ? 'add' : 'delete'](e.code); else if (state !== 'fly' && inFlight.has(e.code)) return e.preventDefault();
    if (state === 'card' && (e.code === 'Escape' || e.code === 'KeyP') && $('cTitle').textContent === 'Paused') return fly();
    if (state !== 'fly' || e.metaKey || e.ctrlKey) return;
    if (/^Arrow|Space/.test(e.code)) e.preventDefault();
    held.add(e.code); if (!e.repeat || /Key[TY]/.test(e.code)) KEYMAP[e.code]?.();
  });
  addEventListener('keyup', e => { held.delete(e.code); if (inFlight.delete(e.code) && state !== 'fly') e.preventDefault(); });
  addEventListener('blur', () => { held.clear(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });

  function drag(el, down, move, up) {
    let id = null;
    // The newest finger always takes over, so a control can never stay locked to one whose lift the browser failed to report
    el.addEventListener('pointerdown', e => { id = e.pointerId; try { el.setPointerCapture(id); } catch { } down(e); e.preventDefault(); });
    el.addEventListener('touchstart', e => { if (e.cancelable) e.preventDefault(); }, { passive: false }); // keep the browser from taking the drag for a swipe
    // Followed across the whole page, so a thumb may wander off the control
    addEventListener('pointermove', e => { if (e.pointerId === id) move(e); });
    for (const n of ['pointerup', 'pointercancel']) addEventListener(n, e => { if (e.pointerId === id) { id = null; up?.(e); } });
  }
  // The stick centres on the first touch, so a thumb never has to look for the middle.
  let sx = 0, sy = 0; const knob = $('stick').firstElementChild;
  const moveStick = e => {
    const R = $('stick').clientWidth * .36; let x = (e.clientX - sx) / R, y = (e.clientY - sy) / R; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
    stick.x = x; stick.y = y; knob.style.transform = `translate(${x * R * .8}px,${y * R * .8}px)`;
  };
  drag($('stick'), e => { const b = $('stick').getBoundingClientRect(), cx = b.left + b.width / 2, cy = b.top + b.height / 2, near = Math.hypot(e.clientX - cx, e.clientY - cy) < b.width * .2; sx = near ? e.clientX : cx; sy = near ? e.clientY : cy; moveStick(e); }, moveStick, () => { stick.x = stick.y = 0; knob.style.transform = ''; });
  // Grab the handle and it moves from where it is; touch the track further away and it comes to your thumb
  let grab = 0; const thrAt = e => { const b = $('thr').getBoundingClientRect(); return 1 - (e.clientY - b.top - 24) / (b.height - 74); }, snap = v => v < .03 ? 0 : v > .97 ? 1 : v;
  drag($('thr'), e => { const v = thrAt(e), near = Math.abs(v - s.thr) * ($('thr').clientHeight - 74) < 40; grab = near ? s.thr - v : 0; $('thr').classList.add('on'); if (!near) setThr(snap(v)); },
    e => { const v = thrAt(e) + grab; grab -= v - clamp(v, 0, 1); setThr(snap(v)); }, () => $('thr').classList.remove('on'));
  let lx = 0, ly = 0, zoom = 1;
  drag($('gl'), e => { lx = e.clientX; ly = e.clientY; look.hold = 1; }, e => { look.yaw -= (e.clientX - lx) * .006; look.pitch = clamp(look.pitch + (e.clientY - ly) * .005, -1.2, 1.3); lx = e.clientX; ly = e.clientY; }, () => { look.hold = 0; });
  $('gl').addEventListener('wheel', e => { zoom = clamp(zoom * Math.exp(e.deltaY * .001), .6, 3); }, { passive: true });
  // Rudder: slide left or right, springs back to the middle
  let rud = 0, rx = 0; const rk = $('rud').firstElementChild, moveRud = e => { const R = ($('rud').clientWidth - 40) / 2; rud = clamp((e.clientX - rx) / R, -1, 1); rk.style.transform = `translateX(${rud * R}px)`; };
  drag($('rud'), e => { const b = $('rud').getBoundingClientRect(), c = b.left + b.width / 2; rx = Math.abs(e.clientX - c) < 24 ? e.clientX : c; $('rud').classList.add('on'); moveRud(e); }, moveRud, () => { rud = 0; rk.style.transform = ''; $('rud').classList.remove('on'); });
  let fireBtn = false; drag($('bFire'), () => { fireBtn = true; $('bFire').classList.add('on'); }, () => { }, () => { fireBtn = false; $('bFire').classList.remove('on'); });
  drag($('bBrake'), () => { brakeBtn = true; $('bBrake').classList.add('on'); }, () => { }, () => { brakeBtn = false; $('bBrake').classList.remove('on'); });
  $('bFlap').onclick = () => flap(0); $('bGear').onclick = gear; $('bPause').onclick = pause;
  $('bCam').onclick = () => nextCam();
  // Full screen. iPhones only allow it for videos, so there the menu explains the Home Screen route instead.
  const root = document.documentElement, isFull = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
  const canFull = !!((document.fullscreenEnabled || document.webkitFullscreenEnabled) && (root.requestFullscreen || root.webkitRequestFullscreen));
  const fullTip = m => { $('fullTip').textContent = m; $('fullTip').hidden = !m; };
  const showFull = () => { for (const id of ['bFull', 'mFull']) { $(id).hidden = !canFull; $(id).textContent = isFull() ? 'Exit full screen' : 'Full screen'; } layout(); };
  async function toggleFull() {
    try { isFull() ? await (document.exitFullscreen || document.webkitExitFullscreen).call(document) : await (root.requestFullscreen || root.webkitRequestFullscreen).call(root, { navigationUI: 'hide' }); }
    catch { const m = 'This browser would not open full screen here.'; fullTip(m); if (state === 'fly') say(m, 3); }
  }
  for (const id of ['bFull', 'mFull']) $(id).onclick = () => { $(id).blur(); toggleFull(); };
  for (const n of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(n, showFull);
  showFull();
  if (!canFull && /iPhone|iPod/.test(navigator.userAgent) && !navigator.standalone) fullTip('For a bigger picture, turn your phone sideways. To hide the Safari bars, tap Share, then Add to Home Screen, and open the game from there.');
  $('bSound').onclick = () => { $('bSound').textContent = Sound.toggle() ? 'Sound on' : 'Sound off'; };
  for (const b of document.querySelectorAll('#btns button,#levers button')) b.tabIndex = -1;

  let leverWas = -1, padDrew = false;
  function readInput(dt) {
    const k = (a, b) => (held.has(a) ? 1 : 0) - (held.has(b) ? 1 : 0), sgn = cfg.pull === 'down' ? 1 : -1;
    let x = k('ArrowRight', 'ArrowLeft'), y = k('ArrowDown', 'ArrowUp') * sgn, r = k('KeyD', 'KeyA'), br = held.has(armed() ? 'KeyB' : 'Space') || brakeBtn; inp.fire = armed() && (held.has('Space') || fireBtn);
    let gx = 0, gy = 0; // the controller's stick steers just like a thumb on the screen
    if (Pad.on && state === 'fly' && !Atlas.open) {
      gx = Pad.v('roll'); gy = Pad.v('pitch'); r += Pad.v('yawR') - Pad.v('yawL'); br ||= Pad.v('brake') > .4; inp.fire ||= armed() && Pad.v('main') > .4;
      const q = Pad.v('more') - Pad.v('less'), l = Pad.lever(); if (Math.abs(q) > .05) setThr(s.thr + q * dt * .6); if (l != null) { if (Math.abs(l - leverWas) > .012) { leverWas = l; setThr(l < .02 ? 0 : l > .98 ? 1 : l); } } else leverWas = -1;
      if (!rud) { const R = ($('rud').clientWidth - 40) / 2; rk.style.transform = `translateX(${clamp(r, -1, 1) * R}px)`; } knob.style.transform = `translate(${gx * 29}%,${gy * 29}%)`; padDrew = true;
    } else if (padDrew) { padDrew = false; rk.style.transform = knob.style.transform = ''; }
    const soft = v => Math.sign(v) * Math.abs(v) ** 1.5; // finer control near the centre
    const analog = stick.x || stick.y || Math.hypot(gx, gy) > .1; gx = clamp(stick.x + gx, -1, 1); gy = clamp(stick.y + gy, -1, 1);
    // A thumb never rests exactly in the middle, and slides up or down a little as it steers: ignore that, or the nose creeps
    const dead = (v, d) => Math.sign(v) * Math.max(Math.abs(v) - d, 0) / (1 - d);
    x = clamp(x + soft(dead(gx, Pad.on ? .1 : .05)), -1, 1); y = clamp(y + soft(dead(gy, .14 + .12 * Math.abs(gx))) * sgn, -1, 1);
    hands.x = x; hands.y = y;
    const go = (a, b, up) => a + clamp(b - a, -dt * up, dt * up), rate = analog ? 9 : 2.8;
    inp.x = go(inp.x, x, x ? rate : 5); inp.y = go(inp.y, y, y ? rate : 5); r = clamp(r + rud, -1, 1); inp.r = go(inp.r, r, 3.5);
    inp.steer = clamp(inp.r + inp.x, -1, 1); if (s.ground && !r) inp.r = go(inp.r, inp.x * .6, 3.5);
    inp.brake = br ? 1 : cfg.hands === 'assist' && s.ground && (s.thr < .03 || glide()) ? .7 : 0;
    const th = k('KeyW', 'KeyS'); if (th) setThr(s.thr + th * dt * .55);
  }

  // ---------- autopilot ----------
  let warp = 1, sonic = 0; // warp: how much faster than life time passes while the shuttle's computer flies
  let ap = null, apT = 0; const AP = Autopilot, apRow = {};
  for (const [k, n] of [['alt', 'Height'], ['hdg', 'Heading'], ['spd', 'Speed']]) {
    const row = document.createElement('div'), mk = (t, label, d) => {
      const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.tabIndex = -1; b.setAttribute('aria-label', label); let rep;
      // Hold a button to keep it counting
      const go = () => { if (ap && !ap.shuttle) { AP.nudge(ap, K(), k, d); apShow(); } }, stop = () => { clearTimeout(rep); clearInterval(rep); };
      drag(b, () => { stop(); go(); b.classList.add('on'); rep = setTimeout(() => { rep = setInterval(go, 110); }, 420); }, () => { }, () => { stop(); b.classList.remove('on'); });
      b.onclick = e => { if (!e.detail) go(); }; return b;
    };
    const v = document.createElement('p'); v.innerHTML = `<small>${n}</small><b></b>`; row.append(mk('−', n + ' down', -1), v, mk('+', n + ' up', 1)); $('ap').append(row); apRow[k] = v.lastChild;
  }
  const navB = document.createElement('button'); navB.type = 'button'; navB.id = 'apNav'; navB.tabIndex = -1; $('ap').append(navB);
  navB.onclick = () => { if (!ap) return; if (ap.shuttle) { ap.fast = !ap.fast; return apShow(); } if (stops().length) { ap.nav = !ap.nav; if (!ap.nav) ap.hdg = null; } else openMap(); apShow(); };
  const stops = () => { if (!camp) return route; const g = Campaign.target(camp); return g ? [g] : []; }, flat = () => camp ? !!stops().length : cfg.mode === 'free' || cfg.mode === 'multi'; // where waypoints work
  function apShow() {
    $('bAuto').hidden = armed(); $('bAuto').classList.toggle('on', !!ap); $('ap').hidden = !ap; $('bAuto').textContent = ap ? 'Autopilot on' : 'Autopilot'; if (!ap) return;
    const put = (e, t) => { if (e.textContent !== t) e.textContent = t; };
    for (const v of Object.values(apRow)) v.parentNode.parentNode.hidden = !!ap.shuttle;
    if (ap.shuttle) { navB.hidden = false; put(navB, ap.fast ? 'Normal speed' : 'Speed up time'); navB.classList.toggle('on', ap.fast); return; }
    put(apRow.alt, Math.round(ap.alt / AP.FT / 10) * 10 + ' ft'); put(apRow.spd, ap.auto ? Math.round(ap.spd / AP.KT) + ' kt' : 'By hand'); put(apRow.hdg, ap.nav ? 'Auto' : ap.hdg == null ? '…' : face((ap.hdg * 180 / Math.PI % 360 + 360) % 360));
    navB.hidden = !flat(); put(navB, stops().length ? ap.nav ? camp ? 'Following marker' : 'Following waypoints' : camp ? 'Fly to marker' : 'Fly to waypoint' : 'Set a waypoint'); navB.classList.toggle('on', ap.nav);
  }
  function pilot(off) {
    if (ap || off) { if (ap) { ap = null; warp = 1; if (off) { say(off, 3); Sound.chime(300); } } }
    else if (armed() || s.crashed) return;
    else if (glide()) { const g = Entry.where(s, field()); if (s.ground || g.D < Entry.LAND + 1500 || g.over || Math.abs(g.high) > Math.max(1500, g.h * .35)) say(g.D > 40000 ? 'Too far from the path for the computer to help. Follow the rings.' : 'This part is yours: the computer cannot land it.', 4); else { ap = Entry.create(); ap.x = clamp(s.bank / K().hand.bank, -1, 1); say('The computer is flying. Move the stick to take over.', 4); } }
    else if (s.ground || s.agl < 60) say(s.ground ? 'Take off first, then the autopilot can fly.' : 'Climb above 200 feet to use the autopilot.', 3);
    else { ap = AP.create(s, K()); ap.nav = flat() && !!stops().length; say(ap.nav ? `Autopilot flying to ${stops()[0].n}. Move the stick to take over.` : 'Autopilot holding height, heading and speed. Move the stick to take over.', 5); }
    apShow();
  }
  $('bAuto').onclick = () => { $('bAuto').blur(); pilot(); };
  function autofly(dt) {
    if (s.crashed || s.ground || armed()) return pilot(s.crashed ? '' : 'Autopilot off');
    if (Math.abs(hands.x) > .12 || Math.abs(hands.y) > .1) return pilot('Autopilot off. You have control.');
    if (ap.shuttle) {
      const g = Entry.step(ap, s, K(), inp, dt, field()); setThr(s.thr); env.assist = true; const quick = ap.fast && g.D > 45000; if (ap.fast && !quick) { ap.fast = false; apShow(); } warp = quick ? 4 : 1;
      if (g.D < Entry.LAND) { pilot(' '); say('You have control. Follow the rings down to the runway.', 6); } return;
    }
    if (ap.thr !== undefined && Math.abs(ap.thr - s.thr) > .004) ap.auto = false; // the pilot moved the throttle
    const w = ap.nav && stops()[0], g = w && World.course(World.here(s), w.p), was = ap.wall;
    AP.step(ap, s, K(), inp, dt, { height, north: World.north(s.p[0], s.p[2]), goal: g ? { hdg: g.hdg, d: g.d } : null }); setThr(s.thr); ap.thr = s.thr; env.assist = true;
    if (ap.wall && !was) Sound.chime(300); if ((apT -= dt) < 0) { apT = .2; apShow(); }
  }

  // ---------- sound ----------
  const Sound = (() => {
    let ac, eng, sub, filt, eg, wg, wf, hg, rf, rg, buf, on = store.get('sound', true), out;
    function start() {
      if (ac) { ac.resume(); return; } const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      try {
        ac = new AC(); out = ac.createGain(); out.gain.value = on ? .5 : 0; out.connect(ac.destination);
        const osc = (t, g) => { const o = ac.createOscillator(); o.type = t; o.connect(g); o.start(); return o; }, gain = v => { const g = ac.createGain(); g.gain.value = v; return g; };
        buf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        filt = ac.createBiquadFilter(); filt.type = 'lowpass'; eg = gain(0); filt.connect(eg); eg.connect(out); eng = osc('sawtooth', filt); sub = osc('square', filt);
        const n = ac.createBufferSource(); n.buffer = buf; n.loop = true; wf = ac.createBiquadFilter(); wf.type = 'bandpass'; wf.Q.value = .5; wg = gain(0); n.connect(wf); wf.connect(wg); wg.connect(out); rf = ac.createBiquadFilter(); rf.type = 'lowpass'; rg = gain(0); n.connect(rf); rf.connect(rg); rg.connect(out); n.start();
        hg = gain(0); osc('square', hg).frequency.value = 520; hg.connect(out);
      } catch { ac = null; }
    }
    function tick(live) {
      if (!ac) return; const T = ac.currentTime, set = (p, v) => p.setTargetAtTime(v, T, .06), r = s.rpm, a = live && !s.crashed;
      const k = K(), air = k.snd === 'glide', fan = k.snd === 'fan', jet = k.snd === 'jet' || fan, ab = jet && !fan && r > .9 ? 1 : 0, hz = k.pitchHz, inn = camMode === 1 ? .6 : 1;
      if (jet) { const f = fan ? .55 * hz : 1; set(eng.frequency, (260 + r * 520) * f); set(sub.frequency, (131 + r * 262) * f); set(filt.frequency, 700 + r * 900); set(eg.gain, a ? .018 + r * .02 : 0); }
      else { set(eng.frequency, (24 + r * 62) * hz); set(sub.frequency, (12.2 + r * 31) * hz * (k.snd === 'turbo' ? 3.02 : 1)); set(filt.frequency, 170 + r * 620 + (camMode === 1 ? 0 : 160)); set(eg.gain, a ? .13 + r * .2 : 0); }
      if (air) set(eg.gain, 0);
      set(rf.frequency, air ? 90 + (s.heat || 0) * 160 : jet ? 240 + r * 700 + ab * 500 : 500); set(rg.gain, a ? inn * (air ? .05 + (s.heat || 0) * .9 + s.air * Math.min(s.ias / 160, 1) * .25 : jet ? .12 + r * .6 + ab * .5 : k.snd === 'turbo' ? .05 + r * .1 : 0) : 0);
      set(wf.frequency, 300 + Math.min(s.ias, 160) * 9); set(wg.gain, a ? Math.min((s.ias / 75) ** 2 * .22, .4) : 0); set(hg.gain, a && s.stall ? .06 : 0);
    }
    function burst(f, len, v) { if (!ac) return; const n = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain(); n.buffer = buf; b.type = 'bandpass'; b.frequency.value = f; b.Q.value = 1.2; g.gain.setValueAtTime(v, ac.currentTime); g.gain.exponentialRampToValueAtTime(.001, ac.currentTime + len); n.connect(b); b.connect(g); g.connect(out); n.start(); n.stop(ac.currentTime + len); }
    function chime(up) { if (!ac) return; [0, 1, 2].forEach(i => { const o = ac.createOscillator(), g = ac.createGain(), q = ac.currentTime + i * .08; o.frequency.value = up * [1, 1.25, 1.5][i]; g.gain.setValueAtTime(0, q); g.gain.linearRampToValueAtTime(.18, q + .01); g.gain.exponentialRampToValueAtTime(.001, q + .5); o.connect(g); g.connect(out); o.start(q); o.stop(q + .5); }); }
    const wake = () => { if (ac && ac.state !== 'running') ac.resume().catch(() => { }); };
    return { start, wake, tick, burst, chime, toggle() { on = !on; store.set('sound', on); if (out) out.gain.value = on ? .5 : 0; return on; }, get on() { return on; } };
  })();
  addEventListener('pointerdown', Sound.wake); addEventListener('keydown', Sound.wake); $('bSound').textContent = Sound.on ? 'Sound on' : 'Sound off';

  // ---------- cameras ----------
  let camQ = null, flyby = null, acc = 0; const CAMS = ['Chase', 'Cockpit', 'Fly-by'];
  const nextCam = () => { camMode = (camMode + 1) % 3; camQ = flyby = null; look.yaw = look.pitch = 0; say(CAMS[camMode] + ' view', 1.5); };
  const V = (a) => new THREE.Vector3(...a), Y = V([0, 1, 0]), X = V([1, 0, 0]);
  function camera(dt) {
    const p = V(s.p), q = new THREE.Quaternion(...s.q), cockpit = camMode === 1 && state !== 'menu';
    if (!look.hold && !look.pad && state !== 'menu') { const k = Math.exp(-dt * (cockpit ? 3 : 1.2)); look.yaw *= k; look.pitch *= k; }
    const lookQ = new THREE.Quaternion().setFromAxisAngle(Y, look.yaw).multiply(new THREE.Quaternion().setFromAxisAngle(X, -look.pitch));
    const tall = cam.aspect < 1;
    let fov = tall ? 68 : 56, near = 1;
    if (state === 'menu') {
      const a = (calm ? .8 : .8 + t * .05), o = V([Math.sin(a), .23, Math.cos(a)]).multiplyScalar(K().cam * (tall ? 2.05 : 1.16));
      cam.position.copy(p).add(o.applyAxisAngle(Y, -s.hdg)); cam.up.copy(Y); cam.lookAt(p); fov = tall ? 50 : 46;
    } else if (cockpit) {
      near = .3; fov = tall ? 72 : 62; cam.position.copy(p).add(V(K().eye).applyQuaternion(q));
      cam.quaternion.copy(q).multiply(new THREE.Quaternion().setFromAxisAngle(X, tall ? -.12 : -.04)).multiply(new THREE.Quaternion().setFromAxisAngle(Y, look.yaw)).multiply(new THREE.Quaternion().setFromAxisAngle(X, look.pitch));
    } else if (camMode === 2 || s.crashed) {
      if (!flyby || flyby.distanceTo(p) > Math.max(330, s.tas * 5)) {
        flyby = s.crashed ? cam.position.clone() : p.clone().add(V(s.v).multiplyScalar(4)).add(V([Math.cos(s.hdg), 0, Math.sin(s.hdg)]).multiplyScalar(K().cam * 1.7)).add(V([18, 0, 18]).multiplyScalar(s.ias < 3 ? 1 : 0));
        flyby.y = Math.max(flyby.y - 2, Math.max(height(flyby.x, flyby.z), 0) + 2.2);
      }
      cam.position.copy(flyby); cam.up.copy(Y); cam.lookAt(p); fov = clamp(108 * K().cam / Math.max(flyby.distanceTo(p), 20), 14, 60);
    } else {
      const falling = glide() ? Math.asin(clamp(s.v[1] / Math.max(s.tas, 1), -1, 1)) : 0, want = glide() ? new THREE.Quaternion().setFromEuler(new THREE.Euler(s.ground ? 0 : falling * .9 + .04, -s.hdg, -s.bank * .35, 'YXZ')) /* look where it is going, not where its raised nose points */ : cfg.hands === 'direct' ? q.clone() : new THREE.Quaternion().setFromEuler(new THREE.Euler(s.pitch * .8, -s.hdg, -s.bank * .35, 'YXZ'));
      if (!camQ) camQ = want.clone(); else camQ.slerp(want, 1 - Math.exp(-dt * 3.6));
      const cd = K().cam, d = cd * (tall ? 1.19 : 1) * zoom, o = V([0, .2 * d, d]).applyQuaternion(lookQ).applyQuaternion(camQ);
      cam.position.copy(p).add(o); const g = Math.max(height(cam.position.x, cam.position.z), 0) + 1.2; if (cam.position.y < g) cam.position.y = g;
      cam.up.copy(V([0, 1, 0]).applyQuaternion(camQ)); cam.lookAt(p.clone().add(V([0, cd * .085, -cd * .31]).applyQuaternion(lookQ).applyQuaternion(camQ)));
    }
    if (Math.abs(cam.fov - fov) > .05 || cam.near !== near) { cam.fov = fov; cam.near = near; cam.updateProjectionMatrix(); }
  }

  // ---------- messages, coaching, scoring ----------
  let sayT = 0, sayTxt = '';
  const say = (m, sec = 4) => { sayTxt = m; sayT = sec; };
  function hint(m, warn) { const h = $('hint'); if (h.textContent !== m) h.textContent = m; h.hidden = !m; h.classList.toggle('warn', !!warn); }
  const leeway = g => Math.max(350, g.h * .12, s.tas * s.tas * .016); // how far off the shuttle's path is still fine: a lot, while it is fast
  const time = v => `${Math.floor(v / 60)}:${(v % 60).toFixed(1).padStart(4, '0')}`;
  const climbDo = () => cfg.pull === 'down' ? how('pull the stick down', 'hold ↓', 'pull the stick down') : how('push the stick up', 'hold ↑', 'push the stick up');
  function coaching() {
    if (camp && !duel) {
      const q = Campaign.step(camp), g = q?.do === 'land' && fields.find(f => f.id === q.at && !f.twin); if (!q) return '';
      if (!(s.ground && !flown) && camp.since < 9) return q.say; if (s.ground && flown) return s.dial > 3 && !s.water ? how('Down. Throttle to zero and hold Brake.', 'Down. Throttle to zero (S) and hold Space.', `Down. Throttle to zero (${B('less')}) and hold ${B('brake')}.`) : '';
      if (g && g.c === World.chart) { const l = World.local(g, s.p[0], s.p[2]), d = Math.hypot(l.along, l.across) - g.len / 2, far = K().vref / 33; if (s.agl < 14 && d < 400) return `Throttle to zero, then gently ${climbDo()} to settle.`; if (d < 2600 * far && d > 300) return `${runway(g)}, heading ${face(g.hdg)}. Come in at about ${knots(K().vref)} knots.${folds() && !s.gearDown && !g.water ? ' Gear down.' : ''}${K().lift[2] && s.flap < 3 && d < 1800 * far ? ' Full flaps.' : ''}`; }
      if (flown || !s.ground) return camp.T < 25 && camp.i === 0 && s.agl < 45 ? 'Hold a gentle climb.' : '';
    }
    if (cfg.mode === 'circuit') {
      if (!flown) return s.ground && s.thr < .9 ? how('Slide the throttle all the way up.', 'Hold W for full throttle.', `Hold ${B('more')} for full throttle.`) : s.ias < K().vr ? `Hold the centreline. Lift off at ${knots(K().vr)} knots.` : `Now ${climbDo()} to lift off.`;
      if (lastTouch) return s.dial > 3 ? how('Down. Throttle to zero and hold Brake, or full throttle to go round again.', 'Down. Throttle to zero (S) and hold Space, or full throttle to go round again.', `Down. Throttle to zero (${B('less')}) and hold ${B('brake')}, or full throttle to go round again.`) : '';
      if (ringAt === 0) return 'Climb straight ahead through the red gate.';
      if (ringAt < 3) return `Follow the gates round. Ease the throttle to about ${K().level} as you level off.`;
      if (ringAt === 3) return `Throttle to about ${K().down}${K().lift[2] && s.flap < 1 ? ' and lower the first stage of flap' : ''}.`;
      if (ringAt < 6) return `Line up with the runway, slowing to ${knots(K().vref)} knots.${K().lift[2] && s.flap < 2 ? ' More flap now.' : ''}`;
      return s.agl < 14 ? `Throttle to zero, then gently ${climbDo()} to settle.` : K().lift[2] && s.flap < 3 ? 'Full flaps. Aim for the near end of the runway.' : 'Two white and two red lights beside the runway: right slope.';
    }
    const f = field(), thr = how('Slide the throttle all the way up.', 'Hold W for full throttle.', `Hold ${B('more')} for full throttle.`);
    if (cfg.mode === 'land') {
      const d = Math.hypot(s.p[0] - f.x, s.p[2] - f.z) - f.len / 2;
      if (lastTouch) return s.dial > 3 ? how('Down. Throttle to zero and hold Brake.', 'Down. Throttle to zero (S) and hold Space.', `Down. Throttle to zero (${B('less')}) and hold ${B('brake')}.`) : '';
      const far = K().vref / 33;
      if (d > 2450 * far) return `${runway(f)}: fly heading ${face(f.hdg)} until the numbers are ahead of you.`;
      if (d > 2150 * far) return `Aim for the near end of the runway. Keep about ${knots(K().vref)} knots with the throttle.`;
      if (d > 1300 * far) return `Four lights beside the runway: two white and two red is the right slope.${K().lift[2] && s.flap < 3 ? ' Lower full flaps now.' : ''}`;
      if (s.agl < 14 && d < 400) return `Throttle to zero, then gently ${climbDo()} to settle.`; return '';
    }
    if (cfg.mode === 'orbit') {
      const g = Entry.where(s, f), open = how('slide the airbrake up', 'hold W for more speed brake', `hold ${B('more')} for more speed brake`), shut = how('slide the airbrake down', 'hold S for less speed brake', `hold ${B('less')} for less speed brake`);
      if (lastTouch) return s.dial > 3 ? how('Down. Hold Brake until you stop.', 'Down. Hold Space until you stop.', `Down. Hold ${B('brake')} until you stop.`) : '';
      if (ap && t < 9) return 'Coming home from orbit, belly first. The computer is flying: move the stick whenever you want to take over.';
      if (ap && t < 19) return `${f.name} is beyond the horizon. No engines, so there is one chance to land.`;
      if (s.heat > .5 && t < 60 && t > 34) return 'The air is glowing: this is the hottest part.';
      if (ap) return '';
      if (g.over) return 'Past the runway. Pause and start again for another try.';
      if (s.agl < 45) return `Hold it level with small pulls and let it settle at about ${knots(K().vref)} knots.`;
      if (s.agl < 560) return `${s.gearDown ? '' : how('Gear down. ', 'Gear down (G). ', `Gear down (${B('gear')}). `)}Now ${climbDo()} smoothly until you are nearly level.`;
      const room = leeway(g); if (g.high > room) return `High: ${open} and steer for the ring.`; if (g.high < -room) return s.thr > .05 ? `Low: ${shut}.` : 'Low: keep the wings level and the nose down to save speed.';
      return g.D < 22000 ? `Dive at the ring, keeping about 300 knots with the speed brake. Level off at 1,500 feet.` : cfg.entry === 'final' && t < 9 || t < 9 ? 'Follow the rings. The airbrake lever holds your speed down.' : '';
    }
    if (duel) return duel.him <= 0 ? '' : t < 9 ? 'Chase the red marker. Aim the cross at the yellow ring and hold ' + how('Fire', 'Space', B('main')) + '.' : duel.range > 2500 ? 'Turn back towards the red marker.' : '';
    if (arena) return t < 8 ? `Aim the cross at the yellow ring and hold ${how('Fire', 'Space', B('main'))}. You cannot be hit for the first few seconds.` : !crew.length ? 'Nobody else is here yet. Pause to invite someone.' : '';
    if (race()) return ringAt === 0 && t < 12 ? cfg.mode === 'canyon' ? `${gorge().name}. Follow the river through the red rings. The clock starts at the first one, and a missed ring costs 5 seconds.` : 'Fly through the red ring. The clock starts there.' : '';
    if (cfg.start === 'air') return t < 7 ? `${how('Right thumb steers, left thumb sets power.', 'Arrow keys steer, W and S set power.', `The left stick steers, ${B('more')} and ${B('less')} set power.`)} Go anywhere.` : '';
    if (coach === 0 && s.agl > 45) { coach = 1; clock = t; }
    if (coach === 1) return t - clock < 9 ? `You are flying. Ease the throttle to about ${Math.round(K().air * 100)} and explore, or land at another airfield on the map.` : '';
    if (s.ground && s.thr < .9 && !flown && t < 7 && coach < 2) { const rev = Math.cos(s.hdg - f.hdg * Math.PI / 180) < 0; return `${f.name}, ${f.water ? 'water lane' : 'runway'} ${rev ? f.back : f.num}. Take off on heading ${face(f.hdg + (rev ? 180 : 0))}.`; }
    if (s.ground && s.thr < .9 && !flown) return thr;
    if (s.ground && !flown) return s.ias < K().vr ? `Keep straight. Lift off at ${knots(K().vr)} knots.` : `Now ${climbDo()} to lift off.`;
    return s.agl < 45 && !flown ? 'Hold a gentle climb.' : '';
  }
  const WHY = { shot: ['Shot down', 'When they get behind you, turn hard towards them. Get behind them to do real damage.'], collide: ['You collided', 'Turn away sooner when you meet head on.'], water: ['In the water', 'The sea came up faster than expected.'], ground: ['Hit the ground', 'Watch your height, and leave room to turn.'], object: ['Hit an obstacle', 'Buildings, towers and parked aircraft are solid.'], hard: ['Landing too hard', 'Aim to touch down below 500 feet per minute: raise the nose just before the wheels meet the runway.'] };

  let gearHorn = false, machWas = 0, highWas = false; const feet = m => (Math.round(m * 3.281 / 100) * 100).toLocaleString('en-US');
  function extras() { // vapour and the sound barrier
    const k = K();
    if (!s.crashed) { if (s.p[1] > k.ceil * .985 && !highWas) { highWas = true; say(`${feet(k.ceil)} feet: as high as this aircraft can climb. The air is too thin.`, 6); } else if (s.p[1] < k.ceil * .94) highWas = false; }
    if (glide() && !s.crashed) { // slowing back through the speed of sound, a shuttle is heard on the ground as two claps
      if (s.mach > 1.2) sonic = 1; else if (sonic && s.mach < .97) { sonic = 0; say('Slower than sound. They have just heard your double boom on the ground.', 4); Sound.burst(60, 1.2, 1); setTimeout(() => Sound.burst(60, 1.6, 1), 320); }
      if (s.heat > .3) Pad.buzz?.(s.heat * .12, 60);
    }
    if (k.snd !== 'jet' || s.crashed) return;
    if (s.mach >= 1 && machWas < 1) { say('Through the sound barrier', 2.5); Sound.burst(70, 1.6, 1); for (let i = 0; i < 40; i++) { const a = i / 40 * 6.283, w = Flight.rot(s.q, [Math.cos(a) * 5, Math.sin(a) * 4, 1]); Scene3.puff(s.p[0] + w[0], s.p[1] + w[1], s.p[2] + w[2], { spread: 1, vx: s.v[0] * .96, up: s.v[1] * .96, vz: s.v[2] * .96, size: 3, grow: 9, life: .6, a: .4, c: [1, 1, 1] }); } }
    machWas = s.mach;
    if (s.g > 3.6 && cfg.craft === 'f22') for (const x of [-6.6, 6.6, -2.5, 2.5]) { const w = Flight.rot(s.q, [x, .5, Math.abs(x) > 3 ? 3 : 1]); Scene3.puff(s.p[0] + w[0], s.p[1] + w[1], s.p[2] + w[2], { spread: .3, vx: s.v[0] * .25, up: s.v[1] * .25, vz: s.v[2] * .25, size: Math.abs(x) > 3 ? .5 : 1.8, grow: 2, life: .55, a: Math.min((s.g - 3.6) * .12, .35), c: [1, 1, 1] }); }
  }
  const boom = (p, v) => { for (let i = 0; i < 60; i++) Scene3.puff(...p, { spread: 13, vx: v[0] * .5, up: v[1] * .5 + Math.random() * 5, vz: v[2] * .5, size: 3, grow: 7, life: 1.2 + Math.random() * 2, a: .7, c: i % 3 ? [.2, .18, .17] : [1, .62, .2] }); };
  let smoke = 0;
  function fight(dt) {
    const F = duel, ev = Dogfight.step(F, s, inp.fire && !s.crashed, dt, { height }), foe = F.foe;
    if (ev.shot) Sound.burst(700, .09, .5); if (ev.foeShot) Sound.burst(420, .09, .22);
    if (ev.hit) { Sound.burst(2600, .08, .3); Scene3.puff(...ev.hit, { spread: 5, vx: foe.v[0], up: foe.v[1], vz: foe.v[2], size: 1.4, grow: 5, life: .35, a: .9, c: [1, .8, .4] }); }
    if (ev.hurt) { Pad.buzz(.6, 180); Sound.burst(240, .2, .9); say('You are being hit. Turn hard.', 1); }
    if (ev.won) { boom(foe.p, foe.v); Sound.burst(120, 1.3, .9); Sound.chime(660); say('Got them!', 3); }
    if (ev.lost && !s.crashed) { s.crashed = ev.lost; boom(s.p, s.v); }
    if ((smoke -= dt) < 0) { smoke = .05; for (const [hp, q] of [[F.him, foe], [F.me, s]]) if (hp < 50 && !q.crashed) Scene3.puff(...q.p, { spread: 1, size: 1.6, grow: 3, life: 1.5, a: .2 + (50 - hp) * .009, c: hp < 25 ? [.12, .11, .11] : [.5, .5, .5] }); }
    if (foe.crashed === 'ground' && !F.down) { F.down = true; boom(foe.p, [0, 0, 0]); Sound.burst(110, 1.4, .5); }
    if (F.him <= 0 && !s.crashed && F.fell > 3.2) {
      if (camp) { camp.T = F.time; camp.whole = F.me; won(); return true; }
      const v = Dogfight.points(F), key = own('dog.' + cfg.level), best = store.get(key, 0); if (v > best) store.set(key, v); Scores.record('dog', cfg.craft, v, cfg.level);
      card('You won', `<p class="big">${v}</p><dl><dt>Enemy pilot</dt><dd>${Dogfight.LEVELS[cfg.level].name} (up to ${Dogfight.LEVELS[cfg.level].worth * 1000})</dd><dt>Time</dt><dd>${time(F.time)}</dd><dt>Your plane</dt><dd>${Math.round(F.me)}% intact</dd><dt>Hits</dt><dd>${F.hits} of ${F.fired} shots</dd><dt>Your best</dt><dd>${Math.max(best, v)}</dd></dl>`, done()); return true;
    }
  }
  // ---------- campaign ----------
  function openCamp() {
    const done = log(), open = Campaign.opens(done), got = Object.values(done).reduce((a, b) => a + b, 0), rows = []; let last = '';
    Campaign.LIST.forEach((m, i) => {
      const shut = i >= open; if (m.craft !== last) { last = m.craft; rows.push(el('h3', { textContent: Craft[m.craft].name, className: shut ? 'shut' : '' }, ...shut ? [el('small', { textContent: 'Locked' })] : [])); }
      const b = el('button', { type: 'button', className: 'plain' + (i === open - 1 && !done[m.id] ? ' next' : ''), disabled: shut, onclick: () => briefing(m) }, el('span', { textContent: m.name }), el('small', { textContent: shut ? '' : done[m.id] ? starry(done[m.id]) : 'New' })); if (!shut) b.setAttribute('aria-label', `${m.name}, ${done[m.id] ? done[m.id] + ' of 3 stars' : 'not flown yet'}`); rows.push(b);
    });
    sheet('Campaign', [el('p', { textContent: got ? `${got} of ${Campaign.LIST.length * 3} stars. Each mission opens the next.` : 'Start in the trainer. Each mission opens the next, and new aircraft come with them.' }), el('div', { className: 'camp' }, ...rows)], [['Close', close]]); $('cBtns').firstChild.className = '';
    const n = $('cBody').querySelector('.next'); if (n) $('card').scrollTop = Math.max(0, n.offsetTop - 160);
  }
  function briefing(m) {
    const had = log()[m.id]; sheet(m.name, [el('p', { textContent: m.brief }), el('dl', {}, el('dt', { textContent: 'Aircraft' }), el('dd', { textContent: Craft[m.craft].name }), el('dt', { textContent: '★' }), el('dd', { textContent: 'Complete the mission' }), ...m.stars.flatMap(w => [el('dt', { textContent: '★' }), el('dd', { textContent: Campaign.wish(w) })]), ...had ? [el('dt', { textContent: 'Best' }), el('dd', { textContent: starry(had) })] : [])], [['Fly', () => launch(m)], ['All missions', openCamp]]);
  }
  function launch(m) {
    if (!ready) return; Sound.start(); if (!camp) kept = { ...cfg }; camp = Campaign.create(m);
    Object.assign(cfg, kept, { craft: m.craft, mode: m.duel ? 'dog' : 'mission', level: m.duel || cfg.level, field: m.field || 'maren', start: m.from === 'runway' ? 'ground' : 'air', look: m.look || 'day', wind: m.wind || 'calm', hands: m.hands || kept.hands });
    Scene3.setLook(cfg.look); again();
  }
  function won() {
    const m = camp.m, n = Campaign.stars(camp), done = log(), was = Campaign.hangar(done), first = !done[m.id]; done[m.id] = Math.max(n, done[m.id] || 0); store.set('campaign' + Scores.suffix(), done);
    const fresh = Campaign.hangar(done).find(c => !was.includes(c)), next = Campaign.LIST[Campaign.LIST.indexOf(m) + 1]; Sound.chime(660); setTimeout(() => Sound.chime(880), 160);
    card(next ? 'Mission complete' : 'Campaign complete', `<p class="big stars">${starry(n)}</p>${fresh ? `<p class="fresh">You have earned the ${Craft[fresh].name}!</p>` : !next && first ? '<p class="fresh">You have flown every aircraft and finished every mission. Well flown.</p>' : ''}<dl><dt>Time</dt><dd>${Campaign.clock(camp.T)}</dd>${camp.soft < 9999 ? `<dt>Touchdown</dt><dd>${camp.soft} ft/min</dd>` : ''}${m.duel ? `<dt>Your plane</dt><dd>${Math.round(camp.whole)}% intact</dd>` : ''}${m.stars.map(w => `<dt>${Campaign.met(w, camp) ? '★' : '☆'}</dt><dd>${Campaign.wish(w)}</dd>`).join('')}</dl>`,
      [...next ? [['Next mission', () => { toMenu(); briefing(next); }]] : [], ['Fly it again', again], ['Missions', () => { toMenu(); openCamp(); }]]);
  }
  const spotXZ = p => World.toChart(World.charts[World.chart], p); let fxT = 0;
  function mission(dt, before) {
    const g = Campaign.target(camp), xz = g && spotXZ(g.p), ev = Campaign.tick(camp, s, dt, { before, course, gate: K().gate, ground: xz ? height(...xz) : 0 }); ringAt = camp.ring;
    if (ev) {
      if (ev.ring) Sound.chime(520 + camp.ring * 25); else Sound.chime(620); if (ev.did) say(ev.did, 3);
      if (ev.drop) for (let i = 0; i < 60; i++) Scene3.puff(s.p[0], s.p[1] - 2, s.p[2], { spread: 6, vx: s.v[0] * (.5 + Math.random() * .4), up: -4, vz: s.v[2] * (.5 + Math.random() * .4), fall: 9, size: 3, grow: 4, life: 3, a: .7, c: [.82, .92, 1] });
      if (ev.photo) Sound.burst(2400, .06, .5); if (ev.done) { won(); return true; }
    }
    // Smoke where help is needed
    const i = camp.m.steps.findIndex((q, i) => i >= camp.i && q.fx); if (i >= 0 && (fxT -= dt) < 0) {
      fxT = .1; const [x, z] = spotXZ(camp.spots[i]), hot = camp.m.steps[i].fx === 'fire'; if (Math.hypot(x - s.p[0], z - s.p[2]) < 14000) { const y = Math.max(height(x, z), 0) + 2;
        if (hot) for (const flame of [false, true]) { const a = x + (Math.random() - .5) * 90, b = z + (Math.random() - .5) * 90, h = Math.max(height(a, b), 0) + 3; Scene3.puff(a, h, b, flame ? { spread: 2, up: 9, size: 18, grow: 4, life: 1.3, a: 1, c: [1, .45, .1] } : { spread: 4, up: 29, vx: 5, size: 22, grow: 13, life: 10, a: .75, c: Math.random() < .5 ? [.5, .46, .43] : [.3, .28, .27] }); }
        else Scene3.puff(x, y, z, { spread: 2, up: 15, vx: 5, size: 8, grow: 9, life: 9, a: .85, c: [1, .42, .08] }); }
    }
    return false;
  }
  // The marker to the mission's next place
  function missionStop() {
    const g = Campaign.target(camp); if (!g) return null; const c = World.course(World.here(s), g.p), a = c.hdg + World.north(s.p[0], s.p[2]), near = Math.min(c.d, 9000), [x, z] = c.d < 9000 ? spotXZ(g.p) : [s.p[0] + Math.sin(a) * near, s.p[2] - Math.cos(a) * near];
    return { x, z, y: c.d > 9000 ? s.p[1] : Math.max(height(x, z), 0) + 50, d: c.d, text: [g.n, far(c.d), eta(c.d)].filter(Boolean).join(', ') };
  }
  $('bCamp').onclick = openCamp;

  // The buttons after a scored flight
  const done = () => [['Fly it again', again], [Scores.me ? 'Compare scores' : 'Save my score', () => { const ev = race() ? runKey() : cfg.mode; toMenu(); Scores.me ? openScores(ev) : openPilot(() => openScores(ev)); }], ['Change flight', toMenu]];
  function rules(dt, before) {
    const f = field(); extras(); if (duel && fight(dt)) return;
    if (s.agl > 6) { flown = true; if (lastTouch && s.agl > 6) { lastTouch = null; } s.touch = null; }
    if (s.touch && flown && !s.touch.seen) {
      s.touch.seen = true; bounces++; Pad.buzz(clamp(-s.touch.vs / 4, .15, .9), 160); Sound.burst(1500, .35, .35); for (let i = 0; i < 14; i++) Scene3.puff(s.p[0], s.p[1] - K().h + .15, s.p[2], { spread: 1.5, size: .8, grow: 2.6, life: 1.3, a: .4, c: [.82, .8, .78] });
      const vs = Math.round(-s.touch.vs * 197); lastTouch ||= { ...s.touch }; say(`Touchdown at ${vs} ft/min${vs < 150 ? '. Beautiful.' : vs < 350 ? '. Good.' : '. Firm.'}`, 4);
    }
    if (s.crashed && !endT) {
      endT = t + 1.8; Pad.buzz(1, 500); Sound.burst(s.crashed === 'water' ? 500 : 160, 1.4, .9); const w = s.crashed === 'water';
      for (let i = 0; i < 70; i++) Scene3.puff(s.p[0], s.p[1], s.p[2], w ? { spread: 11, up: 12 + Math.random() * 14, fall: 14, size: 2, grow: 3, life: 2.4, a: .75, c: [.92, .97, 1] } : { spread: 8, up: 3 + Math.random() * 8, size: 2.5, grow: 5, life: 3.2, a: .5, c: i % 3 ? [.24, .22, .21] : [.6, .5, .4] });
    }
    if (s.crashed) { if (t > endT) { if (arena) { const by = Net.peers.get(arena.by); again(); return say(by ? `${by.n} shot you down. Back in the fight.` : 'Back in the fight.', 3); } const [a, b] = s.crashed === 'ground' && folds() && !s.keepUp && s.gear < .9 && s.vs > -8 && Math.abs(s.bank) < .3 ? ['Landed with the gear up', `Lower the landing gear before you touch down: ${how('tap the Gear button', 'press G', 'press ' + B('gear'))}. It takes two seconds.`] : WHY[s.crashed]; card(a, `<p>${b}</p>`, [['Try again', again], out()]); } return; }
    if (camp && !duel && mission(dt, before)) return;

    if (cfg.mode === 'circuit') {
      const l = World.local(f, s.p[0], s.p[2]);
      if (!flown && s.ground) { swerve = Math.max(swerve, Math.abs(l.across)); if (!World.onRunway(s.p[0], s.p[2])) leftTar = true; }
      if (ringAt < course.length && flown) {
        const g = course[ringAt], nx = Math.sin(g.ry), nz = Math.cos(g.ry), side = p => (p[0] - g.x) * nx + (p[2] - g.z) * nz, d = Math.hypot(s.p[0] - g.x, s.p[1] - g.y, s.p[2] - g.z);
        if (side(before) * side(s.p) <= 0 && d < 600 * K().loop) { // a gate you pass outside is lost, but the circuit goes on
          if (d < 45 * K().gate) { hits++; Sound.chime(520 + ringAt * 30); } else say('Missed that gate. Carry on to the next.', 2.5);
          ringAt++;
        }
      } else if (flown && !lastTouch && s.agl > 25 && l.along > f.len / 2 + 100) { // touch and go, or an overshoot
        ringAt = hits = bounces = 0; say('Going round again. Follow the gates.', 4);
      }
    }
    if (cfg.mode === 'orbit' && ringAt < course.length) {
      const g = course[ringAt], nx = Math.sin(g.ry), nz = Math.cos(g.ry), side = p => (p[0] - g.x) * nx + (p[2] - g.z) * nz;
      if (side(s.p) > 0) { if (Math.hypot(s.p[0] - g.x, s.p[1] - g.y, s.p[2] - g.z) < 45 * g.size * 1.25 + s.tas * dt * warp) { hits++; Sound.chime(520 + ringAt * 18); } ringAt++; }
    }
    if (race()) {
      const r = course[ringAt], nx = Math.sin(r.ry), nz = Math.cos(r.ry), side = p => (p[0] - r.x) * nx + (p[2] - r.z) * nz, a = side(before), b = side(s.p);
      const hit = a * b <= 0 && Math.hypot(s.p[0] - r.x, s.p[1] - r.y, s.p[2] - r.z) < 45 * K().gate;
      const missed = !hit && cfg.mode === 'canyon' && b > 90 && Math.hypot(s.p[0] - r.x, s.p[2] - r.z) < 900; // no room to turn back in a canyon: a missed ring costs time instead
      if (hit || missed) {
        if (!ringAt) clock = t; if (hit) Sound.chime(520 + ringAt * 22); else { clock -= 5; say('Missed a ring: 5 seconds added.', 2.5); } ringAt++;
        if (ringAt === course.length) {
          const v = t - clock, ev = runKey(), key = own(ev === 'rings' ? 'best' : 'best.' + ev), best = store.get(key, null), rec = !best || v < best; if (rec) store.set(key, v); Scores.record(ev, cfg.craft, v, '');
          return card(rec ? 'New best time' : 'Course complete', `<p class="big">${time(v)}</p><p>${rec ? (best ? `Your old best was ${time(best)}.` : 'That is the time to beat.') : `Your best is ${time(best)}.`}</p>`, done());
        }
      }
    }
    if (lastTouch && s.ground && s.ias < 1.6 + Math.hypot(...wind) && Math.hypot(s.v[0], s.v[2]) < 1.2) {
      const on = World.onRunway(s.p[0], s.p[2]) || (K().floats && s.water ? lastTouch.runway : null), l = World.local(on || f, lastTouch.x, lastTouch.z), vs = Math.abs(lastTouch.vs);
      if (cfg.mode === 'land' || cfg.mode === 'circuit' || cfg.mode === 'orbit') {
        if (on?.id !== f.id || !lastTouch.runway) return card('Off the runway', `<p>${f.water ? 'Down safely, but outside the buoys. Line up earlier and land between them.' : 'Down safely, but not on the tarmac. Line up earlier and keep the centreline under the nose.'}</p>`, [['Try again', again], ['Change flight', toMenu]]);
        const past = l.along + f.len / 2, land = landingScore(l, f);
        if (cfg.mode === 'circuit') {
          const up = leftTar ? 0 : Math.round(clamp(20 - Math.max(0, swerve - 1.5) * 2, 0, 20)), gates = hits * 5, down = Math.round(land / 2), all = up + gates + down, key = own('circuit.' + f.id), best = store.get(key, 0); if (all > best) store.set(key, all); Scores.record('circuit', cfg.craft, all, f.id);
          return card(all > 90 ? 'Superb circuit' : all > 70 ? 'Good circuit' : all > 45 ? 'Circuit complete' : 'Rough circuit', `<p class="big">${all}</p><dl><dt>Takeoff</dt><dd>${up} of 20, ${leftTar ? 'left the runway' : swerve.toFixed(1) + ' m off the centreline'}</dd><dt>Gates</dt><dd>${gates} of 30, ${hits} of 6 flown</dd><dt>Landing</dt><dd>${down} of 50, ${Math.round(vs * 197)} ft/min</dd><dt>Best here</dt><dd>${Math.max(best, all)} of 100</dd></dl>`, done());
        }
        const pts = Math.round(land), ev = cfg.mode, key = own(ev + '.' + f.id), best = store.get(key, 0); if (pts > best) store.set(key, pts); Scores.record(ev, cfg.craft, pts, f.id);
        return card(ev === 'orbit' && pts > 45 ? 'Welcome home' : pts > 90 ? 'Superb landing' : pts > 70 ? 'Good landing' : pts > 45 ? 'Safe landing' : 'Rough landing', `<p class="big">${pts}</p><dl><dt>Sink rate</dt><dd>${Math.round(vs * 197)} ft/min</dd><dt>Off the centreline</dt><dd>${Math.abs(l.across).toFixed(1)} m</dd><dt>Touchdown point</dt><dd>${Math.round(past)} m from the threshold (aim for ${spot()})</dd>${ev === 'orbit' ? `<dt>Touchdown speed</dt><dd>${Math.round(lastTouch.v * KT)} knots</dd><dt>Rings</dt><dd>${hits} of ${course.length}</dd>` : ''}${bounces > 1 ? `<dt>Bounces</dt><dd>${bounces - 1}</dd>` : ''}<dt>Best here</dt><dd>${Math.max(best, pts)} of 100</dd></dl>`, done());
      }
      if (camp) { const ev = Campaign.stopped(camp, on?.id, Math.round(vs * 197)); if (ev?.done) return won(); if (ev?.wrong) say(`This is not ${ev.wrong}. Take off again and follow the yellow marker.`, 8); }
      else if (on) say(`Welcome to ${on.name}.`, 6); lastTouch = null; flown = false; coach = 2;
    }
  }

  function overlay() {
    let m = coaching(), warn = false; if (ap?.over && s.vs > 1) m = 'Autopilot is climbing over high ground.'; else if (ap?.slow) m = 'Autopilot is slowing down to turn onto the waypoint.'; if (!s.ground && s.gearDown && folds() && s.vs > 1 && s.agl > 25 && s.agl < 300 && s.thr > .5) m = `Raise the landing gear: ${how('tap Gear', 'press G', 'press ' + B('gear'))}.`; if (sayT > 0) m = sayTxt;
    const up = gearWarning(); if (up) { m = `Landing gear is up. ${how('Tap Gear', 'Press G', 'Press ' + B('gear'))} to lower it.`; warn = true; if (!gearHorn) Sound.chime(300); } gearHorn = up;
    if (ap?.wall) { m = 'High ground ahead. Take over and turn away.'; warn = true; }
    if (s.stall) { m = 'Stall: lower the nose'; warn = true; } else if (!s.ground && s.vs < -9 && s.agl < Math.max(90, -s.vs * (glide() ? 4.5 : 5)) && !s.crashed) { m = 'Pull up'; warn = true; }
    hint(s.crashed ? '' : m, warn);
    const info = $('info'); info.hidden = !course.length && !Net.room; if (Net.room) { info.firstChild.textContent = arena ? `${Net.room.k} down, ${arena.lost} lost` : Net.room.code; info.lastChild.textContent = `${arena ? Net.room.code + ', ' : ''}${Net.peers.size + 1} ${Net.peers.size ? 'players' : 'player'}`; }
    if (cfg.mode === 'circuit') { info.firstChild.textContent = !flown ? 'Takeoff' : ringAt < 6 ? `Gate ${ringAt + 1}` : 'Landing'; info.lastChild.textContent = !flown ? `${runway(field())}, ${face(field().hdg)}` : `${hits} of 6 flown`; }
    if (cfg.mode === 'orbit') { const g = Entry.where(s, field()), room = leeway(g), ft = Math.round(Math.abs(g.high) * 3.281 / 500) * 500; info.hidden = !!lastTouch; info.firstChild.textContent = g.over ? 'Past the runway' : far(g.D) + ' to go'; info.lastChild.textContent = g.high > room ? `${ft.toLocaleString('en-US')} ft too much height` : g.high < -room ? `${ft.toLocaleString('en-US')} ft too low` : 'Height and speed right'; }
    if (camp && !duel && Campaign.step(camp)) { const q = Campaign.step(camp); info.hidden = false; info.firstChild.textContent = Campaign.label(q); info.lastChild.textContent = Campaign.clock(camp.T) + (q.do === 'rings' ? `, ring ${camp.ring + 1} of ${course.length}` : q.do === 'scoop' ? `, tanks ${Math.round(camp.wet / q.secs * 100)}%` : ''); } info.classList.toggle('task', !!camp);
    if (race()) { info.firstChild.textContent = time(ringAt ? t - clock : 0); info.lastChild.textContent = `Ring ${Math.min(ringAt + 1, course.length)} of ${course.length}`; }
    const mate = arena?.target, foe = mate ? { x: mate.p[0], y: mate.p[1], z: mate.p[2] } : duel && duel.him > 0 ? { x: duel.foe.p[0], y: duel.foe.p[1], z: duel.foe.p[2] } : null, f = field(), aim = foe || (course[ringAt] || (cfg.mode === 'land' || cfg.mode === 'circuit' || cfg.mode === 'orbit' && f.c === World.chart) && !lastTouch ? course[ringAt] || { x: f.x - f.dx * (f.len / 2 - spot()), y: f.elev, z: f.z - f.dz * (f.len / 2 - spot()) } : null), wp = aim ? null : camp ? missionStop() : nextStop(), th = aim || wp;
    const mk = $('marker'); mk.hidden = !th || !!s.crashed;
    if (th && !mk.hidden) {
      const v = new THREE.Vector3(th.x, th.y, th.z), d = wp ? wp.d : v.distanceTo(cam.position), w = $('view').clientWidth, h = $('view').clientHeight; Scene3.bend(v, cam.position).applyMatrix4(cam.matrixWorldInverse); const behind = v.z > 0; v.applyMatrix4(cam.projectionMatrix);
      let x = v.x * (behind ? -1 : 1), y = v.y * (behind ? -1 : 1); const off = behind || Math.abs(x) > .88 || Math.abs(y) > .8; let rot = 0;
      if (off) { const k = Math.max(Math.abs(x) / (touch ? w < h * 1.05 ? .3 : .62 : .82), Math.abs(y) / .5, 1e-4); rot = Math.atan2(x * w, y * h) - Math.PI / 4; x /= k; y /= k; }
      mk.classList.toggle('off', off); mk.style.transform = `translate(${(x + 1) / 2 * w}px,${(1 - y) / 2 * h}px)`; mk.firstChild.style.transform = off ? `rotate(${rot}rad)` : ''; mk.firstChild.style.display = !off && d < 500 && !foe ? 'none' : '';
      mk.lastChild.textContent = wp ? wp.text : d < 500 && !off && !foe ? '' : `${mate ? mate.n : foe ? 'Enemy' : race() || camp || cfg.mode === 'orbit' ? 'Ring ' + (ringAt + 1) : course[ringAt] ? 'Gate ' + (ringAt + 1) : runway(f)}  ${(d / 1000).toFixed(1)} km`;
    }
    mk.classList.toggle('foe', !!foe); mk.classList.toggle('stop', !!wp); $('hp').hidden = !duel && !arena; $('hp').classList.toggle('solo', !!arena); tags($('view').clientWidth, $('view').clientHeight);
    if (arena) $('hp').querySelector('i').style.transform = `scaleX(${arena.hp / 100})`;
    if (duel || arena?.target) {
      if (duel) { const bars = $('hp').querySelectorAll('i'); bars[0].style.transform = `scaleX(${duel.me / 100})`; bars[1].style.transform = `scaleX(${duel.him / 100})`; }
      const w = $('view').clientWidth, h = $('view').clientHeight, live = !!foe && !s.crashed && camMode !== 2, g = foe && (arena ? arena.aim : Dogfight.lead(s, duel.foe)), reach = arena ? arena.aim.d : duel.range, far = foe ? Math.max(reach || 600, 250) : 600;
      const put = (el, dir, show) => { const v = V(s.p).addScaledVector(V(dir), far).applyMatrix4(cam.matrixWorldInverse), ok = show && v.z < 0; v.applyMatrix4(cam.projectionMatrix); el.hidden = !ok || Math.abs(v.x) > 1 || Math.abs(v.y) > 1; el.style.transform = `translate(${(v.x + 1) / 2 * w}px,${(1 - v.y) / 2 * h}px)`; };
      put($('sight'), Dogfight.nose(s), live); put($('pip'), g ? g.dir : [0, 0, -1], live && reach < 1300); $('sight').classList.toggle('on', !!(arena || duel).guide);
    } else $('sight').hidden = $('pip').hidden = true;
    Scene3.rings.forEach((r, i) => { r.visible = i >= ringAt && i < ringAt + 4; r.material.color.set(i === ringAt ? '#ff3a22' : '#ffffff'); });
    Hud.map(s, mapGoal(th), course, ringAt, crew.filter(p => !p.crashed).map(p => ({ x: p.p[0], z: p.p[2], foe: !!arena }))); Hud.gauges(s, K().dial);
  }

  // ---------- main loop ----------
  const env = { height, runway: World.onRunway, hit: World.hit, wind: [0, 0, 0], assist: true }; let last = 0, slow = 0, frames = 0, easy = 0, patience = 5;
  function advance(dt) {
    t += dt; sayT -= dt;
    if (state === 'menu') { Object.assign(inp, { x: clamp(Math.atan(s.ias ** 2 / 8800) / K().hand.bank, 0, 1), y: 0, r: 0, steer: 0, brake: 0 }); env.assist = true; } else { readInput(dt); env.assist = cfg.hands === 'assist'; if (ap && state === 'fly' || ap && Net.room) autofly(dt); }
    const gust = cfg.wind === 'breeze' && state !== 'menu' ? Math.min(s.agl / 30, 1) : 0, n = k => World.noise(t * .55, k) * 1.6 * gust;
    env.wind = [wind[0] + n(3.3), n(7.7) * .9, wind[2] + n(11.1)];
    const before = s.p.slice(); const pass = dt * (ap?.shuttle && state === 'fly' ? warp : 1); acc += pass; Scene3.turn(pass); while (acc >= 1 / 240) { Flight.step(s, inp, 1 / 240, env); acc -= 1 / 240; }
    if (state === 'menu' && glide()) { s.p[1] = 330; s.hold = s.v[1] = 0; const k = 125 / Math.hypot(s.v[0], s.v[2]); s.v[0] *= k; s.v[2] *= k; } // no engine to keep it up behind the menu
    if (state !== 'menu') { const to = World.settle(s.p[0], s.p[2]); if (to !== World.chart) moveChart(to, before); }
    if (Net.room) company(dt); else if (crew.length) crew = [];
    if (state === 'fly') rules(dt, before);
  }
  // Cross to another flat chart of the globe: everything that has a position goes along, and nothing should be seen to move
  function moveChart(to, before) {
    const from = World.chart, go = o => World.carry(o, from, to), pt = v => { const o = { p: [v.x, v.y, v.z] }; go(o); v.x = o.p[0]; v.z = o.p[2]; };
    const was = [...s.p], turn = go(s); s.line += turn; s.hdg += turn; before.splice(0, 3, ...go2(before)); if (camQ) camQ.premultiply(new THREE.Quaternion().setFromAxisAngle(Y, -turn)); if (flyby) pt(flyby); pt(cam.position);
    World.spin(wind, turn); for (const g of course) { pt(g); g.ry -= turn; } Scene3.rings.forEach((r, i) => { r.position.set(course[i].x, course[i].y, course[i].z); r.rotation.y = course[i].ry; });
    if (duel) { go(duel.foe); duel.line += turn; duel.shots.length = 0; } if (arena) arena.shots.length = 0; for (const p of Net.peers.values()) for (const b of p.buf) go(b); if (lastTouch) lastTouch = null;
    World.use(to); Scene3.rebase(from, to); function go2(p) { const o = { p: p.slice() }; go(o); return o.p; }
  }
  // ---------- waypoints ----------
  // Stops you placed on the globe, in order, kept between visits: { p: direction from the planet's centre, n: name }
  let route = store.get('route', []).filter(w => Array.isArray(w?.p) && w.p.length === 3 && w.p.every(Number.isFinite)).slice(0, 20).map(w => ({ p: w.p, n: String(w.n).slice(0, 40) })), stopAt = null, headTo = -1;
  // The world map. Flying alone it holds the flight; in a room the others carry on, and so do you.
  const heading = o => { const f = new THREE.Vector3(0, 0, -1).applyQuaternion(new THREE.Quaternion(...o.q)); return Math.atan2(f.x, -f.z) - World.north(o.p[0], o.p[2]); };
  function openMap() {
    if (state !== 'fly') return; held.clear(); inFlight.clear();
    Atlas.show({ me: () => ({ p: World.here(s), a: heading(s) }), others: () => crew.filter(c => !c.crashed).map(c => ({ p: World.here(c), a: heading(c), n: c.n })), route, changed: () => { saveRoute(); }, closed: () => { last = performance.now(); } });
  }
  function pickField() {
    const c = Craft[cfg.craft], can = f => f.water ? !!c.floats : f.len >= (c.run || 0), close = () => $('mMap').focus({ preventScroll: true });
    Atlas.show({ route: [], pick: can, at: World.place(fields.find(f => f.id === cfg.field)), why: f => f.water ? `${f.name} is on water. Choose a seaplane for that.` : `The runway at ${f.name} is too short for this aircraft.`, chosen: f => { $('field').value = f.id; $('field').dispatchEvent(new Event('change', { bubbles: true })); Atlas.close(); }, closed: close });
  }
  $('map').onclick = openMap; $('mMap').onclick = pickField;
  const saveRoute = () => store.set('route', route), far = d => d < 950 ? Math.round(d / 50) * 50 + ' m' : d < 9950 ? (d / 1000).toFixed(1) + ' km' : Math.round(d / 1000) + ' km';
  const eta = d => { const v = Math.hypot(s.v[0], s.v[2]); if (v < 20) return ''; const m = d / v / 60; return m < 1 ? 'under 1 min' : m < 90 ? Math.round(m) + ' min' : (m / 60).toFixed(1) + ' h'; };
  function nextStop() {
    if (!route.length || cfg.mode !== 'free' && cfg.mode !== 'multi' || armed()) return null; const w = route[0], me = World.here(s), g = World.course(me, w.p);
    if (g.d < Math.max(700, s.tas * 6) && !s.ground) { route.shift(); saveRoute(); Sound.chime(620); say(`Reached ${w.n}.${route.length ? ` Next: ${route[0].n}.` : ''}`, 5); return nextStop(); }
    const a = g.hdg + World.north(s.p[0], s.p[2]), near = Math.min(g.d, 9000), x = s.p[0] + Math.sin(a) * near, z = s.p[2] - Math.cos(a) * near;
    return { x, z, y: g.d > 9000 ? s.p[1] : Math.max(height(x, z), 0) + 60, d: g.d, text: [w.n, far(g.d), eta(g.d)].filter(Boolean).join(', ') };
  }
  const mapGoal = th => th;
  function draw(dt) { camera(dt); Scene3.others(crew, dt); if (arena) Scene3.tracers(arena.shots, cam.position); if (duel) { Scene3.poseFoe(duel.foe, dt); Scene3.tracers(duel.shots, cam.position); } Scene3.update(s, cam, dt, wind, camMode === 1 && state !== 'menu' && !s.crashed, cfg.hud === 'on' ? { text: ap ? 'AUTOPILOT' : '', tall: cam.aspect < 1 } : null); renderer.render(Scene3.scene, cam); Cockpit.place(cam, $('view').clientWidth, $('view').clientHeight); }
  function frame(now) {
    requestAnimationFrame(frame); const raw = (now - last) / 1000, dt = clamp(raw, 0, .1); last = now; padStep(dt); stayAwake();
    if (Atlas.open) { Atlas.draw(); if (state === 'fly' && Net.room) advance(dt); return Sound.tick(state === 'fly' && !!Net.room); }
    if (state !== 'card' || Net.room) { advance(dt); if (state === 'fly') overlay(); } draw(state === 'card' && !Net.room ? 0 : dt); Sound.tick(state === 'fly');
    if (raw < .2) { slow += raw; if (++frames === 50) { const each = slow / 50; frames = slow = 0; // trade sharpness for a steady frame rate, and take it back when there is time to spare
      if (each > .024 && scale > .62) { if (easy < 0) patience = Math.min(patience * 2, 40); easy = 0; scale *= .87; layout(); } else if (each < .0185 && scale < 1) { if (++easy >= patience) { easy = -6; scale = Math.min(1, scale / .87); layout(); } } else if (easy > 0) easy = 0; else if (easy < 0) easy++; } }
  }

  function boot(old) {
    try { renderer = Scene3.init($('gl'), touch); } catch (e) { console.error(e); $('fly').textContent = '3D graphics are not available'; $('lead').textContent = 'This browser could not start WebGL. Try another browser, or turn on hardware acceleration.'; return; }
    ready = true; if (old?.cfg) Object.assign(cfg, old.cfg); for (const [k] of OPTS) { const e = $(k + '-' + cfg[k]); if (e && k !== 'field') e.checked = true; } Scene3.setLook(cfg.look); showOpts(); begin(true); layout();
    if (old?.s?.craft && old.state === 'fly' && cfg.mode !== 'dog' && cfg.mode !== 'multi') { begin(); World.use(old.chart || 0); s = old.s; Scene3.arrive(s.p); ({ ringAt, clock, t, flown } = old); hits = old.hits || 0; swerve = old.swerve || 0; leftTar = !!old.leftTar; setThr(s.thr); flapLabel(); setState('fly'); pause(); }
    $('fly').disabled = false; $('fly').textContent = 'Fly'; arrived(); last = performance.now(); requestAnimationFrame(frame);
    window.claude?.hot?.snapshot?.(() => ({ cfg: camp ? kept : cfg, s, state: camp ? 'menu' : state === 'card' && !s.crashed && $('cTitle').textContent === 'Paused' ? 'fly' : state, ringAt, clock, t, flown, hits, swerve, leftTar, chart: World.chart }));
  }
  // Say what went wrong on screen, since most players cannot open a console
  addEventListener('error', e => { if (e.message && e.message !== 'Script error.') { $('hint').hidden = false; $('lead').textContent = $('hint').textContent = 'Something broke: ' + e.message + ' (' + String(e.filename).split('/').pop().slice(0, 30) + ':' + e.lineno + ', ' + cfg.craft + ')'; } });
  const start = d => boot(d ?? {});
  layout(); window.simTest = { get ringAt() { return ringAt; }, get course() { return course; }, advance, draw, overlay, render: () => renderer.render(Scene3.scene, cam), get gl() { return renderer; }, get camMode() { return camMode; }, padStep, get looking() { return look; }, get inp() { return inp; }, get ap() { return ap; }, get state() { return state; }, get cfg() { return cfg; }, get camp() { return camp; }, launch: id => launch(Campaign.LIST.find(m => m.id === id)), get s() { return s; }, get duel() { return duel; }, get arena() { return arena; }, get crew() { return crew; }, get cam() { return cam; }, look: (y, p) => { look.yaw = y; look.pitch = p; } };
  setTimeout(() => window.claude?.hot?.ready ? window.claude.hot.ready(start) : start(window.claude?.hot?.data), 30);
}
