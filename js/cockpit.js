// What the pilot sees inside: window frames, glareshield and working instruments. Built round the pilot's eyes, in metres.
const Cockpit = (() => {
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }, T = THREE, F = '"Saira Semi Condensed",Arial,sans-serif';
  const std = ({ roughness, ...o }) => new T.MeshLambertMaterial(o);
  // A fine leathery grain, so large plain parts do not look like flat colour
  let grainT; function grain() { if (grainT) return grainT; const c = canvas(128, 128), g = c.getContext('2d'), im = g.createImageData(128, 128); let q = 7; for (let i = 0; i < 16384; i++) { q = q * 16807 % 2147483647; const v = 226 + q % 29; im.data.set([v, v, v, 255], i * 4); } g.putImageData(im, 0, 0); grainT = new T.CanvasTexture(c); grainT.wrapS = grainT.wrapT = T.RepeatWrapping; grainT.repeat.set(9, 9); grainT.colorSpace = T.SRGBColorSpace; return grainT; }
  const rounded = (P, r, S = new T.Path()) => { P.forEach((p, i) => { const a = P[(i + P.length - 1) % P.length], b = P[(i + 1) % P.length], to = q => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]), k = Math.min(r / l, .45); return [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k]; }, s = to(a), e = to(b); i ? S.lineTo(...s) : S.moveTo(...s); S.quadraticCurveTo(...p, ...e); }); S.closePath(); return S; };

  // ---------- instruments ----------
  function dial(g, x, y, r, title, frac, text, marks) {
    g.save(); g.translate(x, y); g.fillStyle = '#54595b'; g.beginPath(); g.arc(0, 0, r * 1.08, 0, 7); g.fill(); g.fillStyle = '#0a0c0d'; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill(); g.strokeStyle = '#eef2f0'; g.lineWidth = r * .035;
    for (let i = 0; i <= marks; i++) { const a = -2.4 + 4.8 * i / marks, c = Math.sin(a), s = -Math.cos(a), k = i % 2 ? .84 : .76; g.beginPath(); g.moveTo(c * r * .93, s * r * .93); g.lineTo(c * r * k, s * r * k); g.stroke(); }
    g.fillStyle = '#cfd6d6'; g.textAlign = 'center'; g.font = `600 ${r * .22}px ${F}`; g.fillText(title, 0, -r * .28); g.font = `700 ${r * .3}px ${F}`; g.fillStyle = '#fff'; g.fillText(text, 0, r * .62);
    g.rotate(-2.4 + 4.8 * Math.min(Math.max(frac, 0), 1)); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(-r * .05, r * .16); g.lineTo(0, -r * .84); g.lineTo(r * .05, r * .16); g.fill(); g.restore();
  }
  function horizon(g, x, y, w, h, s, round) {
    g.save(); g.beginPath(); round ? g.arc(x, y, w / 2, 0, 7) : g.roundRect(x - w / 2, y - h / 2, w, h, 6); g.clip(); g.translate(x, y); g.save(); g.rotate(-s.bank); const k = h / .9; g.translate(0, s.pitch * k); g.fillStyle = '#2f86cf'; g.fillRect(-w * 2, -h * 4, w * 4, h * 4); g.fillStyle = '#7d4d28'; g.fillRect(-w * 2, 0, w * 4, h * 4); g.strokeStyle = g.fillStyle = '#fff'; g.lineWidth = h * .014; g.beginPath(); g.moveTo(-w * 2, 0); g.lineTo(w * 2, 0);
    for (let d = -40; d <= 40; d += 5) if (d) { const l = w * (d % 10 ? .06 : .13), Y = -d / 57.3 * k; g.moveTo(-l, Y); g.lineTo(l, Y); } g.stroke(); g.restore();
    g.strokeStyle = '#ffd23e'; g.lineWidth = h * .03; g.beginPath(); g.moveTo(-w * .3, 0); g.lineTo(-w * .12, 0); g.lineTo(-w * .12, h * .04); g.moveTo(w * .3, 0); g.lineTo(w * .12, 0); g.lineTo(w * .12, h * .04); g.stroke(); g.restore();
  }
  function box(g, x, y, w, h, t, size) { g.fillStyle = '#05080a'; g.strokeStyle = '#dfe6e6'; g.lineWidth = 2; g.fillRect(x - w / 2, y - h / 2, w, h); g.strokeRect(x - w / 2, y - h / 2, w, h); g.fillStyle = '#7dffb0'; g.font = `700 ${size}px ${F}`; g.textAlign = 'center'; g.fillText(t, x, y + size * .36); }
  const true_ = s => { const d = (s.hdg - World.north(s.p[0], s.p[2])) * 57.2958; return ((d % 360) + 360) % 360; };
  function rose(g, x, y, r, s) { const h = true_(s); g.save(); g.translate(x, y); g.fillStyle = '#05080a'; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill(); g.strokeStyle = g.fillStyle = '#e8eeee'; g.lineWidth = 2; g.textAlign = 'center'; g.font = `700 ${r * .24}px ${F}`; for (let i = 0; i < 36; i++) { g.save(); g.rotate((i * 10 - h) / 57.2958); g.beginPath(); g.moveTo(0, -r * .96); g.lineTo(0, -r * (i % 3 ? .88 : .82)); g.stroke(); if (i % 9 === 0) g.fillText('NESW'[i / 9], 0, -r * .55); g.restore(); } g.fillStyle = '#ffd23e'; g.beginPath(); g.moveTo(0, -r * .3); g.lineTo(r * .18, r * .24); g.lineTo(-r * .18, r * .24); g.fill(); g.restore(); }
  function draw(g, W, H, s, K, glass) {
    const kt = s.dial * 1.944, ft = s.p[1] * 3.281, vs = s.vs * 196.85, alt = String(Math.max(Math.round(ft / 20) * 20, 0)), hd = String(Math.round(true_(s)) % 360 || 360).padStart(3, '0');
    g.fillStyle = glass ? '#171b1e' : '#1d2123'; g.fillRect(0, 0, W, H);
    if (!glass) { const r = H * .4, y = H / 2, x = i => W * (.1 + i * .2); dial(g, x(0), y, r, 'KNOTS', kt / K.dial.max, String(Math.round(kt)), 14); g.fillStyle = '#54595b'; g.beginPath(); g.arc(x(1), y, r * 1.08, 0, 7); g.fill(); horizon(g, x(1), y, r * 2, r * 2, s, true); dial(g, x(2), y, r, 'FEET', ft % 1000 / 1000, alt, 10); g.fillStyle = '#54595b'; g.beginPath(); g.arc(x(3), y, r * 1.08, 0, 7); g.fill(); rose(g, x(3), y, r, s); dial(g, x(4), y, r, 'CLIMB', .5 + s.vs * .1969 / 4, String(Math.round(s.vs * 196.9 / 50) * 50), 8); return; }
    const scr = (x, w) => { g.fillStyle = '#05080a'; g.beginPath(); g.roundRect(x, H * .06, w, H * .88, 8); g.fill(); g.strokeStyle = '#3a4146'; g.lineWidth = 4; g.stroke(); };
    const w = W * .31; scr(W * .015, w); scr(W * .345, w); scr(W * .675, w); const c = W * .015 + w / 2, y = H * .48; horizon(g, c, y, w * .56, H * .62, s); box(g, W * .015 + w * .12, y, w * .2, H * .15, String(Math.round(kt)), H * .11); box(g, W * .015 + w * .88, y, w * .21, H * .15, alt, H * .1); g.fillStyle = '#e8eeee'; g.textAlign = 'center'; g.font = `700 ${H * .1}px ${F}`; g.fillText(hd + '°', c, H * .9);
    const n = K.engines || 2, m = W * .345; for (let i = 0; i < n; i++) { const X = m + w * (i + .5) / n, R = Math.min(w / n * .4, H * .2); g.lineWidth = R * .22; g.strokeStyle = '#2b3236'; g.beginPath(); g.arc(X, H * .34, R, 2.4, 6.9); g.stroke(); g.strokeStyle = s.rpm > .95 ? '#ffb03e' : '#7dffb0'; g.beginPath(); g.arc(X, H * .34, R, 2.4, 2.4 + 4.5 * Math.max(s.rpm, .02)); g.stroke(); g.fillStyle = '#fff'; g.font = `700 ${R * .62}px ${F}`; g.fillText(Math.round(s.rpm * 100), X, H * .34 + R * .2); }
    g.font = `600 ${H * .095}px ${F}`; g.textAlign = 'left'; g.fillStyle = '#b9c4c6'; g.fillText('FLAPS', m + w * .06, H * .7); g.fillText('CLIMB', m + w * .06, H * .86); if (K.vGear || K.floats) g.fillText('GEAR', m + w * .56, H * .7); g.textAlign = 'right'; g.fillStyle = '#fff'; g.fillText(Math.round(s.flapPos * 10) + '°', m + w * .5, H * .7); g.fillText(Math.round(vs / 50) * 50, m + w * .5, H * .86); if (K.vGear || K.floats) { g.fillStyle = s.gear > .95 ? '#7dffb0' : s.gear < .05 ? '#8d989b' : '#ffb03e'; g.fillText(s.gear > .95 ? 'DOWN' : s.gear < .05 ? 'UP' : '···', m + w * .96, H * .7); }
    rose(g, W * .675 + w / 2, H * .5, H * .39, s);
  }

  // ---------- head-up display ----------
  // Drawn on a pane of glass in front of the eyes. Everything on it lines up with the world outside: the horizon line lies on the real horizon and the little aircraft marks the spot it is flying towards.
  const HUD = { w: .6, h: .44, d: .8, W: 768, H: 563 };
  // The picture is a canvas of its own laid over the 3D view, at the screen's full sharpness however finely the world is being drawn.
  let sheet, ink, fine = 1, shown = null;
  // Lay it exactly where the glass is, as seen by the camera. w, h: the size of the view
  function place(cam, w, h) {
    sheet ||= document.getElementById('glass'); if (!sheet) return; const on = !!shown; if (sheet.hidden === on) sheet.hidden = !on; if (!on) return;
    const want = Math.min(3, Math.max(1, Math.ceil(h * (devicePixelRatio || 1) / (2 * Math.tan(cam.fov / 114.5916)) * HUD.w / HUD.d / HUD.W * 4) / 4));
    if (!ink || want !== fine) { fine = want; sheet.width = HUD.W * fine; sheet.height = HUD.H * fine; ink = sheet.getContext('2d'); shown.fresh = true; }
    const m = new T.Matrix4().makeTranslation(w / 2, h / 2, 0).multiply(new T.Matrix4().makeScale(w / 2, -h / 2, 1)).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse).multiply(shown.at.matrixWorld)
      .multiply(new T.Matrix4().makeScale(HUD.w / HUD.W, -HUD.h / HUD.H, 1)).multiply(new T.Matrix4().makeTranslation(-HUD.W / 2, -HUD.H / 2, 0)), e = m.elements, k = Math.abs(e[15]) || 1;
    e[2] = e[6] = e[8] = e[9] = e[11] = e[14] = 0; e[10] = k; sheet.style.transform = `matrix3d(${e.map(v => +(v / k).toFixed(7)).join()})`; // flat: only where each point falls on the screen
    if (shown.fresh) { shown.fresh = false; ink.setTransform(fine, 0, 0, fine, 0, 0); drawHud(ink, shown.s, shown.K, shown.info); }
    shown = null; // the cockpit asks again every frame it is in view
  }
  function drawHud(g, s, K, info) {
    const { W, H } = HUD, k = HUD.d * W / HUD.w, cx = W / 2, cy = H / 2, G = '#6dff9a', D = 57.2958, E = W - (info.tall ? 100 : 0); g.clearRect(0, 0, W, H); g.lineCap = 'round'; g.lineJoin = 'round';
    const line = (w, fn) => { g.beginPath(); fn(); g.strokeStyle = 'rgba(0,24,10,.5)'; g.lineWidth = w + 2.4; g.stroke(); g.strokeStyle = G; g.lineWidth = w; g.stroke(); };
    const words = (t, x, y, size, al = 'center', c = G) => { g.font = `700 ${size}px ${F}`; g.textAlign = al; g.strokeStyle = 'rgba(0,24,10,.6)'; g.lineWidth = 5; g.strokeText(t, x, y); g.fillStyle = c; g.fillText(t, x, y); };
    // Pitch ladder, turned with the bank and kept clear of the numbers at the sides
    g.save(); g.beginPath(); g.rect(150, 78, W - 300, H - 150); g.clip(); g.translate(cx, cy); g.rotate(-s.bank);
    const at = d => -k * Math.tan((d / D) - s.pitch), near = Math.round(s.pitch * D / 5) * 5;
    for (let d = near - 20; d <= near + 20; d += 5) { if (d < -90 || d > 90 || Math.abs(d / D - s.pitch) > .5) continue; const y = at(d); if (!d) { line(3, () => { g.moveTo(-420, y); g.lineTo(-46, y); g.moveTo(46, y); g.lineTo(420, y); }); continue; } const t = d > 0 ? 12 : -12; g.setLineDash(d < 0 ? [15, 11] : []); line(2.5, () => { for (const q of [-1, 1]) { g.moveTo(q * 48, y); g.lineTo(q * 128, y); } }); g.setLineDash([]); line(2.5, () => { for (const q of [-1, 1]) { g.moveTo(q * 128, y); g.lineTo(q * 128, y + t); } }); words(Math.abs(d), -152, y + 9, 25); words(Math.abs(d), 152, y + 9, 25); }
    g.restore();
    // Where the aircraft is really going, and where its nose points
    if (s.tas > 12) { const x = Math.max(170, Math.min(W - 170, cx + k * Math.tan(s.beta || 0))), y = Math.max(92, Math.min(H - 84, cy + k * Math.tan(s.alpha || 0))); line(3, () => { g.moveTo(x + 11, y); g.arc(x, y, 11, 0, 6.29); g.moveTo(x - 11, y); g.lineTo(x - 32, y); g.moveTo(x + 11, y); g.lineTo(x + 32, y); g.moveTo(x, y - 11); g.lineTo(x, y - 23); }); }
    line(3, () => { g.moveTo(cx - 26, cy); g.lineTo(cx - 13, cy + 11); g.lineTo(cx, cy); g.lineTo(cx + 13, cy + 11); g.lineTo(cx + 26, cy); });
    // Heading tape along the top
    const h = true_(s); g.save(); g.beginPath(); g.rect(cx - 190, 0, 380, 84); g.clip(); for (let a = Math.floor(h / 5) * 5 - 25; a <= h + 30; a += 5) { const x = cx + (a - h) * 8, n = (a + 720) % 360; line(2.5, () => { g.moveTo(x, 62); g.lineTo(x, a % 10 ? 54 : 48); }); if (a % 10 === 0) words(n % 90 ? String(n / 10).padStart(2, '0') : 'NESW'[n / 90], x, 40, 26); } g.restore(); line(3, () => { g.moveTo(cx - 9, 80); g.lineTo(cx, 67); g.lineTo(cx + 9, 80); });
    // Speed on the left, height on the right
    const cell = (x, w, t) => { line(2.5, () => g.rect(x, cy - 25, w, 50)); words(t, x + w - 9, cy + 13, 37, 'right'); };
    const ft = s.p[1] * 3.281; cell(18, 104, Math.round(s.dial * 1.944)); cell(E - 142, 124, Math.max(0, ft > 9999 ? Math.round(ft / 100) * 100 : Math.round(ft / 10) * 10)); words('KNOTS', 70, cy - 36, 21); words('FEET', E - 80, cy - 36, 21);
    const vs = Math.round(s.vs * 196.85 / 50) * 50; words(`${vs > 0 ? '+' : ''}${vs}`, E - 24, cy + 62, 28, 'right'); words('climb', E - 24, cy + 86, 19, 'right');
    words(`G ${s.g.toFixed(1)}`, 24, cy + 62, 28, 'left'); if (K.jet) words(`M ${(s.mach || 0).toFixed(2)}`, 24, cy + 94, 28, 'left');
    words(`${K.glider ? 'BRAKE' : 'PWR'} ${Math.round((K.glider ? s.air : s.rpm) * 100)}`, 24, H - 50, 26, 'left'); if (K.vGear) words(s.gear > .95 ? 'GEAR DOWN' : s.gear < .05 ? 'GEAR UP' : 'GEAR · · ·', W - 24, H - 50, 26, 'right'); if (s.flapPos > .05) words(`FLAPS ${Math.round(s.flapPos * 10)}°`, cx, H - 50, 26);
    if (s.stall) words('STALL', cx, H - 112, 46, 'center', '#ff6a4a'); else if (info.text) words(info.text, cx, H - 84, 26);
  }

  // ---------- the cabin ----------
  // Built as a closed room, so there is something to see whichever way the pilot looks: windows and walls, ceiling, floor, a wall behind, seat, levers and controls that move.
  // o: w half-width of the windscreen, top and sill heights and z distance from the eyes; post thickness; colours; glass: screens instead of dials; open: a tub under the open sky or a bubble of glass
  function make(id, eye, o) {
    const K = Craft[id], g = new T.Group(); g.position.set(...eye); const add = (geo, mat, p = g) => { const m = new T.Mesh(geo, mat); m.castShadow = false; m.receiveShadow = false; m.renderOrder = -5; /* drawn first: whatever it hides need not be painted */ p.add(m); return m; };
    const lit = c => new T.MeshLambertMaterial({ color: c, map, side: T.DoubleSide, emissive: c, emissiveIntensity: .24, emissiveMap: map }), map = grain(); // a little light of its own, so the shaded side is never black
    const wall = lit(o.wall || '#8f908a'), low = lit(o.low || '#5d6164'), seal = std({ color: '#101416' }), shield = lit(o.shield || '#4b5258'), floor = lit(o.floor || '#3b3f42'), cushion = lit(o.seat || '#3f4b57'), metal = lit('#a9afb1'), black = lit('#22272a'), red = lit('#b8362a');
    const block = (w, h, d, x, y, z, mat, p = g, r = .018) => { const q = Math.min(r, w * .45, h * .45), sh = rounded([[-w / 2 + q * .01, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]], q, new T.Shape()), m = add(new T.ExtrudeGeometry(sh, { depth: d, bevelEnabled: false, curveSegments: 4 }).translate(0, 0, -d / 2), mat, p); m.position.set(x, y, z); return m; };
    const tube = (a, b, r, mat, p = g) => { const A = new T.Vector3(...a), d = new T.Vector3(...b).sub(A), m = add(new T.CylinderGeometry(r, r, d.length(), 10), mat, p); m.position.copy(A).addScaledVector(d, .5); m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize()); return m; };
    const moving = []; let cut = [0, 0, 9];
    const face_ = (w, h, draw_) => { const c = canvas(512, Math.round(512 * h / w)), x = c.getContext('2d'); draw_(x, c.width, c.height); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return add(new T.PlaneGeometry(w, h), new T.MeshLambertMaterial({ map: t, emissive: '#fff', emissiveMap: t, emissiveIntensity: .3 })); };
    const switches = (seed, cols = 12) => (x, W, H) => { x.fillStyle = '#2a3034'; x.fillRect(0, 0, W, H); const c = W / cols, rows = Math.max(1, Math.floor(H / (c * 1.5))), hh = H / rows; for (let j = 0; j < rows; j++) { x.strokeStyle = '#4b5459'; x.lineWidth = 2; x.strokeRect(5, j * hh + 4, W - 10, hh - 8); for (let i = 0; i < cols; i++) { const q = (i * 7 + j * 5 + seed) % 11, X = c * (i + .5), Y = (j + .5) * hh; if (q === 3) { x.fillStyle = '#12171a'; x.beginPath(); x.arc(X, Y, c * .36, 0, 7); x.fill(); x.strokeStyle = '#e6ecec'; x.lineWidth = 3; x.beginPath(); x.moveTo(X, Y); x.lineTo(X + c * .2, Y - c * .24); x.stroke(); } else if (q === 6 || q === 9) { x.fillStyle = q === 6 ? '#2f6f4a' : '#a86a1e'; x.fillRect(X - c * .32, Y - c * .22, c * .64, c * .44); } else { x.fillStyle = '#12171a'; x.beginPath(); x.arc(X, Y, c * .26, 0, 7); x.fill(); x.fillStyle = '#c6cdcf'; x.fillRect(X - c * .08, Y - c * ((i + j) % 3 ? .42 : -.02), c * .16, c * .42); } } } };

    const seat = (x, z, y, back) => { // a padded chair
      const q = new T.Group(); q.position.set(x, y, z); g.add(q); block(.46, .13, .46, 0, 0, -.02, cushion, q, .05); const b = block(.46, back, .13, 0, back / 2 + .02, .27, cushion, q, .07); b.rotation.x = .16; for (const s of [-1, 1]) block(.05, back * .9, .16, s * .235, back / 2, .26, black, q, .02).rotation.x = .16;
      for (const s of [-1, 1]) { block(.05, back * .82, .012, s * .1, back / 2 + .02, .19, red, q, .004).rotation.x = .16; block(.16, .012, .05, s * .13, .075, -.02, red, q, .004); } block(.06, .02, .05, 0, .085, -.02, metal, q, .006); block(.3, .3, .3, 0, -.2, 0, black, q, .02); return q;
    };
    const lever = (x, y, z, n, gap, knob, len = .16) => { for (let i = 0; i < n; i++) { const q = new T.Group(); q.position.set(x + (i - (n - 1) / 2) * gap, y, z); g.add(q); block(.012, len, .022, 0, len / 2, 0, metal, q, .003); block(gap * .82, .04, .045, 0, len, 0, knob, q, .014); moving.push(s => { q.rotation.x = .55 - s.thr * 1.1; }); } };
    const pedals = (y, z, w) => { for (const s of [-1, 1]) { const q = new T.Group(); q.position.set(s * w, y, z); g.add(q); const p = block(.11, .19, .02, 0, .1, 0, metal, q, .02); p.rotation.x = -.5; tube([0, .08, 0], [0, .18, -.3], .012, black, q); moving.push(c => { q.position.z = z - s * c.ctl.r * .07; }); } };
    const stick = (x, y, z, len, tilt = 1) => { const q = new T.Group(); q.position.set(x, y, z); g.add(q); const boot = add(new T.ConeGeometry(.07, .1, 14), black, q); boot.position.y = .04; tube([0, .02, 0], [0, len, .02], .012, metal, q); block(.04, .13, .05, 0, len + .05, .02, black, q, .015); block(.012, .02, .014, 0, len + .125, .008, red, q, .004); moving.push(s => { q.rotation.set(s.ctl.y * .2 * tilt, 0, -s.ctl.x * .22 * tilt); }); };
    const yoke = (y, z, col) => { const q = new T.Group(), h = new T.Group(); q.position.set(0, y, z); g.add(q); tube([0, -.75, .1], [0, 0, 0], .026, black, q); h.position.set(0, .01, .03); q.add(h); tube([-.13, 0, 0], [.13, 0, 0], .018, col, h); for (const s of [-1, 1]) { tube([s * .13, 0, 0], [s * .17, .15, 0], .018, col, h); tube([s * .13, 0, 0], [s * .15, -.05, 0], .018, col, h); } block(.12, .08, .035, 0, 0, .012, black, h, .02); moving.push(s => { h.rotation.z = -s.ctl.x * .7; q.rotation.x = s.ctl.y * .12; }); };
    const W = o.w, dz = o.dash ?? o.z * .86, dy = o.dashY ?? o.sill;

    if (!o.open) {
      const D = o.z, P = o.post, lo = o.sill, hi = o.top, fl = o.floorY || -1.1, zb = o.back || 1.25, roofY = hi + (o.lid ?? .14), cos = Math.cos(o.turn || 1.02), sin = Math.sin(o.turn || 1.02), ql = (o.side || 1.1) + P, X1 = W + P + cos * ql, Z1 = -D + sin * ql;
      const frame = (holes, outer, at, turn, mat = wall) => { // a wall with rounded windows in it, each with a rubber seal
        const s = rounded(outer, .004, new T.Shape()), q = new T.Group(); q.position.set(...at); q.rotation.y = turn; g.add(q); const L = holes.map(h => rounded(h, .11)); s.holes.push(...L);
        add(new T.ExtrudeGeometry(s, { depth: .035, bevelEnabled: true, bevelSize: .008, bevelThickness: .008, bevelSegments: 2, curveSegments: 10 }), mat, q);
        for (const hole of L) { const line = []; for (const v of hole.getPoints(8)) { const c = new T.Vector3(v.x, v.y, .042); if (!line.length || line[line.length - 1].distanceTo(c) > .012 && line[0].distanceTo(c) > .012) line.push(c); } add(new T.TubeGeometry(new T.CatmullRomCurve3(line, true, 'catmullrom', .1), 120, o.seal || .011, 6, true), seal, q); } return q;
      };
      frame([[[-W, lo], [W, lo], [W * .93, hi], [-W * .93, hi]]], [[-W - P, fl], [W + P, fl], [W + P, roofY], [-W - P, roofY]], [0, 0, -D], 0);
      const zw = o.look || .62, z2 = Z1 + .1, len = zb - Z1;
      for (const s of [-1, 1]) {
        const f = pts => { const r = pts.map(([x, y]) => [s * x, y]); return s > 0 ? r : r.reverse(); };
        frame([f([[P, lo], [ql - P, lo - .02], [(ql - P) * .98, hi], [P * 1.3, hi]])], f([[-.01, fl], [ql, fl], [ql, roofY], [-.01, roofY]]), [s * (W + P), 0, -D], -s * (o.turn || 1.02));
        frame([f([[.08, lo - .02], [zw - Z1, lo - .02], [zw - Z1 - .04, hi], [.08, hi]])], f([[-.01, fl], [len, fl], [len, roofY], [-.01, roofY]]), [s * X1, 0, Z1], -s * Math.PI / 2);
        // Padded lower panel, arm rest and a side shelf with switches
        block(.05, .3, len - .06, s * (X1 - .05), fl + .3, Z1 + len / 2, low, g, .02); const shelf = Math.min(.34, X1 - .42); if (o.rear) { block(.1, .05, .8, s * (X1 - .08), lo - .24, Z1 + .5, cushion, g, .02); block(.035, .2, .6, s * (X1 - .1), fl + .34, Z1 + .5, black, g, .02); } else { block(shelf, .05, .95, s * (X1 - shelf / 2 - .02), lo - .3, Z1 + .4, low, g, .02); block(shelf * .9, Math.max(.1, lo - .3 - fl), .9, s * (X1 - shelf / 2 + .01), (lo - .3 + fl) / 2, Z1 + .4, black, g, .02);
        const c = face_(shelf * .86, .8, switches(s + 3, 6)); c.rotation.set(-Math.PI / 2, 0, 0); c.position.set(s * (X1 - shelf / 2 - .02), lo - .272, Z1 + .4); }
        if (o.door) { tube([s * (X1 - .06), lo - .13, .1], [s * (X1 - .06), lo - .13, .3], .012, metal); }
      }
      // Ceiling and floor follow the outline of the walls
      const plan = (y, mat, thick) => { const sh = new T.Shape([[-W - P, -D], [W + P, -D], [X1, Z1], [X1, zb], [-X1, zb], [-X1, Z1]].map(p => new T.Vector2(p[0], -p[1]))); return add(new T.ExtrudeGeometry(sh, { depth: thick, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, y, 0), mat); };
      plan(roofY - .01, lit(o.roof || '#8b9294'), .03); plan(fl - .03, floor, .03);
      // The wall behind, with a door or a window
      if (o.rear) frame([[[-X1 * .72, lo + .02], [X1 * .72, lo + .02], [X1 * .66, hi - .02], [-X1 * .66, hi - .02]]], [[-X1, fl], [X1, fl], [X1, roofY], [-X1, roofY]], [0, 0, zb], Math.PI);
      else { frame([], [[-X1, fl], [X1, fl], [X1, roofY], [-X1, roofY]], [0, 0, zb], Math.PI); block(.74, roofY - fl - .1, .03, 0, (roofY + fl) / 2 - .04, zb - .045, low, g, .05); block(.66, roofY - fl - .2, .02, 0, (roofY + fl) / 2 - .05, zb - .07, wall, g, .05); block(.14, .14, .01, 0, .06, zb - .084, black, g, .06); block(.035, .16, .03, .26, -.35, zb - .1, metal, g, .01); for (const s of [-1, 1]) { const b = face_(Math.min(.7, X1 - .5), .5, switches(s + 5, 10)); b.position.set(s * (.43 + Math.min(.7, X1 - .5) / 2), -.02, zb - .06); b.rotation.y = Math.PI; if (X1 > 1.2) { block(.44, .1, .36, s * (.43 + .36), -.72, zb - .2, cushion, g, .04); block(.44, .3, .08, s * (.43 + .36), -.52, zb - .06, cushion, g, .04); } } const ex = block(.1, .34, .1, -.46, fl + .3, zb - .1, red, g, .045); }
      if (o.rear) { block(X1 * 1.8, .14, .42, 0, -.62, zb - .3, cushion, g, .06); block(X1 * 1.8, .4, .1, 0, -.38, zb - .08, cushion, g, .06); }
      seat(0, .16, -.74, o.rear ? .5 : .6); pedals(fl + .02, -dz + .06, .12); yoke(dy - .34, -dz + .36, black);
      if (o.glass) { // centre console between the seats, and the overhead panel
        const m = face_(.9, .42, switches(1)); m.position.set(0, roofY - .055, -D * .42); m.rotation.x = 1.4; block(.95, .12, .44, 0, roofY + .02, -D * .42, black);
        const px = .47; block(.32, .5, .8, px, dy - .62, -.3, low, g, .03); const c = face_(.29, .42, switches(7, 6)); c.rotation.x = -Math.PI / 2; c.position.set(px, dy - .366, -.1); lever(px, dy - .4, -.5, K.engines || 2, K.engines > 2 ? .05 : .075, metal, .2);
      } else { lever(.3, dy - .3, -dz + .22, 1, .06, black, .12); lever(.4, dy - .3, -dz + .22, 1, .04, red, .1); block(.26, .1, .1, .35, dy - .33, -dz + .16, black); }
      for (const s of [-1, 1]) { const v = block(.36, .012, .13, s * W * .42, hi - .03, -D + .12, black, g, .005); v.rotation.x = .5; } // sun visors
      cut = [-D, zb + .02, 99];
    } else { // a tub: sides, floor, wall behind, consoles, seat and stick
      const X = W * 1.12, front = -dz, zb = o.back || .78, fl = o.floorY || -.92, len = zb - front, mid = (zb + front) / 2, rail = dy - .1;
      for (const s of [-1, 1]) { block(.035, rail - fl, len, s * X, (rail + fl) / 2, mid, wall, g, .004); add(new T.CylinderGeometry(.034, .034, len, 12).rotateX(Math.PI / 2), shield).position.set(s * X, rail, mid);
        if (o.glass) { block(.17, .05, len * .72, s * (X - .1), rail - .17, mid + .12, black, g, .015); block(.16, rail - .2 - fl, len * .7, s * (X - .09), (rail - .2 + fl) / 2, mid + .12, low, g, .01); const c = face_(.15, len * .66, switches(s + 4, 3)); c.rotation.x = -Math.PI / 2; c.position.set(s * (X - .1), rail - .143, mid + .12); }
        else for (let i = 0; i < 4; i++) block(.02, rail - fl - .04, .03, s * (X - .025), (rail + fl) / 2, front + .3 + i * .38, low, g, .004); }
      block(X * 2, .03, len, 0, fl, mid, floor, g, .004); block(X * 2, rail - fl + .06, .05, 0, (rail + fl) / 2 + .03, zb, wall, g, .01); block(X * 2, rail - fl, .03, 0, (rail + fl) / 2, front - .01, black, g, .004); if (o.pad) { block(.62, .4, .05, 0, rail + .03, zb - .01, lit('#1c3b5c'), g, .2); block(.24, .16, .08, 0, rail + .06, zb - .07, shield, g, .06); }
      if (o.eject) { // ejection seat with its rails, head box and pull handles
        block(.44, .14, .46, 0, -.7, .12, cushion, g, .04); const b = block(.42, .6, .12, 0, -.4, .47, cushion, g, .05); b.rotation.x = .2; const top = block(.3, .15, .13, 0, -.075, .6, black, g, .04); top.rotation.x = .2; for (const s of [-1, 1]) { block(.04, .74, .1, s * .22, -.42, .58, metal, g, .01).rotation.x = .12; block(.045, .52, .012, s * .09, -.4, .4, low, g, .004).rotation.x = .2; } for (const s of [-1, 1]) add(new T.TorusGeometry(.035, .009, 8, 16), new T.MeshLambertMaterial({ color: '#f0c020', emissive: '#403000' })).position.set(s * .07, -.61, -.12);
        stick(.28, rail - .15, -.3, .1, .6); lever(-.29, rail - .15, -.28, 2, .035, black, .1);
      } else { seat(0, .12, -.72, .5); stick(0, fl + .02, -.42, .42); lever(-X + .08, rail - .14, -.34, 1, .04, red, .1); }
      pedals(fl + .02, front + .16, .13); cut = [front - .02, zb + .02, X + .02];
    }
    const sh = new T.Shape(); // glareshield: a soft hood, highest in the middle
    sh.moveTo(-W * 1.12, -.13); sh.lineTo(-W * 1.12, -.075); sh.quadraticCurveTo(-W * .8, -.012, -W * .45, 0); sh.lineTo(W * .45, 0); sh.quadraticCurveTo(W * .8, -.012, W * 1.12, -.075); sh.lineTo(W * 1.12, -.13); sh.quadraticCurveTo(W * .8, -.055, W * .45, -.045); sh.lineTo(-W * .45, -.045); sh.quadraticCurveTo(-W * .8, -.055, -W * 1.12, -.13); sh.closePath();
    const hood = add(new T.ExtrudeGeometry(sh, { depth: o.hood || .2, bevelEnabled: true, bevelSize: .014, bevelThickness: .02, bevelSegments: 4, curveSegments: 14 }), shield); hood.position.set(0, dy, -dz);
    const cv = canvas(1024, o.glass ? 256 : 224), cx = cv.getContext('2d'), tex = new T.CanvasTexture(cv); tex.colorSpace = T.SRGBColorSpace; tex.generateMipmaps = false; tex.minFilter = T.LinearFilter; const pw = o.panel || W * 1.35, ph = pw * cv.height / 1024, face = add(new T.PlaneGeometry(pw, ph), new T.MeshBasicMaterial({ map: tex })); face.position.set(0, dy - .06 - ph / 2, -dz + (o.hood || .2) - .05); face.rotation.x = -.18;
    const under = o.open ? .24 : .34, back = block(W * 2.16, ph + under, .04, 0, dy - .05 - (ph + under) / 2, -dz + (o.hood || .2) - .1, shield, g, .02); back.rotation.x = -.18;
    const strip = face_(pw * .8, .1, switches(2)); strip.position.set(0, dy - .06 - ph - .09, -dz + (o.hood || .2) - .03); strip.rotation.x = -.18;
    // The head-up display: its glass, two arms and the picture
    const hud = new T.Group(); hud.position.z = -HUD.d; g.add(hud);
    const outline = rounded([[-HUD.w / 2, -HUD.h / 2], [HUD.w / 2, -HUD.h / 2], [HUD.w / 2, HUD.h / 2], [-HUD.w / 2, HUD.h / 2]], .05, new T.Shape()), pane = new T.Mesh(new T.ShapeGeometry(outline), new T.MeshBasicMaterial({ color: '#9fe8c0', transparent: true, opacity: .045, depthWrite: false, toneMapped: false }));
    pane.renderOrder = 40; hud.add(pane); const rim = outline.getPoints(6).map(p => new T.Vector3(p.x, p.y, 0)); rim.pop(); add(new T.TubeGeometry(new T.CatmullRomCurve3(rim.filter((p, i) => !i || p.distanceTo(rim[i - 1]) > .002), true, 'catmullrom', .05), 100, .0022, 5, true), black, hud);
    if (o.open || !o.glass) for (const s of [-1, 1]) tube([s * .24, -.29, -.03], [s * .27, -HUD.h / 2 + .01, 0], .006, black, hud); else for (const s of [-1, 1]) tube([s * .2, HUD.h / 2, 0], [s * .2, o.top + .16, .1], .007, black, hud);
    let next = 0, nextH = 0;
    return { group: g, cut: [eye[2] + cut[0], eye[2] + cut[1], cut[2]], tick(s, t, info) {
      for (const f of moving) f(s); hud.visible = !!info; if (info) { shown = { at: hud, s, K, info, fresh: t >= nextH || nextH - t > 1 }; if (shown.fresh) nextH = t + .015; }
      if (t < next && next - t < 1) return; next = t + .1; draw(cx, 1024, cv.height, s, K, o.glass); tex.needsUpdate = true; } };
  }
  return { make, place };
})();
