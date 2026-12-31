// Instruments and map, drawn on 2D canvases.
const Hud = (() => {
  const $ = id => document.getElementById(id), FONT = '"Saira Semi Condensed","Arial Narrow",Arial,sans-serif';
  const fit = c => { const d = Math.min(devicePixelRatio || 1, 2), w = Math.round(c.clientWidth * d), h = Math.round(c.clientHeight * d); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } return d; };
  const { PI } = Math;

  function dial(g, x, y, r, draw) {
    g.save(); g.translate(x, y);
    const b = g.createLinearGradient(0, -r, 0, r); b.addColorStop(0, '#5d686d'); b.addColorStop(1, '#12181a');
    g.fillStyle = b; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill();
    g.fillStyle = '#0b0f10'; g.beginPath(); g.arc(0, 0, r * .92, 0, 7); g.fill(); g.clip();
    g.scale(r * .92 / 100, r * .92 / 100); g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineCap = 'butt';
    draw(g); g.restore();
  }
  const text = (g, s, x, y, size = 24, col = '#f6efdf', w = 600) => { g.font = `${w} ${size}px ${FONT}`; g.fillStyle = col; g.fillText(s, x, y); };
  const ticks = (g, n, a0, a1, len, skip = 1) => { g.strokeStyle = '#f6efdf'; for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n, l = i % skip ? len * .55 : len; g.lineWidth = i % skip ? 2 : 4; g.beginPath(); g.moveTo(Math.sin(a) * 96, -Math.cos(a) * 96); g.lineTo(Math.sin(a) * (96 - l), -Math.cos(a) * (96 - l)); g.stroke(); } };
  const needle = (g, a, l, w = 7, col = '#fff') => { g.save(); g.rotate(a); g.fillStyle = col; g.beginPath(); g.moveTo(-w, 14); g.lineTo(-w * .7, -l + 12); g.lineTo(0, -l); g.lineTo(w * .7, -l + 12); g.lineTo(w, 14); g.fill(); g.restore(); };
  const window_ = (g, s, unit) => { g.fillStyle = '#1b2326'; g.fillRect(-42, 24, 84, 32); text(g, s, 0, 41, 32, '#fff', 700); text(g, unit, 0, 70, 21, '#b4ccd1'); };

  const face = s => s.hdg - World.north(s.p[0], s.p[2]); // compass heading: true north, not the chart's
  const kt = s => s.dial * 1.944, ft = s => s.p[1] * 3.281, deg = a => (a * 57.2958 + 360) % 360;
  let D; const sp = v => -2.45 + Math.min(v, D.max) / D.max * 4.9; // D is the current aircraft's speed scale
  const G = {
    speed(g, s) {
      const arc = (a, b, c, r = 90) => { g.strokeStyle = c; g.lineWidth = 9; g.beginPath(); g.arc(0, 0, r, sp(a) - PI / 2, sp(b) - PI / 2); g.stroke(); };
      if (D.white) arc(...D.white, '#e9ebe6', 80); arc(...D.green, '#3fa35a'); arc(...D.amber, '#e8b83a'); arc(...D.red, '#e04a35');
      ticks(g, D.max / D.step, sp(0), sp(D.max), 15, 2);
      for (const v of D.lab) text(g, v, Math.sin(sp(v)) * 58, -Math.cos(sp(v)) * 58, 23);
      needle(g, sp(kt(s)), 82); window_(g, Math.round(kt(s)), s.mach > .6 ? 'Mach ' + s.mach.toFixed(2) : 'knots');
    },
    attitude(g, s) {
      g.save(); g.rotate(-s.bank); const y = s.pitch * 57.3 * 2.6;
      g.fillStyle = '#3f97d1'; g.fillRect(-300, -700, 600, 700 + y); g.fillStyle = '#8a5a34'; g.fillRect(-300, y, 600, 700);
      g.strokeStyle = '#fff'; g.lineWidth = 4; g.beginPath(); g.moveTo(-150, y); g.lineTo(150, y); g.stroke();
      g.lineWidth = 3; for (const p of [-20, -10, 10, 20]) { const w = 26, yy = y - p * 2.6; g.beginPath(); g.moveTo(-w, yy); g.lineTo(w, yy); g.stroke(); text(g, Math.abs(p), w + 16, yy, 17); }
      for (const a of [-60, -30, 0, 30, 60]) { const t = a / 57.3; g.lineWidth = 4; g.beginPath(); g.moveTo(Math.sin(t) * 98, -Math.cos(t) * 98); g.lineTo(Math.sin(t) * 84, -Math.cos(t) * 84); g.stroke(); }
      g.restore(); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(0, -82); g.lineTo(-8, -66); g.lineTo(8, -66); g.fill();
      g.strokeStyle = '#ffcf4a'; g.lineWidth = 7; g.beginPath(); g.moveTo(-58, 0); g.lineTo(-24, 0); g.lineTo(-24, 10); g.moveTo(58, 0); g.lineTo(24, 0); g.lineTo(24, 10); g.stroke(); g.fillStyle = '#ffcf4a'; g.fillRect(-4, -4, 8, 8);
    },
    altitude(g, s) {
      const a = Math.max(ft(s), 0); ticks(g, 50, 0, 2 * PI, 16, 5);
      for (const i of [0, 1, 2, 3, 7, 8, 9]) text(g, i, Math.sin(i * PI / 5) * 64, -Math.cos(i * PI / 5) * 64, 25);
      needle(g, a / 10000 * 2 * PI, 46, 9, '#ffcf4a'); needle(g, a / 1000 * 2 * PI, 84, 6); window_(g, Math.round(a / 10) * 10, 'feet');
    },
    heading(g, s) {
      g.save(); g.rotate(-face(s)); ticks(g, 36, 0, 2 * PI, 14, 3);
      ['N', '3', '6', 'E', '12', '15', 'S', '21', '24', 'W', '30', '33'].forEach((t, i) => { g.save(); g.rotate(i * PI / 6); text(g, t, 0, -65, i % 3 ? 21 : 28, i ? '#f6efdf' : '#ff7a62', 700); g.restore(); }); g.restore();
      g.fillStyle = '#ffcf4a'; g.beginPath(); g.moveTo(0, -97); g.lineTo(-9, -80); g.lineTo(9, -80); g.fill();
      text(g, String(Math.round(deg(face(s))) % 360 || 360).padStart(3, '0') + '°', 0, 0, 34, '#fff', 700);
    },
    climb(g, s) {
      // Zero points left; up is a climb. Fast jets get a scale that opens out near zero.
      const top = D.climb || 2, v = s.vs * .1969, f = v => { const x = Math.max(-1, Math.min(1, v / top)); return -PI / 2 + (top > 6 ? Math.sign(x) * Math.sqrt(Math.abs(x)) : x) * 2.5; };
      const lab = { 2: [1, 2], 6: [2, 4, 6], 30: [2, 10, 30] }[top], mark = (q, l, w) => { const a = f(q); g.lineWidth = w; g.beginPath(); g.moveTo(Math.sin(a) * 96, -Math.cos(a) * 96); g.lineTo(Math.sin(a) * (96 - l), -Math.cos(a) * (96 - l)); g.stroke(); };
      g.strokeStyle = '#f6efdf'; for (const q of { 2: [.5, 1.5], 6: [1, 3, 5], 30: [1, 5, 20] }[top]) { mark(q, 9, 2); mark(-q, 9, 2); } mark(0, 16, 4);
      text(g, 0, -66, 0, 25); for (const q of lab) { mark(q, 16, 4); mark(-q, 16, 4); for (const n of [q, -q]) text(g, q, Math.sin(f(n)) * 64, -Math.cos(f(n)) * 64, 23); }
      const say = Math.round(s.vs * 196.9 / 50) * 50; text(g, 'climb', 8, -29, 18, '#b4ccd1'); needle(g, f(v), 84, 6);
      g.fillStyle = '#1b2326'; g.fillRect(-6, -16, 92, 32); text(g, say > 0 ? '+' + say : say, 40, 1, Math.abs(say) > 9999 ? 26 : 30, '#fff', 700); text(g, 'ft/min', 8, 29, 18, '#b4ccd1');
    }
  };
  const SETS = { 3: ['speed', 'altitude', 'climb'], 4: ['speed', 'attitude', 'altitude', 'climb'], 5: ['speed', 'attitude', 'altitude', 'climb', 'heading'] };
  function gauges(s, dial_) {
    D = dial_;
    const c = $('gauges'); if (!c.clientWidth) return; fit(c);
    const g = c.getContext('2d'), W = c.width, H = c.height; g.clearRect(0, 0, W, H);
    const wide = c.clientWidth, n = wide >= 470 ? 5 : wide >= 340 ? 4 : 3, r = Math.min(H / 2, W / n / 2) * .97;
    SETS[n].forEach((k, i) => dial(g, W / 2 + (i - (n - 1) / 2) * Math.min(W / n, r * 2.12), H / 2, r, g => G[k](g, s)));
  }

  // Small map, north up, centred on the aircraft. The ground is painted a few rows a frame, wider when you are high or fast.
  const BN = 150; let base, todo = null, span = 14000;
  function paint(s) {
    const P = s.p, old = base; span = P[1] > 2600 || (s.tas || s.ias) > 190 ? 42000 : P[1] < 2200 && (s.tas || s.ias) < 170 ? 14000 : span;
    if (!todo && (!old || old.chart !== World.chart || old.span !== span || Math.hypot(P[0] - old.x, P[2] - old.z) > span * .3)) todo = { x: P[0], z: P[2], span, chart: World.chart, row: 0, h: new Float32Array(BN * BN), im: new ImageData(BN, BN) };
    if (todo && todo.chart !== World.chart) todo = null; if (!todo) return;
    const { x, z, h, im } = todo, st = todo.span * 1.9 / BN, home = !todo.chart, C = World.charts[todo.chart];
    const end = performance.now() + .8; for (let n = 0; (old && old.chart === todo.chart ? !n || performance.now() < end : n < 30) && todo.row < BN; n++) {
      const j = todo.row++; for (let i = 0; i < BN; i++) {
        const X = x + (i - BN / 2) * st, Z = z + (j - BN / 2) * st, k = j * BN + i, near = home && Math.abs(X) < World.HALF && Math.abs(Z) < World.HALF, p = World.toGlobe(C, X, Z); let y; if (near) { y = World.height(X, Z, 0); World.found.dry = .3; } else y = World.land(p); h[k] = y;
        let c; if (y < 0) { const q = Math.min(-y / 40, 1), ice = World.smooth(.955, .975, Math.abs(p[1])); c = [[40, 15, 215], [140, 90, 228], [156, 112, 235]].map(([a, b, w]) => a + (b - a) * q + (w - a) * ice); } else { const sh = 1 + World.clamp((y - (i ? h[k - 1] : y) + y - (j ? h[k - BN] : y)) / st * 1.6, -.35, .35); c = World.tint(p, y, 0, World.found.dry, 0).map(v => v * sh); }
        im.data.set([c[0], c[1], c[2], 255], k * 4);
      }
    }
    if (todo.row >= BN) { const c = document.createElement('canvas'); c.width = c.height = BN; c.getContext('2d').putImageData(im, 0, 0); base = { c, x, z, span: todo.span, chart: todo.chart }; todo = null; }
  }
  function map(s, target, rings, at, others = []) {
    const c = $('map'); if (!c.clientWidth) return; paint(s); const d = fit(c), g = c.getContext('2d'), W = c.width, tilt = World.north(s.p[0], s.p[2]);
    const k = W / span, X = x => W / 2 + (x - s.p[0]) * k, Y = z => W / 2 + (z - s.p[2]) * k; g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#0f5a70'; g.fillRect(0, 0, W, W); g.save(); g.translate(W / 2, W / 2); g.rotate(-tilt); g.translate(-W / 2, -W / 2); const w0 = base && base.span * 1.9 * k; if (base && base.chart === World.chart) g.drawImage(base.c, X(base.x) - w0 / 2, Y(base.z) - w0 / 2, w0, w0);
    for (const f of World.fields) { if (f.c !== World.chart) continue; g.strokeStyle = f.water ? '#ffb27a' : '#fff'; g.lineWidth = (f.big ? 2.4 : 3) * d; const l = Math.max(f.len / 2, 500); g.beginPath(); g.moveTo(X(f.x - f.dx * l), Y(f.z - f.dz * l)); g.lineTo(X(f.x + f.dx * l), Y(f.z + f.dz * l)); g.stroke(); }
    if (rings) rings.forEach((r, i) => { g.fillStyle = i < at ? '#ffffff55' : i === at ? '#ff4b33' : '#fff'; g.beginPath(); g.arc(X(r.x), Y(r.z), (i === at ? 4 : 2.4) * d, 0, 7); g.fill(); });
    for (const o of others) { g.fillStyle = o.foe ? '#ff4b33' : '#ffd23e'; g.strokeStyle = '#0008'; g.lineWidth = d; g.beginPath(); g.arc(World.clamp(X(o.x), 4 * d, W - 4 * d), World.clamp(Y(o.z), 4 * d, W - 4 * d), 4 * d, 0, 7); g.fill(); g.stroke(); }
    if (target) { const m = 7 * d, dx = X(target.x) - W / 2, dy = Y(target.z) - W / 2, q = Math.min(1, (W / 2 - m) / Math.max(Math.abs(dx), Math.abs(dy), 1)), cx = W / 2 + dx * q, cy = W / 2 + dy * q; g.strokeStyle = '#ff4b33'; g.lineWidth = 2.4 * d; g.beginPath(); g.arc(cx, cy, 6 * d, 0, 7); g.stroke(); }
    g.save(); g.translate(W / 2, W / 2); g.rotate(s.hdg); g.scale(d, d); g.fillStyle = '#d23c2a'; g.strokeStyle = '#fff'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(0, -10); g.lineTo(7, 7); g.lineTo(0, 3.5); g.lineTo(-7, 7); g.closePath(); g.fill(); g.stroke(); g.restore(); g.restore();
    // Heading, for phones held upright, where there is no room for the compass
    const w = 46 * d, h = 19 * d; g.fillStyle = '#0c3442e6'; g.fillRect((W - w) / 2, W - h, w, h); g.textAlign = 'center'; g.textBaseline = 'middle'; text(g, String(Math.round(deg(face(s))) % 360 || 360).padStart(3, '0') + '°', W / 2, W - h / 2 + d, 15 * d, '#fff', 700);
  }
  return { gauges, map };
})();
