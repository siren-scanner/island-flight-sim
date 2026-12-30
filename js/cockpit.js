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
    const kt = s.ias * 1.944, ft = s.p[1] * 3.281, vs = s.vs * 196.85, alt = String(Math.max(Math.round(ft / 20) * 20, 0)), hd = String(Math.round(true_(s)) % 360 || 360).padStart(3, '0');
    g.fillStyle = glass ? '#171b1e' : '#1d2123'; g.fillRect(0, 0, W, H);
    if (!glass) { const r = H * .4, y = H / 2, x = i => W * (.1 + i * .2); dial(g, x(0), y, r, 'KNOTS', kt / K.dial.max, String(Math.round(kt)), 14); g.fillStyle = '#54595b'; g.beginPath(); g.arc(x(1), y, r * 1.08, 0, 7); g.fill(); horizon(g, x(1), y, r * 2, r * 2, s, true); dial(g, x(2), y, r, 'FEET', ft % 1000 / 1000, alt, 10); g.fillStyle = '#54595b'; g.beginPath(); g.arc(x(3), y, r * 1.08, 0, 7); g.fill(); rose(g, x(3), y, r, s); dial(g, x(4), y, r, 'CLIMB', .5 + s.vs * .1969 / 4, String(Math.round(s.vs * 196.9 / 50) * 50), 8); return; }
    const scr = (x, w) => { g.fillStyle = '#05080a'; g.beginPath(); g.roundRect(x, H * .06, w, H * .88, 8); g.fill(); g.strokeStyle = '#3a4146'; g.lineWidth = 4; g.stroke(); };
    const w = W * .31; scr(W * .015, w); scr(W * .345, w); scr(W * .675, w); const c = W * .015 + w / 2, y = H * .48; horizon(g, c, y, w * .56, H * .62, s); box(g, W * .015 + w * .12, y, w * .2, H * .15, String(Math.round(kt)), H * .11); box(g, W * .015 + w * .88, y, w * .21, H * .15, alt, H * .1); g.fillStyle = '#e8eeee'; g.textAlign = 'center'; g.font = `700 ${H * .1}px ${F}`; g.fillText(hd + '°', c, H * .9);
    const n = K.engines || 2, m = W * .345; for (let i = 0; i < n; i++) { const X = m + w * (i + .5) / n, R = Math.min(w / n * .4, H * .2); g.lineWidth = R * .22; g.strokeStyle = '#2b3236'; g.beginPath(); g.arc(X, H * .34, R, 2.4, 6.9); g.stroke(); g.strokeStyle = s.rpm > .95 ? '#ffb03e' : '#7dffb0'; g.beginPath(); g.arc(X, H * .34, R, 2.4, 2.4 + 4.5 * Math.max(s.rpm, .02)); g.stroke(); g.fillStyle = '#fff'; g.font = `700 ${R * .62}px ${F}`; g.fillText(Math.round(s.rpm * 100), X, H * .34 + R * .2); }
    g.font = `600 ${H * .095}px ${F}`; g.textAlign = 'left'; g.fillStyle = '#b9c4c6'; g.fillText('FLAPS', m + w * .06, H * .7); g.fillText('CLIMB', m + w * .06, H * .86); if (K.vGear || K.floats) g.fillText('GEAR', m + w * .56, H * .7); g.textAlign = 'right'; g.fillStyle = '#fff'; g.fillText(Math.round(s.flapPos * 10) + '°', m + w * .5, H * .7); g.fillText(Math.round(vs / 50) * 50, m + w * .5, H * .86); if (K.vGear || K.floats) { g.fillStyle = s.gear > .95 ? '#7dffb0' : s.gear < .05 ? '#8d989b' : '#ffb03e'; g.fillText(s.gear > .95 ? 'DOWN' : s.gear < .05 ? 'UP' : '···', m + w * .96, H * .7); }
    rose(g, W * .675 + w / 2, H * .5, H * .39, s);
  }

  // ---------- the cabin ----------
  // o: w half-width of the windscreen, top and sill heights and z distance from the eyes; post thickness; colours; glass: screens instead of dials; open: no cabin
  function make(id, eye, o) {
    const K = Craft[id], g = new T.Group(); g.position.set(...eye); const add = (geo, mat, p = g) => { const m = new T.Mesh(geo, mat); m.castShadow = false; m.receiveShadow = false; m.renderOrder = -5; /* drawn first: whatever it hides need not be painted */ p.add(m); return m; };
    const map = grain(), wall = std({ color: o.wall || '#8f908a', map, side: T.DoubleSide }), seal = std({ color: '#101416', roughness: .7 }), shield = std({ color: o.shield || '#4b5258', map, roughness: 1 });
    if (!o.open) {
      const D = o.z, frame = (pts, outer, at, turn) => { // a wall with one window in it
        const s = rounded(outer, .02, new T.Shape()), hole = rounded(pts, .11); s.holes.push(hole); const p = new T.Group(); p.position.set(...at); const q = new T.Group(); q.rotation.y = turn; q.position.copy(p.position); p.position.set(0, 0, 0); q.add(p); g.add(q);
        add(new T.ExtrudeGeometry(s, { depth: .035, bevelEnabled: true, bevelSize: .008, bevelThickness: .008, bevelSegments: 2, curveSegments: 10 }), wall, p);
        const line = []; for (const v of hole.getPoints(8)) { const q = new T.Vector3(v.x, v.y, .042); if (!line.length || line[line.length - 1].distanceTo(q) > .012 && line[0].distanceTo(q) > .012) line.push(q); } add(new T.TubeGeometry(new T.CatmullRomCurve3(line, true, 'catmullrom', .1), 120, o.seal || .011, 6, true), seal, p);
      };
      const W = o.w, P = o.post, lo = o.sill, hi = o.top; frame([[-W, lo], [W, lo], [W * .93, hi], [-W * .93, hi]], [[-W - P, lo - .5], [W + P, lo - .5], [W + P, hi + .5], [-W - P, hi + .5]], [0, 0, -D], 0);
      for (const s of [-1, 1]) { const l = o.side || 1.1, f = pts => pts.map(([x, y]) => [s * x, y]), fix = a => s > 0 ? a : a.reverse(); frame(fix(f([[P, lo], [l, lo - .02], [l * .97, hi], [P * 1.3, hi]])), fix(f([[-.01, lo - .5], [l + .5, lo - .5], [l + .5, hi + .5], [-.01, hi + .5]])), [s * (W + P), 0, -D], -s * (o.turn || 1.02)); }
      // Roof lining and the glareshield over the instruments
      const roof = add(new T.BoxGeometry(W * 2.6, .04, D * 1.6), std({ color: o.roof || '#8b9294', map })); roof.position.set(0, hi + .16, -D * .25);
      if (o.glass) { const pan = canvas(512, 256), x = pan.getContext('2d'); x.fillStyle = '#24292d'; x.fillRect(0, 0, 512, 256); for (let i = 0; i < 16; i++) for (let j = 0; j < 6; j++) { x.fillStyle = '#0c0f11'; x.fillRect(12 + i * 31, 14 + j * 40, 20, 28); x.fillStyle = (i * 7 + j * 5) % 11 ? '#aeb7ba' : '#ffb03e'; x.fillRect(18 + i * 31, 18 + j * 40, 8, (i + j) % 3 ? 10 : 5); } const t = new T.CanvasTexture(pan); t.colorSpace = T.SRGBColorSpace; const m = add(new T.PlaneGeometry(.9, .42), std({ map: t })); m.position.set(0, hi + .1, -D * .42); m.rotation.x = 1.25; }
    }
    if (o.open) for (const s of [-1, 1]) { const m = add(new T.BoxGeometry(.03, 1, 2.2), std({ color: o.wall || '#5a6066', map })), r = add(new T.CylinderGeometry(.03, .03, 2.2, 10).rotateX(Math.PI / 2), std({ color: o.shield, map })); m.position.set(s * o.w * 1.12, o.dashY - .6, -(o.dash) + 1.12); r.position.set(s * o.w * 1.12, o.dashY - .1, -(o.dash) + 1.12); }
    const W = o.w, dz = o.dash ?? o.z * .86, dy = o.dashY ?? o.sill, sh = new T.Shape(); // glareshield: a soft hood, highest in the middle
    sh.moveTo(-W * 1.12, -.13); sh.lineTo(-W * 1.12, -.075); sh.quadraticCurveTo(-W * .8, -.012, -W * .45, 0); sh.lineTo(W * .45, 0); sh.quadraticCurveTo(W * .8, -.012, W * 1.12, -.075); sh.lineTo(W * 1.12, -.13); sh.quadraticCurveTo(W * .8, -.055, W * .45, -.045); sh.lineTo(-W * .45, -.045); sh.quadraticCurveTo(-W * .8, -.055, -W * 1.12, -.13); sh.closePath();
    const hood = add(new T.ExtrudeGeometry(sh, { depth: o.hood || .2, bevelEnabled: true, bevelSize: .014, bevelThickness: .02, bevelSegments: 4, curveSegments: 14 }), shield); hood.position.set(0, dy, -dz);
    const cv = canvas(1024, o.glass ? 256 : 224), cx = cv.getContext('2d'), tex = new T.CanvasTexture(cv); tex.colorSpace = T.SRGBColorSpace; tex.generateMipmaps = false; tex.minFilter = T.LinearFilter; const pw = o.panel || W * 1.35, ph = pw * cv.height / 1024, face = add(new T.PlaneGeometry(pw, ph), new T.MeshBasicMaterial({ map: tex })); face.position.set(0, dy - .06 - ph / 2, -dz + (o.hood || .2) - .05); face.rotation.x = -.18;
    const back = add(new T.BoxGeometry(W * 2.16, .9, .04), shield); back.position.set(0, dy - .5, -dz + (o.hood || .2) - .1); back.rotation.x = -.18;
    let next = 0; return { group: g, dashZ: eye[2] - dz + .03, tick(s, t) { if (t < next && next - t < 1) return; next = t + .1; draw(cx, 1024, cv.height, s, K, o.glass); tex.needsUpdate = true; } };
  }
  return { make };
})();
