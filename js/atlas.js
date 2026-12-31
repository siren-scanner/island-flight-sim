// The world map: a globe you can spin and zoom, showing where you are, every airfield and your waypoints.
const Atlas = (() => {
  const { R, clamp, fields } = World, $ = id => document.getElementById(id), PI = Math.PI;
  let box, gc, oc, img, open = false, opt, lat = 0, lon = 0, zoom = 300, W = 0, H = 0, mid = 0, dpr = 1, fit = 200, dirty = 0, note = '';
  const fine = { on: false }, el = (tag, props, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
  const names = []; for (const l of World.lands) if (l.name) names.push([l.name, l.p]); names.push(['Meridian Islands', World.regions[0].c]); const sights = World.sights.map(q => ({ ...q, sight: 1 }));
  const spots = fields.filter(f => !f.twin).map(f => ({ f, p: World.place(f) })), dist = d => d < 9950 ? (d / 1000).toFixed(1) + ' km' : Math.round(d / 1000) + ' km';
  const TO = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'], way = h => TO[Math.round(h / PI * 4) % 8];

  // ---------- which way the globe is turned ----------
  let C, E, N; // towards you, right and up on the screen
  function turn() { const a = lat * PI / 180, o = lon * PI / 180; C = World.dir(lat, lon); E = [Math.cos(o), 0, -Math.sin(o)]; N = [-Math.sin(a) * Math.sin(o), Math.cos(a), -Math.sin(a) * Math.cos(o)]; if (World.dir(0, 90)[0] < 0) E = E.map(v => -v); }
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const toScreen = p => { const z = dot(p, C); return { x: W / 2 + dot(p, E) * zoom, y: mid - dot(p, N) * zoom, z, on: z > .02 }; };
  function toGlobe(x, y) { const a = (x - W / 2) / zoom, b = (mid - y) / zoom, q = 1 - a * a - b * b; if (q < 0) return null; const c = Math.sqrt(q); return [0, 1, 2].map(i => E[i] * a + N[i] * b + C[i] * c); }
  const look = p => { [lat, lon] = World.latlon(p); };
  const change = () => { dirty = 1; fine.on = false; };

  // ---------- the ground ----------
  // While you move it the globe comes from a stored picture. Once it is still, and close enough for that picture to look soft, it is redrawn from the real ground and melts in when finished.
  let pic, buf, next, shot, mixT = 0; const PW = 3072, PH = 1536;
  function load() { if (img) return; img = new Image(); img.onload = () => { const c = document.createElement('canvas'); c.width = PW; c.height = PH; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0); pic = g.getImageData(0, 0, PW, PH).data; change(); }; img.src = PLANET; }
  function size() {
    const r = box.getBoundingClientRect(); W = r.width; H = r.height; dpr = Math.min(devicePixelRatio || 1, 2); mid = (H - $('aFoot').offsetHeight) / 2; fit = Math.min(W, H - $('aFoot').offsetHeight - (W > H ? 0 : 120)) * .46; oc.width = W * dpr; oc.height = H * dpr;
    const k = Math.min(1, Math.sqrt(420000 / (W * H))); gc.width = Math.round(W * k * Math.min(dpr, 1.4)); gc.height = Math.round(H * k * Math.min(dpr, 1.4)); const f = Math.min(1, Math.sqrt(480000 / (gc.width * gc.height))); gc.width *= f; gc.height *= f; buf = new ImageData(gc.width, gc.height); shot = null; change();
  }
  const HC = World.regions[0], ground = p => { if (p[2] > .99) { const [x, z] = World.toChart(HC, p); if (Math.abs(x) < World.HALF - 60 && Math.abs(z) < World.HALF - 60) { const y = World.height(x, z, 0); World.found.dry = .35; return y; } } return World.land(p); };
  const light = (d, k, a, b, c, r, g, u) => { const l = clamp(.42 + .5 * c + .22 * (b - a), .25, 1.04), rim = (1 - c) ** 3 * .55; d[k] = r * l + (120 - r * l) * rim; d[k + 1] = g * l + (185 - g * l) * rim; d[k + 2] = u * l + (230 - u * l) * rim; d[k + 3] = 255; };
  const glow = (d, k, a, b) => { const g = Math.exp((1 - Math.sqrt(a * a + b * b)) * 26) * .75; d[k] = 7 + 90 * g; d[k + 1] = 18 + 150 * g; d[k + 2] = 27 + 200 * g; d[k + 3] = 255; };
  function picture() { // the whole view from the stored picture
    const w = gc.width, h = gc.height, s = W / w, d = buf.data;
    for (let j = 0; j < h; j++) {
      const b = (mid - (j + .5) * s) / zoom;
      for (let i = 0; i < w; i++) {
        const a = ((i + .5) * s - W / 2) / zoom, q = 1 - a * a - b * b, k = (j * w + i) * 4; if (q <= 0) { glow(d, k, a, b); continue; }
        const c = Math.sqrt(q), x = E[0] * a + N[0] * b + C[0] * c, y = E[1] * a + N[1] * b + C[1] * c, z = E[2] * a + N[2] * b + C[2] * c;
        const la = Math.asin(clamp(y, -1, 1)), lo = Math.atan2(x, z), fx = (lo / PI / 2 + .5) * PW - .5, fy = clamp((.5 - la / PI) * PH - .5, 0, PH - 1.001), x0 = Math.floor(fx), y0 = fy | 0, tx = fx - x0, ty = fy - y0, A = (y0 * PW + (x0 + PW) % PW) * 4, B = (y0 * PW + (x0 + 1 + PW) % PW) * 4, D = PW * 4, w0 = (1 - tx) * (1 - ty), w1 = tx * (1 - ty), w2 = (1 - tx) * ty, w3 = tx * ty;
        light(d, k, a, b, c, pic[A] * w0 + pic[B] * w1 + pic[A + D] * w2 + pic[B + D] * w3, pic[A + 1] * w0 + pic[B + 1] * w1 + pic[A + D + 1] * w2 + pic[B + D + 1] * w3, pic[A + 2] * w0 + pic[B + 2] * w1 + pic[A + D + 2] * w2 + pic[B + D + 2] * w3);
      }
    }
  }
  // The same view from the real ground, one row at a time into a hidden copy: first every third point for a quick look, then every point.
  // Hills are shaded over the same distance as in the stored picture, so the two match and nothing jumps when one replaces the other.
  function start(step) { const w = Math.ceil(gc.width / step) + 1, h = Math.ceil(gc.height / step) + 1; next = { step, w, h, row: 0, d: new ImageData(w, h), last: new Float32Array(w), seen: false }; }
  function row() {
    const { w, step, last } = next, j = next.row++, s = W / gc.width * step, d = next.d.data, m = s / zoom * R, b = (mid - (j + .5) * s) / zoom, soft = 2.6 * Math.min(1, (m / 300) ** .35); let left = 0, had = false;
    for (let i = 0; i < w; i++) {
      const a = ((i + .5) * s - W / 2) / zoom, q = 1 - a * a - b * b, k = (j * w + i) * 4; if (q <= 0) { glow(d, k, a, b); had = false; last[i] = NaN; continue; }
      const c = Math.sqrt(q), p = [E[0] * a + N[0] * b + C[0] * c, E[1] * a + N[1] * b + C[1] * c, E[2] * a + N[2] * b + C[2] * c], v = ground(p), dry = World.found.dry; let r, g, u;
      const gx = had ? (v - left) / m : 0, gy = j && last[i] === last[i] ? (v - last[i]) / m : 0; left = v; last[i] = v; had = true;
      if (v < 0) { const e = Math.min(-v / 60, 1), ice = World.smooth(.955, .975, Math.abs(p[1]) + World.f3(p, 20, 3) * .04); r = 34 - 22 * e; g = 132 - 66 * e; u = 146 - 54 * e; r += (226 - r) * ice; g += (236 - g) * ice; u += (242 - u) * ice; }
      else { const t = World.tint(p, v, Math.min(Math.hypot(gx, gy), .6), dry, World.f3(p, 60, 3) * 1.3), sh = clamp(1 + (gx + gy) * soft, .58, 1.32); r = t[0] * sh; g = t[1] * sh; u = t[2] * sh; }
      light(d, k, a, b, c, r, g, u);
    }
  }
  function smooth() { // takes the speckle off
    const { w, h } = next, d = next.d.data, t = new Uint8ClampedArray(d.length); t.set(d);
    for (let j = 1; j < h - 1; j++) for (let k = (j * w + 1) * 4, e = (j * w + w - 1) * 4, D = w * 4; k < e; k++) d[k] = (t[k] * 4 + (t[k - 4] + t[k + 4] + t[k - D] + t[k + D]) * 2 + t[k - D - 4] + t[k - D + 4] + t[k + D - 4] + t[k + D + 4]) / 16;
    const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').putImageData(next.d, 0, 0); return c;
  }

  // ---------- on top: names, airfields, route, aircraft ----------
  function pin(g, x, y, n, col) { g.fillStyle = col; g.strokeStyle = '#1c0f08'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x - 4, y - 9, x - 12, y - 13, x - 12, y - 21); g.arc(x, y - 21, 12, PI, 0); g.bezierCurveTo(x + 12, y - 13, x + 4, y - 9, x, y); g.fill(); g.stroke(); g.fillStyle = '#1c0f08'; g.font = '700 14px "Saira Semi Condensed",Arial,sans-serif'; g.textAlign = 'center'; g.fillText(n, x, y - 16); }
  function plane(g, x, y, a, col, k = 1) { g.save(); g.translate(x, y); g.rotate(a); g.scale(k, k); g.beginPath(); g.moveTo(0, -15); g.lineTo(11, 12); g.lineTo(0, 6); g.lineTo(-11, 12); g.closePath(); g.fillStyle = col; g.strokeStyle = '#fff'; g.lineWidth = 2.5; g.lineJoin = 'round'; g.stroke(); g.fill(); g.restore(); }
  function line(g, a, b) { // great circle
    const m = clamp(dot(a, b), -1, 1), w = Math.acos(m), n = Math.max(2, Math.ceil(w * 60)); let up = false; g.beginPath(); if (w < 1e-5) return;
    for (let i = 0; i <= n; i++) { const u = i / n, k = Math.sin((1 - u) * w) / Math.sin(w), l = Math.sin(u * w) / Math.sin(w), s = toScreen(a.map((v, q) => v * k + b[q] * l)); if (s.z < 0) { up = false; continue; } up ? g.lineTo(s.x, s.y) : g.moveTo(s.x, s.y); up = true; } g.stroke();
  }
  let taken = [];
  const free = (x, y, w, h) => { const b = [x - w / 2 - 3, y - h, x + w / 2 + 3, y + 4]; if (taken.some(t => b[0] < t[2] && b[2] > t[0] && b[1] < t[3] && b[3] > t[1])) return false; taken.push(b); return true; };
  function text(g, t, x, y, f, col, must) { g.font = f; const w = g.measureText(t).width, h = parseInt(f.slice(4)) || 14; if (!free(x, y, w, h) && !must) return; g.textAlign = 'center'; g.lineWidth = 3.5; g.lineJoin = 'round'; g.strokeStyle = '#06161dcc'; g.strokeText(t, x, y); g.fillStyle = col; g.fillText(t, x, y); }
  const F = '"Saira Semi Condensed",Arial,sans-serif';
  function top() {
    const g = oc.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H); taken = []; const me = opt.me?.(), route = opt.route, near = zoom / fit;
    if (route.length && !opt.pick) { g.strokeStyle = '#ffd23e'; g.lineWidth = 3; g.setLineDash([9, 7]); let a = me?.p; for (const w of route) { if (a) line(g, a, w.p); a = w.p; } g.setLineDash([]); }
    for (const { f, p } of spots) { const s = toScreen(p); if (!s.on) continue; s.f = f; const ok = !opt.pick || opt.pick(f), L = f.len / R * zoom / 2; g.globalAlpha = ok ? 1 : .35;
      if (L > 7) for (const q of fields) if (q.c === f.c && Math.hypot(q.x - f.x, q.z - f.z) < 1500 && (q === f || q.twin)) { const ch = World.charts[q.c], a = toScreen(World.toGlobe(ch, q.x - q.dx * q.len / 2, q.z - q.dz * q.len / 2)), b = toScreen(World.toGlobe(ch, q.x + q.dx * q.len / 2, q.z + q.dz * q.len / 2)); g.strokeStyle = q.water ? '#ffb27a' : '#20262a'; g.lineWidth = Math.max(4, q.wid / R * zoom); g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke(); g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.stroke(); }
      if (L <= 7) { g.beginPath(); g.arc(s.x, s.y, f.big ? 6.5 : 5, 0, 7); g.fillStyle = f.water ? '#ffb27a' : f.mil ? '#a9d66a' : f.big ? '#fff' : '#cfe3e8'; g.strokeStyle = '#0b2530'; g.lineWidth = 2; g.fill(); g.stroke(); } g.globalAlpha = 1; }
    route.forEach((w, i) => { const s = toScreen(w.p); if (s.on && !opt.pick) { pin(g, s.x, s.y, i + 1, '#ffd23e'); taken.push([s.x - 13, s.y - 34, s.x + 13, s.y]); } });
    for (const o of opt.others?.() || []) { const s = toScreen(o.p); if (s.on) { plane(g, s.x, s.y, o.a + tilt(o.p), '#2f7fd0', .75); text(g, o.n, s.x, s.y + 26, '600 14px ' + F, '#cfe6ff', true); } }
    if (me) { const s = toScreen(me.p); if (s.on) { plane(g, s.x, s.y, me.a + tilt(me.p), '#d9321f'); taken.push([s.x - 16, s.y - 16, s.x + 16, s.y + 16]); if (near < 5) text(g, 'You', s.x, s.y + 32, '700 15px ' + F, '#fff', true); } }
    for (const { f, p } of [...spots].sort((a, b) => !!b.f.big - !!a.f.big)) { const s = toScreen(p); if (s.on && s.z > .25 && (f.big || near > (f.c ? 1.3 : 6))) { g.globalAlpha = !opt.pick || opt.pick(f) ? 1 : .4; text(g, f.name, s.x, s.y - 12, `600 ${f.big ? 15 : 14}px ` + F, '#fff'); g.globalAlpha = 1; } }
    if (near > 1.25) for (const q of sights) { const s = toScreen(q.p); if (!s.on || s.z < .3 || opt.pick) continue; if (q.canyon) { g.fillStyle = '#ff9d5c'; g.strokeStyle = '#0b2530'; g.lineWidth = 2; g.beginPath(); g.moveTo(s.x, s.y - 7); g.lineTo(s.x + 7, s.y); g.lineTo(s.x, s.y + 7); g.lineTo(s.x - 7, s.y); g.closePath(); g.fill(); g.stroke(); } if (near > (q.canyon ? 1.8 : 1.25)) text(g, q.n, s.x, s.y + (q.canyon ? 24 : 5), '600 14px ' + F, q.canyon ? '#ffc79c' : '#e8eef0'); }
    if (near < 6) for (const [n, p] of names) { const s = toScreen(p); if (s.on && s.z > .35) text(g, n, s.x, s.y + 6, '700 19px ' + F, '#ffe9b8'); }
    if (aim) for (const [c, l] of [['#06161dcc', 6], ['#ffd98a', 2.5]]) { g.strokeStyle = c; g.lineWidth = l; g.beginPath(); for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { g.moveTo(W / 2 + x * 7, mid + y * 7); g.lineTo(W / 2 + x * 22, mid + y * 22); } g.stroke(); }
    // Scale bar
    const want = 110 / zoom * R, unit = 10 ** Math.floor(Math.log10(want)), len = [5, 2, 1].map(v => v * unit).find(v => v <= want), px = len / R * zoom, y = H - $('aFoot').offsetHeight - 18; g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.moveTo(16, y - 5); g.lineTo(16, y); g.lineTo(16 + px, y); g.lineTo(16 + px, y - 5); g.stroke(); g.font = '600 13px ' + F; g.textAlign = 'left'; g.fillStyle = '#fff'; g.fillText(len >= 1000 ? len / 1000 + ' km' : len + ' m', 16, y - 9);
  }
  // How far true north leans from straight up on the screen at a place
  function tilt(p) { const s = toScreen(p), k = 1e-3, n = [-p[0] * p[1], 1 - p[1] * p[1], -p[2] * p[1]], l = Math.hypot(...n) || 1, q = toScreen(p.map((v, i) => v + n[i] / l * k)); return Math.atan2(q.x - s.x, s.y - q.y); }

  // ---------- the words ----------
  function words() {
    const me = opt.me?.(); let t = '';
    if (opt.pick) t = note || (aim ? `Put the cross on an airfield and press ${aim} to start there.` : 'Tap an airfield to start there.');
    else if (me) { const b = spots.map(({ f, p }) => ({ f, ...World.course(me.p, p) })).sort((a, b) => a.d - b.d)[0], r = World.region(me.p); t = `${b.d < 2500 ? `You are at ${b.f.name}.` : `You are ${r === 'open sea' ? 'over the open sea' : 'over ' + r}. ${b.f.name} is ${dist(b.d)} ${way(b.hdg)}.`}`; }
    if (!opt.pick && $('aClear').hidden !== !opt.route.length) { $('aClear').hidden = !opt.route.length; }
    if ($('aWhere').textContent !== t) $('aWhere').textContent = t;
    if (opt.pick) return; const list = $('aList'); let at = me?.p, sum = 0;
    const kids = opt.route.map((w, i) => { const leg = at ? World.course(at, w.p).d : 0; at = w.p; sum += leg; const x = el('button', { type: 'button', textContent: '×', onclick: () => { opt.route.splice(i, 1); edited(); } }); x.setAttribute('aria-label', 'Remove ' + w.n); const go = el('button', { type: 'button', className: 'stopName', onclick: () => { look(w.p); change(); } }, el('b', { textContent: `${i + 1}. ${w.n}` }), el('small', { textContent: dist(leg) })); return el('li', {}, go, x); });
    list.replaceChildren(...kids); $('aTip').textContent = opt.route.length ? `${opt.route.length} ${opt.route.length === 1 ? 'stop' : 'stops'}, ${dist(sum)} in all.` : aim ? `Put the cross on a place and press ${aim} to add a waypoint. ${aimTip}` : 'Tap the globe or an airfield to add a waypoint.'; const m = (H - $('aFoot').offsetHeight) / 2; if (Math.abs(m - mid) > 1) { mid = m; change(); }
  }
  function edited() { opt.changed?.(); words(); dirty = Math.max(dirty, 1); top(); }
  function tap(x, y) {
    const hit = (list, r) => list.map(q => { const s = toScreen(q.p), up = q.w ? 16 : 0; return { q, d: s.on ? Math.hypot(s.x - x, s.y - up - y) : 1e9 }; }).filter(h => h.d < r).sort((a, b) => a.d - b.d)[0]?.q, f = hit(opt.pick ? spots : [...spots, ...sights.filter(q => q.canyon)], 26);
    if (opt.pick) { if (!f) return; if (!opt.pick(f.f)) { note = opt.why(f.f); return words(); } return opt.chosen(f.f); }
    const w = hit(opt.route.map(w => ({ p: w.p, w })), 22); if (w) { opt.route.splice(opt.route.indexOf(w.w), 1); return edited(); }
    if (opt.route.length >= 20) { $('aTip').textContent = '20 waypoints is the most. Remove one first.'; return; }
    const p = f ? f.p : toGlobe(x, y); if (!p) return; let n = 1; while (opt.route.some(r => r.n === 'Waypoint ' + n)) n++;
    opt.route.push({ p: p.map(v => Math.round(v * 1e7) / 1e7), n: f ? f.sight ? f.n : f.f.name : 'Waypoint ' + n }); edited(); $('aList').lastChild?.scrollIntoView({ block: 'nearest', inline: 'end' });
  }

  // ---------- fingers, mouse and wheel ----------
  const MAX = () => R / 9, zoomBy = (k, x = W / 2, y = mid) => { const p = toGlobe(x, y); zoom = clamp(zoom * k, fit * .7, MAX()); if (p && (x !== W / 2 || y !== mid)) { const q = toGlobe(x, y); if (q) { const a = World.latlon(p), b = World.latlon(q); lat = clamp(lat + a[0] - b[0], -89, 89); let d = a[1] - b[1]; d = ((d + 540) % 360) - 180; if (Math.abs(d) < 40) lon += d; } } change(); };
  const pan = (dx, dy) => { const k = 180 / PI / zoom; lat = clamp(lat + dy * k, -89, 89); lon -= dx * k / Math.max(Math.cos(lat * PI / 180), .15); lon = ((lon + 540) % 360 + 360) % 360 - 180; change(); };
  function wire() {
    const ptr = new Map(); let moved = 0, gap = 0;
    oc.addEventListener('pointerdown', e => { oc.setPointerCapture(e.pointerId); if (!ptr.size) moved = 0; else moved = 99; ptr.set(e.pointerId, [e.clientX, e.clientY]); gap = 0; });
    oc.addEventListener('pointermove', e => {
      const o = ptr.get(e.pointerId); if (!o) return; const dx = e.clientX - o[0], dy = e.clientY - o[1]; o[0] = e.clientX; o[1] = e.clientY; moved += Math.abs(dx) + Math.abs(dy); if (moved < 8) return;
      if (ptr.size === 1) pan(dx, dy); else if (ptr.size === 2) { const [a, b] = [...ptr.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), r = oc.getBoundingClientRect(); pan(dx / 2, dy / 2); if (gap && d) zoomBy(d / gap, (a[0] + b[0]) / 2 - r.left, (a[1] + b[1]) / 2 - r.top); gap = d; }
    });
    const up = e => { if (!ptr.delete(e.pointerId)) return; gap = 0; if (e.type === 'pointerup' && moved < 8) { const r = oc.getBoundingClientRect(); tap(e.clientX - r.left, e.clientY - r.top); } }; oc.addEventListener('pointerup', up); oc.addEventListener('pointercancel', up);
    oc.addEventListener('wheel', e => { e.preventDefault(); const r = oc.getBoundingClientRect(); zoomBy(Math.exp(-clamp(e.deltaY * (e.deltaMode ? 30 : 1), -240, 240) * .0022), e.clientX - r.left, e.clientY - r.top); }, { passive: false });
    $('aIn').onclick = () => zoomBy(1.7); $('aOut').onclick = () => zoomBy(1 / 1.7); $('aMe').onclick = find; $('aClear').onclick = () => { opt.route.length = 0; edited(); }; $('aClose').onclick = close;
    addEventListener('keydown', e => { if (!open || e.metaKey || e.ctrlKey) return; const k = { ArrowLeft: () => pan(60, 0), ArrowRight: () => pan(-60, 0), ArrowUp: () => pan(0, 60), ArrowDown: () => pan(0, -60), Equal: () => zoomBy(1.4), NumpadAdd: () => zoomBy(1.4), Minus: () => zoomBy(1 / 1.4), NumpadSubtract: () => zoomBy(1 / 1.4), Escape: close, KeyN: close, KeyF: find }[e.code]; if (k) { e.preventDefault(); e.stopImmediatePropagation(); k(); } }, true);
    addEventListener('resize', () => { if (open) setTimeout(() => open && size(), 60); });
  }
  function find() { const me = opt.me?.(); if (me) { look(me.p); zoom = clamp(Math.max(zoom, fit * 2.6), 1, MAX()); change(); } }

  // With a controller: a cross in the middle, the globe moves under it
  let aim = '', aimTip = ''; const setAim = (t, tip) => { aimTip = tip; if (aim === t) return; aim = t; if (open) { words(); change(); } };
  function steer(dt, P) {
    turn();
    const k = v => Math.abs(v) < .15 ? 0 : v * Math.abs(v), x = k(P.v('roll')) + P.v('right') - P.v('left'), y = k(P.v('pitch')) + P.v('down') - P.v('up'), z = P.v('more') - P.v('less');
    if (x || y) pan(-x * dt * 620, -y * dt * 620); if (Math.abs(z) > .05) zoomBy(Math.exp(z * dt * 1.7));
    if (P.hit('main')) tap(W / 2, mid); else if (P.hit('view')) find(); else if (P.hit('gear') && !opt.pick && opt.route.length) { opt.route.pop(); edited(); } else if (P.hit('brake') || P.hit('map') || P.hit('pause')) close();
  }

  // ---------- opening, closing, drawing ----------
  function show(o) {
    opt = o; box = $('atlas'); gc = $('aGround'); oc = $('aTop'); if (!show.done) { show.done = true; wire(); } note = ''; open = true; box.hidden = false; box.classList.toggle('pick', !!o.pick); $('aMe').hidden = !!o.pick; load(); if (!o.pick) words(); size(); zoom = fit;
    const me = o.me?.(); if (me) look(me.p); else if (o.at) look(o.at); lat = clamp(lat, -75, 75); turn(); change(); words(); if (o.focus !== false && !aim) $('aClose').focus({ preventScroll: true });
  }
  function close() { if (!open) return; open = false; box.hidden = true; opt.closed?.(); }
  let beat = 0;
  function draw() { // once a frame
    if (!open) return; const now = performance.now();
    const g = gc.getContext('2d');
    if (dirty && pic) { dirty = 0; turn(); picture(); g.putImageData(buf, 0, 0); shot = null; fine.from = now + 140; fine.on = zoom * PI * 2 / PW * (gc.width / W) > 1.5; if (fine.on) start(3); top(); beat = now; }
    else if (shot) { // melt the finished copy in
      const u = Math.min(1, (now - mixT) / 260); g.globalAlpha = 1; if (shot.under) g.drawImage(shot.under, 0, 0); g.globalAlpha = u; g.imageSmoothingQuality = 'high'; g.drawImage(shot.c, 0, 0, shot.c.width * shot.step, shot.c.height * shot.step); g.globalAlpha = 1; if (u >= 1) { shot = null; if (!next) fine.on = false; }
    } else if (fine.on && now > fine.from && next) {
      const t0 = now; while (next.row < next.h && performance.now() - t0 < 20) row();
      if (next.row >= next.h) { const under = document.createElement('canvas'); under.width = gc.width; under.height = gc.height; under.getContext('2d').drawImage(gc, 0, 0); shot = { c: smooth(), step: next.step, under }; mixT = performance.now(); if (next.step > 1) start(1); else next = null; }
    }
    if (now - beat > 500 && pic) { beat = now; turn(); top(); words(); }
  }
  return { show, close, draw, tap, steer, aim: setAim, get view() { return { lat, lon, zoom }; }, zoomBy, toScreen, get open() { return open; }, get busy() { return dirty || fine.on || !pic; } };
})();
