// World data: island heights, airfields and obstacles. No rendering here, so it also runs in Node.
// Axes: x is east, y is up, z is south. Units are metres.
const World = (() => {
  const SIZE = 24000, N = 480, CELL = SIZE / N, HALF = SIZE / 2;

  const hash = (x, y) => {
    let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) | 0;
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
  };
  const noise = (x, y) => {
    const ix = Math.floor(x), iy = Math.floor(y), a = x - ix, b = y - iy;
    const u = a * a * a * (a * (a * 6 - 15) + 10), v = b * b * b * (b * (b * 6 - 15) + 10);
    const p = hash(ix, iy), q = hash(ix + 1, iy), r = hash(ix, iy + 1), s = hash(ix + 1, iy + 1);
    return (p + (q - p) * u + (r - p) * v + (p - q - r + s) * u * v) * 2 - 1;
  };
  const fbm = (x, y, o = 5) => {
    let s = 0, a = .5;
    for (let i = 0; i < o; i++) { s += a * noise(x, y); x = x * 2.03 + 17.1; y = y * 2.03 - 9.7; a *= .5; }
    return s;
  };
  const ridge = (x, y) => {
    let s = 0, a = .55;
    for (let i = 0; i < 5; i++) { const n = 1 - Math.abs(noise(x, y)) * 1.6; s += a * n * Math.abs(n); x = x * 2.1 + 5.3; y = y * 2.1 + 8.9; a *= .45; }
    return s;
  };
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

  // x, z, radius, peak height
  const islands = [
    [300, 300, 3000, 90], [-2600, -2300, 2900, 1050], [-600, -3900, 1900, 520],
    [6300, -5300, 2700, 420], [7900, -7300, 2000, 900],
    [-6900, 4300, 1700, 45], [-8600, 5900, 1200, 160],
    [5200, 4700, 1500, 330], [7000, 5900, 1100, 210], [3700, 6700, 700, 120],
    [-8600, -6900, 1500, 420], [1700, -8600, 1100, 640], [-2400, 7300, 900, 150], [9800, 200, 900, 190], [10000, -2700, 1500, 940]
  ];

  // Canyons you can fly through. path: corners in kilometres from an airfield (id), or on the home islands. wide: half the width of the floor, rim: how high the land
  // round it stands, both in metres. dry: colour of the rock, as for the continents
  const canyons = [
    { id: 'rift', name: 'Rift Canyon', at: 'home', wide: 125, rim: 330, path: [[-9.35, 1.5], [-9.4, .5], [-10.15, -.35], [-10, -1.5], [-9.15, -2.2], [-9.3, -3.3], [-10.05, -4], [-10, -5]] },
    { id: 'redgorge', name: 'Red Canyon', at: 'oasis', wide: 170, rim: 520, dry: .96, path: [[-9, 3], [-12, 4.4], [-14.5, 3.2], [-16.2, 1], [-19, .2], [-21, 2], [-23.6, 3.4], [-26, 1.6], [-27.6, -1], [-31, -1.6], [-34, .6], [-38, .2]] },
    { id: 'thunder', name: 'Thunder Canyon', at: 'mesa', wide: 150, rim: 560, dry: .86, path: [[9, -6], [12, -8.6], [13.4, -12], [16.6, -13.4], [18.4, -16.4], [22, -17], [24.6, -19.6], [25.4, -23], [29, -24.4], [32, -28], [36, -29]] },
    { id: 'icefjord', name: 'Ice Gorge', at: 'summit', wide: 140, rim: 600, path: [[-7, -8], [-8.6, -11], [-7.4, -14], [-4.6, -15.8], [-4.2, -19], [-7, -21], [-8.4, -24], [-6, -27], [-6.4, -31], [-9, -34]] },
    { id: 'emerald', name: 'Emerald Gorge', at: 'verde', wide: 135, rim: 440, path: [[-9, -10], [-7.4, -13], [-4, -14.4], [-1.6, -17], [1.6, -17.4], [4, -20], [7.6, -20.6], [9.6, -23.4], [13, -24.4], [15, -28], [19, -30]] }
  ];
  // Mountain ranges: [name, height, half width in kilometres, then latitude and longitude along the crest]
  const RANGES = [
    ['Aurelian Alps', 2300, 11, [21, -80], [19, -64], [24, -49], [35, -40]], ['Sunspire Range', 1900, 10, [3, 42], [-3, 54], [-6, 64], [-15, 71]], ['Nordmark Alps', 2700, 11, [64, 18], [67, 36], [58, 42], [45, 44]],
    ['Selva Highlands', 2100, 11, [-15, -58], [-24, -64], [-36, -68], [-45, -66]], ['Kaimana Cordillera', 2900, 13, [32, 150], [20, 160], [6, 159], [-10, 157], [-23, 163]], ['Tarn Peaks', 1800, 9, [28, 95], [33, 107]], ['Frozen Peaks', 2500, 12, [-79, 95], [-83, 170]]
  ];
  // A smooth line through some points, with one every `step` or so
  function curve(P, step) {
    const o = [], at = i => P[clamp(i, 0, P.length - 1)]; for (let i = 0; i < P.length - 1; i++) { const a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2), n = Math.max(1, Math.ceil(Math.hypot(...c.map((v, q) => v - b[q])) / step)); for (let k = 0; k < n; k++) { const t = k / n; o.push(b.map((v, q) => v + .5 * t * (c[q] - a[q] + t * (2 * a[q] - 5 * v + 4 * c[q] - d[q] + t * (3 * (v - c[q]) + d[q] - a[q]))))); } }
    o.push(at(P.length - 1)); return o;
  }
  // A line made quick to search: how far a place is from it, and how far along. All in units of the points given.
  function trail(pts, reach) {
    const len = [0]; for (let i = 1; i < pts.length; i++) len.push(len[i - 1] + Math.hypot(...pts[i].map((v, q) => v - pts[i - 1][q])));
    const parts = []; for (let i = 0; i < pts.length - 1; i += 10) { const l = pts.slice(i, i + 11), c = l[0].map((_, q) => l.reduce((a, p) => a + p[q], 0) / l.length); parts.push({ i, n: l.length - 1, c, r: Math.max(...l.map(p => Math.hypot(...p.map((v, q) => v - c[q])))) }); }
    const r = { pts, len, total: len[len.length - 1], d: 0, s: 0 };
    r.near = (x, y, z) => {
      let best = reach, at = -1, first = null, m = 1e18; for (const g of parts) { const a = x - g.c[0], b = y - g.c[1], c = z - g.c[2]; g.q = a * a + b * b + c * c; if (g.q < m) { m = g.q; first = g; } }
      for (let k = -1; k < parts.length; k++) { // the likeliest stretch first, so most of the others can be skipped
        const g = k < 0 ? first : parts[k]; if (k >= 0 && g === first || g.q > (best + g.r) ** 2) continue; const a = x - g.c[0], b = y - g.c[1], c = z - g.c[2];
        for (let i = g.i; i < g.i + g.n; i++) { const p = pts[i], q = pts[i + 1], ux = q[0] - p[0], uy = q[1] - p[1], uz = q[2] - p[2], L = len[i + 1] - len[i], t = clamp(((x - p[0]) * ux + (y - p[1]) * uy + (z - p[2]) * uz) / (L * L), 0, 1), d = Math.hypot(x - p[0] - ux * t, y - p[1] - uy * t, z - p[2] - uz * t); if (d < best) { best = d; at = len[i] + t * L; } }
      } if (at < 0) return false; r.d = best; r.s = at; return true;
    }; return r;
  }
  // Raise the land round a canyon and cut the canyon into it. y: the land as it was, d: metres from the middle, s: metres along, all: its whole length, n and m: rough ground, from -1 to 1
  function gorge(g, y, d, s, all, n, m) {
    const end = Math.min(s, all - s), short = g.at === 'home' ? 420 : 1500, lift = smooth(short * .1, short, end) * (1 - smooth(2000, 7600, d)); if (g.at !== 'home') y += Math.max(g.rim + m * 90 + n * 25 - y, 0) * lift;
    const w = g.wide * (1 + .22 * sin(s / 900 + g.wide)), bank = d < 34 ? -9 : -9 + 15 * smooth(34, 92, d) + 6 * smooth(90, w + 60, d); if (y < bank) return y;
    const e = d + n * 46 * smooth(w * .7, w * 1.4, d), steep = (190 + m * 150) * Math.max(1, (y - bank) / 480), t = clamp((e - w) / steep, 0, 1), up = clamp(t - sin(t * 6 * PI) / (6 * PI) * .85, 0, 1), cut = smooth(-1, short * .5, end); // three ledges on the way up
    return y + (bank + (y - bank) * up - y) * cut;
  }
  // The planet: a small one, 200 km from centre to surface. Every place is a direction from its centre, [x, y, z] with y towards the north pole.
  const R = 200000, { sin, cos, hypot, atan2, sqrt, abs, PI } = Math, RAD = PI / 180;
  const dir = (lat, lon) => [cos(lat * RAD) * sin(lon * RAD), sin(lat * RAD), cos(lat * RAD) * cos(lon * RAD)];
  const latlon = p => [Math.asin(clamp(p[1], -1, 1)) / RAD, atan2(p[0], p[2]) / RAD];
  // Flying, building and drawing happen on flat charts, each touching the globe at one point. x, z on a chart is a distance and a direction from
  // that point. There is one round every group of airfields, and a mesh of others between them; main.js moves the game from chart to chart.
  const chartAt = (lat, lon) => ({ lat, lon, c: dir(lat, lon), e: [cos(lon * RAD), 0, -sin(lon * RAD)], n: [-sin(lat * RAD) * sin(lon * RAD), cos(lat * RAD), -sin(lat * RAD) * cos(lon * RAD)] });
  function toGlobe(C, x, z) {
    const d = hypot(x, z), a = d / R, k = d > 1e-9 ? sin(a) / d : 1 / R, m = cos(a), { c, e, n } = C;
    return [c[0] * m + (e[0] * x - n[0] * z) * k, c[1] * m + (e[1] * x - n[1] * z) * k, c[2] * m + (e[2] * x - n[2] * z) * k];
  }
  function toChart(C, p) {
    const { c, e, n } = C, x = p[0] * e[0] + p[1] * e[1] + p[2] * e[2], y = p[0] * n[0] + p[1] * n[1] + p[2] * n[2], m = p[0] * c[0] + p[1] * c[1] + p[2] * c[2], l = sqrt(x * x + y * y), k = l > 1e-9 ? atan2(l, m) / l * R : R;
    return [x * k, -y * k];
  }

  const regions = [
    { id: 'home', name: 'Meridian Islands', lat: 0, lon: 0 },
    // big: an international airport with two runways. town: houses, or towers where tall is set. isle: makes an island of that size in radians
    { id: 'aurelia', port: 'Aurelia Capital', lat: 38.63, lon: -63.94, elev: 40, big: 1, town: 260, tall: 1 },
    { id: 'cedar', port: 'Cedar Falls', lat: 9.96, lon: -52.43, elev: 38, hdg: 30, len: 1500, wid: 32, town: 90 },
    { id: 'khepri', port: 'Khepri International', lat: -10.57, lon: 33.59, elev: 31, big: 1, town: 260, tall: 1 },
    { id: 'oasis', port: 'Red Oasis', lat: -22.98, lon: 53.01, elev: 46, hdg: 140, len: 1600, wid: 32, town: 60 },
    { id: 'frost', port: 'Frosthaven', lat: 49.27, lon: 24.86, elev: 34, hdg: 90, len: 2800, wid: 45, town: 130 },
    { id: 'summit', port: 'North Summit', lat: 60.43, lon: 60.56, elev: 41, hdg: 20, len: 1200, wid: 28, town: 40 },
    { id: 'verde', port: 'Rio Verde', lat: -28.64, lon: -42.55, elev: 36, hdg: 60, len: 2800, wid: 45, town: 150 },
    { id: 'southcape', port: 'South Cape', lat: -48.11, lon: -53.9, elev: 33, hdg: 160, len: 1300, wid: 30, town: 50 },
    { id: 'kaimana', port: 'Kaimana Gateway', lat: -1.83, lon: -173.56, elev: 32, big: 1, town: 260, tall: 1 },
    { id: 'mesa', port: 'Mesa West', lat: 8.56, lon: 142.26, elev: 45, hdg: 90, len: 2800, wid: 45, town: 100 },
    { id: 'tarn', port: 'Tarn Field', lat: 11.85, lon: 101.86, elev: 28, hdg: 120, len: 1500, wid: 32, town: 90 },
    { id: 'polar', port: 'Polar Station', lat: -75.33, lon: 16.21, elev: 47, hdg: 90, len: 2600, wid: 45, town: 24 },
    { id: 'tern', name: 'Tern Island', port: 'Tern Island', lat: 7, lon: -16, elev: 8, hdg: 70, len: 1100, wid: 28, town: 30, isle: .024, fall: 700 },
    { id: 'lagoon', name: 'Blue Lagoon', port: 'Blue Lagoon', lat: -13, lon: 13, hdg: 90, len: 1500, wid: 70, water: 1, town: 40, isle: .034, peak: 90, fall: 420 },
    // mil: a military base, south of its runway
    { id: 'kestrel', name: 'Kestrel Island', port: 'Kestrel Air Base', lat: 4.6, lon: 8.6, elev: 12, mil: 1, isle: .03, peak: 170, fall: 900 },
    { id: 'sandhawk', port: 'Fort Sandhawk', lat: -29.5, lon: 33.5, elev: 45, mil: 1 },
    { id: 'icewatch', port: 'Icewatch Air Base', lat: 42, lon: 45, elev: 51, mil: 1 },
    { id: 'longreach', port: 'Longreach Air Base', lat: 24.5, lon: 147, elev: 54, mil: 1 },
    { id: 'greenwood', port: 'Greenwood Air Base', lat: -29, lon: -59, elev: 28, mil: 1 }
  ];
  const HOME = regions[0]; canyons[0].line = trail(curve(canyons[0].path.map(([x, z]) => [x * 1000, 0, z * 1000]), 110), 2600);
  const fields = [
    { id: 'maren', name: 'Port Maren', x: 700, z: 500, hdg: 0, len: 1300, wid: 32, elev: 14 },
    { id: 'stonehook', name: 'Stonehook', x: 5900, z: -5000, hdg: 50, len: 850, wid: 24, elev: 215 },
    { id: 'lantern', name: 'Lantern Key', x: -6900, z: 4200, hdg: 100, len: 750, wid: 22, elev: 9 },
    // The international airport: two parallel runways on reclaimed land. lo and hi: how far the level ground reaches to the left and right
    { id: 'intl', name: 'Meridian International', x: 0, z: 9150, hdg: 90, len: 3000, wid: 46, elev: 8, lo: -170, hi: 1070, side: 'L', big: 1 },
    { id: 'intl', name: 'Meridian International', x: 0, z: 10050, hdg: 90, len: 3000, wid: 46, elev: 8, lo: -1070, hi: 170, side: 'R', big: 1, twin: 1 },
    // Seaplane base: a buoyed lane of open water
    { id: 'coral', name: 'Coral Bay', x: 800, z: 3800, hdg: 90, len: 1400, wid: 70, elev: 0, water: 1 }
  ];
  regions.forEach((g, i) => { // c: the chart a field is on
    Object.assign(g, chartAt(g.lat, g.lon), { chart: i, obstacles: [], blocks: [] });
    if (!i) return fields.forEach(f => { f.c = 0; });
    const f = { id: g.id, name: g.port, x: 0, z: 0, hdg: g.hdg || 90, len: g.len || 3000, wid: g.wid || 46, elev: g.elev, c: i, ...g.mil ? { mil: 1, lo: -170, hi: 960 } : {} };
    if (g.big) fields.push({ ...f, z: -450, lo: -170, hi: 1070, side: 'L', big: 1 }, { ...f, z: 450, lo: -1070, hi: 170, side: 'R', big: 1, twin: 1 }); else fields.push({ ...f, water: g.water, elev: g.water ? 0 : f.elev });
  });
  for (const f of fields) {
    const h = f.hdg * Math.PI / 180;
    // Runways are numbered by the compass heading you fly, in tens of degrees; with two side by side, L and R tell them apart
    const num = d => String(Math.round(((d % 360) + 360) % 360 / 10) || 36).padStart(2, '0');
    f.num = num(f.hdg) + (f.side || ''); f.back = num(f.hdg + 180) + (f.side ? f.side === 'L' ? 'R' : 'L' : '');
    f.dx = Math.sin(h); f.dz = -Math.cos(h); f.rx = Math.cos(h); f.rz = Math.sin(h);
  }
  // Position relative to a runway: along (from its centre, in its heading) and across (to the right).
  const local = (f, x, z) => {
    const a = x - f.x, b = z - f.z;
    return { along: a * f.dx + b * f.dz, across: a * f.rx + b * f.rz };
  };
  const fieldDist = (f, x, z) => {
    const l = local(f, x, z);
    return Math.hypot(Math.max(Math.abs(l.along) - f.len / 2 - 120, 0), Math.max(l.across - (f.hi || 130), (f.lo || -130) - l.across, 0));
  };

  function raw(x, z) {
    const wx = x + fbm(x / 2300, z / 2300, 4) * 1100, wz = z + fbm(x / 2300 + 40, z / 2300 - 30, 4) * 1100;
    let m = -1, h = 0;
    for (const [ix, iz, r, peak] of islands) {
      const e = 1 - Math.hypot(wx - ix, wz - iz) / r;
      m = Math.max(m, e);
      if (e > 0) h += Math.pow(e, 1.45) * peak * (.55 + .95 * ridge(x / 1500 + ix, z / 1500));
    }
    m += fbm(x / 700, z / 700, 4) * .1;
    // Rift Island: a tall block of land with a canyon from end to end
    const rift = canyons[0].line.near(x, 0, z), rd = rift ? canyons[0].line.d : 0, rs = canyons[0].line.s; if (rift) { const e = 1 - Math.hypot(rd + fbm(x / 800, z / 800, 3) * 420, 0) / 1450; if (e > m) m = e; if (e > 0) h += canyons[0].rim * smooth(0, .3, e) * (1 + fbm(x / 600 + 7, z / 600, 4) * .8); }
    let y = m > 0 ? 3 + Math.min(m * 90, 10) + Math.max(h, 0) * smooth(0, .2, m) + fbm(x / 420, z / 420, 4) * 14 * smooth(.05, .3, m) : m * 190 + 3;
    if (rift) y = gorge(canyons[0], y, rd, rs, canyons[0].line.total, noise(x / 230, z / 230), 0);
    for (const f of fields) {
      if (f.c) continue; const w = 1 - smooth(0, 620, fieldDist(f, x, z));
      if (f.water) y += Math.min(0, -14 - y) * w; else y += (f.elev - y) * w;
    }
    return y;
  }

  const H = new Float32Array((N + 1) * (N + 1));
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) H[j * (N + 1) + i] = raw(i * CELL - HALF, j * CELL - HALF);

  // ---------- the rest of the planet ----------
  const h3 = (x, y, z) => { let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 1440662683) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967295; };
  function n3(x, y, z) {
    const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), a = x - i, b = y - j, c = z - k, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b), w = c * c * (3 - 2 * c);
    const p = h3(i, j, k), q = h3(i, j + 1, k), r = h3(i, j, k + 1), s = h3(i, j + 1, k + 1);
    const l = p + (h3(i + 1, j, k) - p) * u, m = q + (h3(i + 1, j + 1, k) - q) * u, n = r + (h3(i + 1, j, k + 1) - r) * u, o = s + (h3(i + 1, j + 1, k + 1) - s) * u, d = l + (m - l) * v;
    return (d + (n + (o - n) * v - d) * w) * 2 - 1;
  }
  const f3 = (p, f, o, k = 0) => { let s = 0, a = .5, x = p[0] * f + k, y = p[1] * f - k, z = p[2] * f + k * .7; for (let i = 0; i < o; i++) { s += a * n3(x, y, z); x = x * 2.03 + 7.1; y = y * 2.03 - 3.7; z = z * 2.03 + 1.9; a *= .5; } return s; };
  // Continents: centre, size in radians, highest peaks, how dry (0 jungle, 1 desert). Then loose islands, scattered but always the same.
  const lands = [
    ['Aurelia', 30, -58, .5, 900, .33], ['Khepri', -14, 50, .52, 700, .88], ['Nordmark', 55, 40, .42, 1500, .3], ['Selva', -34, -52, .46, 800, .06],
    ['Kaimana', 8, 158, .62, 1250, .62], ['Tarn', 22, 104, .3, 1000, .42], ['Antara', -87, 60, .36, 1300, .3], ['Borealis', 88, 0, .16, 60, .3]
  ].map(([name, lat, lon, r, peak, dry]) => ({ name, p: dir(lat, lon), r, peak, dry, big: 1 }));
  (() => {
    let q = 11; const rn = () => { q = (q * 16807) % 2147483647; return q / 2147483647; }, near = (p, a) => Math.acos(clamp(p[0] * a[0] + p[1] * a[1] + p[2] * a[2], -1, 1));
    const put = (p, r, peak) => { if (near(p, HOME.c) > .19 + r) lands.push({ p, r, peak, dry: .35 + rn() * .3 }); };
    for (let i = 0; i < 44; i++) { // chains and clusters
      const y = rn() * 1.8 - .9, a = rn() * 6.28318, l = sqrt(1 - y * y), n = 2 + (rn() * 4 | 0), t = rn() * 6.28; let p = [l * sin(a), y, l * cos(a)];
      for (let k = 0; k < n; k++) { put(p, .012 + rn() ** 2 * .05, 120 + rn() * 900); const s = .05 + rn() * .05, w = t + rn() - .5, e = [p[2], 0, -p[0]], m = hypot(...e) || 1, up = [0, 1, 0]; p = p.map((v, i) => v + e[i] / m * cos(w) * s + up[i] * sin(w) * s); const d = hypot(...p); p = p.map(v => v / d); }
    }
    for (const g of regions) if (g.isle) lands.push({ p: g.c, r: g.isle, peak: g.peak ?? 140, dry: .4 });
  })();
  // Canyons and ranges elsewhere, as lines on the globe. sights: named places for the world map
  for (const g of canyons) { const i = g.chart = regions.findIndex(q => q.id === g.at); if (i) g.line = trail(curve(g.path.map(([x, z]) => [x * 1000, z * 1000]), 220).map(([x, z]) => toGlobe(regions[i], x, z)), 7700 / R); }
  const ranges = RANGES.map(([name, high, wide, ...l]) => { const to = p => { const d = hypot(...p); return p.map(v => v / d); }, line = trail(curve(l.map(q => dir(...q)), .02).map(to), wide * 1000 / R); return { name, high, wide: wide * 1000, line }; });
  const all = [...canyons.filter(g => g.chart), ...ranges]; for (const o of all) { const P = o.line.pts, c = [0, 1, 2].map(q => P.reduce((a, p) => a + p[q], 0)), l = hypot(...c); o.c = c.map(v => v / l); o.far = Math.cos(Math.max(...P.map(p => Math.acos(clamp(p[0] * o.c[0] + p[1] * o.c[1] + p[2] * o.c[2], -1, 1)))) + (o.wide > 5000 ? o.wide : 7800) / R); }
  const mouth = g => g.chart ? g.line.pts[2] : toGlobe(HOME, g.line.pts[0][0], g.line.pts[0][2]);
  const sights = [...canyons.map(g => ({ n: g.name, p: mouth(g), canyon: 1 })), ...ranges.map(r => ({ n: r.name, p: r.line.pts[r.line.pts.length >> 1] }))];
  // Every so often along a canyon: a place on its own chart in the middle of the river, and the way it runs there
  function along(g, s) { const { pts, len } = g.line, k = g.chart ? R : 1, spot = v => { v = clamp(v / k, 0, g.line.total); let i = 1; while (i < len.length - 1 && len[i] < v) i++; const t = (v - len[i - 1]) / (len[i] - len[i - 1]), p = pts[i - 1].map((a, q) => a + (pts[i][q] - a) * t); return g.chart ? toChart(regions[g.chart], p) : [p[0], p[2]]; }, [x, z] = spot(s), a = spot(s - 150), b = spot(s + 150); return { x, z, dx: b[0] - a[0], dz: b[1] - a[1] }; }
  const span = g => g.line.total * (g.chart ? R : 1);
  const COUNT = lands.length, LX = new Float64Array(COUNT * 4); lands.forEach((l, i) => LX.set([...l.p, l.r], i * 4));

  const out = { h: 0, dry: 0, peak: 0, name: '' }; // what land() finds besides the height
  function land(p) {
    const wx = f3(p, 3.4, 4) * .5, wy = f3(p, 3.4, 4, 31) * .5, wz = f3(p, 3.4, 4, 57) * .5;
    let best = -9, who = 0; for (let i = 0, k = 0; i < COUNT; i++, k += 4) { // how far inside the nearest coast, in radians
      const r = LX[k + 3], m = r > .12 ? 1 : r * 1.5, x = p[0] + wx * m - LX[k], y = p[1] + wy * m - LX[k + 1], z = p[2] + wz * m - LX[k + 2], d = r - sqrt(x * x + y * y + z * z); if (d > best) { best = d; who = i; }
    }
    const L = lands[who]; best += f3(p, 42, 4, 9) * Math.min(.05, L.r * .5); const D = best * R; out.dry = L.dry; out.peak = L.peak;
    let y; if (D < 0) y = 2 + Math.max(D * .03, -240); else {
      let clear = 1; for (let i = 1; i < regions.length; i++) { const c = regions[i].c, q = p[0] * c[0] + p[1] * c[1] + p[2] * c[2]; if (q > .9965) clear = Math.min(clear, smooth(7500, 16000, Math.acos(Math.min(q, 1)) * R)); } // no new mountains in the way of an airfield
      const hills = f3(p, 170, 3, 4), in_ = smooth(0, 5000, D), rough = smooth(-.12 - .2 * clear, .22 - .14 * clear, f3(p, 8, 3, 77)) * (L.big ? smooth(1500, 16000, D) : smooth(200, L.r * R * .55, D));
      let m = 0; if (rough > .01) { let a = .55, x = p[0] * 26, u = p[1] * 26, z = p[2] * 26; for (let i = 0; i < 5; i++) { const n = 1 - abs(n3(x, u, z)) * 1.6; m += a * n * abs(n); x = x * 2.1 + 5.3; u = u * 2.1 + 8.9; z = z * 2.1 + 2.7; a *= .45; } }
      y = 2 + Math.min(D * .02, 9) + in_ * (28 + f3(p, 30, 3, 15) * 60 + hills * 46) + Math.max(m, 0) * rough * L.peak * (1 + .25 * clear) + f3(p, 520, 2, 3) * 9 * in_;
      if (clear > 0) for (const r of ranges) if (p[0] * r.c[0] + p[1] * r.c[1] + p[2] * r.c[2] > r.far && r.line.near(p[0], p[1], p[2])) { // peaks along the crest, foothills to the sides
        const t = 1 - r.line.d * R / r.wide; let q = 0, a = .55, x = p[0] * 44 + 3, u = p[1] * 44, z = p[2] * 44; for (let i = 0; i < 5; i++) { const n = 1 - abs(n3(x, u, z)) * 1.7; q += a * n * abs(n); x = x * 2.1 + 5.3; u = u * 2.1 + 8.9; z = z * 2.1 + 2.7; a *= .46; }
        y += r.high * clear * smooth(0, 7000, D) * smooth(0, 1, t) * smooth(-.02, .12, Math.min(r.line.s, r.line.total - r.line.s)) * (.24 + .76 * Math.max(q, 0) * (.65 + .35 * t));
      }
      if (y < 3) y = 3 + (y - 3) * .1;
      for (const g of canyons) if (g.chart && p[0] * g.c[0] + p[1] * g.c[1] + p[2] * g.c[2] > g.far && g.line.near(p[0], p[1], p[2])) { const d = g.line.d * R; y = gorge(g, y, d, g.line.s * R, g.line.total * R, n3(p[0] * 850, p[1] * 850, p[2] * 850), f3(p, 150, 3, 63)); if (g.dry) out.dry += (g.dry - out.dry) * (1 - smooth(2500, 7000, d)); }
    }
    for (let i = 1; i < regions.length; i++) { // level ground, or open water, round the airfields
      const g = regions[i]; if (p[0] * g.c[0] + p[1] * g.c[1] + p[2] * g.c[2] < .9985) continue; const [x, z] = toChart(g, p);
      for (const f of fields) if (f.c === i) { const w = 1 - smooth(0, g.fall || 2600, fieldDist(f, x, z)); if (f.water) y += Math.min(0, -14 - y) * w; else y += (f.elev - y) * w; }
    }
    return out.h = y;
  }
  const farm3 = (p, h, sl) => smooth(12, 20, h) * (1 - smooth(150, 230, h)) * (1 - smooth(.06, .14, sl)) * smooth(.0, .12, f3(p, 24, 3, 21)) * smooth(.12, .3, warmth(p, h)) * (1 - smooth(.55, .75, out.dry));
  const warmth = (p, h) => clamp(1.1 - Math.pow(abs(p[1]), 2.6) * 1.25 - h / 2600 + n3(p[0] * 9, p[1] * 9, p[2] * 9) * .06, 0, 1);
  // Ground colour, red green blue 0-255 as on a screen. Call after land() at the same place: sl is the slope, n some local variety from -1 to 1
  const PAL = { sand: [227, 207, 156], wet: [169, 154, 109], grass: [111, 148, 64], dryG: [163, 160, 78], wood: [51, 89, 47], jungle: [38, 92, 38], savanna: [188, 164, 88], desert: [222, 178, 112], red: [190, 118, 74], rock: [125, 115, 106], tundra: [132, 134, 104], snow: [244, 247, 250] };
  function tint(p, h, sl, dry, n) {
    const c = [0, 0, 0], set = a => { c[0] = a[0]; c[1] = a[1]; c[2] = a[2]; }, mix = (a, t) => { if (t > 0) for (let i = 0; i < 3; i++) c[i] += (a[i] - c[i]) * t; }, w = warmth(p, h), d = clamp(dry + f3(p, 11, 2, 41) * .35, 0, 1);
    set(PAL.grass); mix(PAL.dryG, clamp(.3 + n + d * .4, 0, 1)); mix(PAL.savanna, smooth(.45, .65, d + n * .1)); mix(PAL.desert, smooth(.66, .82, d + n * .08)); mix(PAL.red, smooth(.7, .9, d) * smooth(0, .5, n + h / 900));
    mix(PAL.wood, (1 - smooth(.4, .6, d)) * smooth(-.1, .35, n + h / 700) * .85); mix(PAL.jungle, (1 - smooth(.22, .4, d)) * smooth(.7, .85, w) * .85);
    mix(PAL.tundra, 1 - smooth(.24, .42, w)); mix(PAL.rock, Math.max(smooth(480, 760, h + n * 160), smooth(.5, .8, sl)) * (d > .7 ? .45 : 1)); mix(PAL.snow, Math.max(1 - smooth(.1, .2, w + n * .05), smooth(.5, .42, w) * smooth(700, 900, h + n * 100)) * (1 - smooth(.9, 1.4, sl)));
    if (w > .16) { mix(PAL.sand, 1 - smooth(3.5, 7.5, h + n * 3)); mix(PAL.wet, 1 - smooth(-.5, 1.6, h)); } return c;
  }

  // The planet's faces: a cube blown up into a ball, each face a grid of squares about 51 m across at the finest level. [outwards, along, down]
  const FACES = [[[0, 0, 1], [1, 0, 0], [0, -1, 0]], [[0, 0, -1], [-1, 0, 0], [0, -1, 0]], [[1, 0, 0], [0, 0, -1], [0, -1, 0]], [[-1, 0, 0], [0, 0, 1], [0, -1, 0]], [[0, 1, 0], [1, 0, 0], [0, 0, 1]], [[0, -1, 0], [1, 0, 0], [0, 0, -1]]];
  const FINE = 24 * 256; // squares along a face
  function onFace(f, a, b) { // a, b from 0 to 1
    const [n, u, v] = FACES[f], s = Math.tan((a - .5) * PI / 2), t = Math.tan((b - .5) * PI / 2), l = 1 / sqrt(1 + s * s + t * t); return [(n[0] + u[0] * s + v[0] * t) * l, (n[1] + u[1] * s + v[1] * t) * l, (n[2] + u[2] * s + v[2] * t) * l];
  }
  function faceOf(p) {
    const x = abs(p[0]), y = abs(p[1]), z = abs(p[2]), f = z >= x && z >= y ? (p[2] > 0 ? 0 : 1) : x >= y ? (p[0] > 0 ? 2 : 3) : p[1] > 0 ? 4 : 5, [n, u, v] = FACES[f], d = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], m = d(p, n);
    return [f, Math.atan(d(p, u) / m) * 2 / PI + .5, Math.atan(d(p, v) / m) * 2 / PI + .5];
  }
  let known = new Map();
  const knot = (f, i, j) => { const k = (f * 8192 + i) * 8192 + j; let h = known.get(k); if (h === undefined) { if (known.size > 20000) known.clear(); known.set(k, h = land(onFace(f, i / FINE, j / FINE))); } return h; };
  function ground(P) { // exact height of the drawn triangle, so wheels meet the ground you see
    const [f, a, b] = faceOf(P), gx = a * FINE, gz = b * FINE, i = Math.min(gx | 0, FINE - 1), j = Math.min(gz | 0, FINE - 1), u = gx - i, v = gz - j, q = knot(f, i + 1, j), r = knot(f, i, j + 1);
    if (u + v <= 1) { const p = knot(f, i, j); return p + u * (q - p) + v * (r - p); } const s = knot(f, i + 1, j + 1); return s + (1 - u) * (r - s) + (1 - v) * (q - s);
  }

  const charts = regions.slice(); // the airfields' charts first, then an even spread over the whole globe
  for (let i = 0; i < 260; i++) { const y = 1 - (i + .5) / 130, a = i * 2.399963; charts.push(chartAt(Math.asin(y) / RAD, (a / RAD) % 360)); }
  let cur = 0; // the chart in use
  // The best chart for a place: stay on this one while it fits well
  function settle(x, z) {
    const g = cur < regions.length, d = hypot(x, z); if (g && d < 34000) return cur; const p = toGlobe(charts[cur], x, z), far = i => { const c = charts[i].c; return Math.acos(clamp(p[0] * c[0] + p[1] * c[1] + p[2] * c[2], -1, 1)) * R; };
    for (let i = 0; i < regions.length; i++) if (i !== cur && far(i) < 27000) return i; if (!g && d < 40000) return cur;
    let b = cur, m = 1e9; for (let i = regions.length; i < charts.length; i++) { const v = far(i); if (v < m) { m = v; b = i; } } return b;
  }
  // A place on chart A as seen on chart B, and how far headings turn between the two
  function across(A, B, x, z) { if (A === B) return [x, z, 0]; const a = toChart(charts[B], toGlobe(charts[A], x, z)), b = toChart(charts[B], toGlobe(charts[A], x, z - 60)); return [a[0], a[1], atan2(b[0] - a[0], a[1] - b[1])]; }
  const spin = (v, t) => { const [x, , z] = v; v[0] = x * cos(t) - z * sin(t); v[2] = x * sin(t) + z * cos(t); return v; };
  // Move something that flies ({ p, v, q }) from one chart to another
  function carry(o, A, B) { if (A === B) return 0; const [x, z, t] = across(A, B, o.p[0], o.p[2]); o.p[0] = x; o.p[2] = z; if (o.v) spin(o.v, t); if (o.q) { const s = sin(-t / 2), c = cos(t / 2), [a, b, d, w] = o.q; o.q = [c * a + s * d, c * b + s * w, c * d - s * a, c * w - s * b]; } return t; }
  // Where true north points on the chart at a place, as a chart heading. At an airfield it is straight up the chart.
  function north(x, z) { if (!cur && abs(x) < 30000 && abs(z) < 30000) return 0; const p = toGlobe(charts[cur], x, z), q = [-p[0] * p[1], 1 - p[1] * p[1], -p[2] * p[1]], l = hypot(...q); if (l < 1e-6) return 0; const b = toChart(charts[cur], p.map((v, i) => v * cos(3e-4) + q[i] / l * sin(3e-4))); return atan2(b[0] - x, z - b[1]); }
  // Great circle from one place to another: metres, and the compass heading to set off on
  function course(a, b) {
    const m = clamp(a[0] * b[0] + a[1] * b[1] + a[2] * b[2], -1, 1), t = b.map((v, i) => v - a[i] * m), n = [-a[0] * a[1], 1 - a[1] * a[1], -a[2] * a[1]], l = hypot(...n) || 1, e = [a[2], 0, -a[0]], k = hypot(...e) || 1;
    return { d: Math.acos(m) * R, hdg: (atan2((t[0] * e[0] + t[2] * e[2]) / k, (t[0] * n[0] + t[1] * n[1] + t[2] * n[2]) / l) + 2 * PI) % (2 * PI) };
  }
  const here = s => toGlobe(charts[cur], s.p[0], s.p[2]);
  const place = f => toGlobe(charts[f.c], f.x, f.z);
  function region(p) { // the name of the land or sea at a place
    let b = -9, n = ''; if (Math.acos(clamp(p[0] * HOME.c[0] + p[1] * HOME.c[1] + p[2] * HOME.c[2], -1, 1)) < .07) return HOME.name;
    for (const l of lands) if (l.name) { const d = l.r + .06 - hypot(p[0] - l.p[0], p[1] - l.p[1], p[2] - l.p[2]); if (d > b) { b = d; n = l.name; } }
    if (b > 0) return n; for (const g of regions) if (g.isle && hypot(...p.map((v, i) => v - g.c[i])) < .08) return g.name; return 'open sea';
  }

  // Exact height of the drawn triangle, so wheels meet the ground you see. x, z on chart c, normally the one in use.
  function height(x, z, c = cur) {
    if (c) return ground(toGlobe(charts[c], x, z));
    const gx = (x + HALF) / CELL, gz = (z + HALF) / CELL;
    if (!(gx >= 0 && gz >= 0 && gx < N && gz < N)) return ground(toGlobe(HOME, x, z));
    const i = gx | 0, j = gz | 0, a = gx - i, b = gz - j, k = j * (N + 1) + i;
    const p = H[k], q = H[k + 1], r = H[k + N + 1], s = H[k + N + 2];
    return a + b <= 1 ? p + a * (q - p) + b * (r - p) : s + (1 - a) * (r - s) + (1 - b) * (q - s);
  }
  const slope = (x, z, c = cur) => Math.hypot(height(x + 25, z, c) - height(x - 25, z, c), height(x, z + 25, c) - height(x, z - 25, c)) / 50;
  const onRunway = (x, z) => fields.find(f => {
    if (f.c !== cur) return false; const l = local(f, x, z);
    return Math.abs(l.along) < f.len / 2 && Math.abs(l.across) < f.wid / 2;
  });

  // Upright cylinders the aircraft can fly into: x, z, radius, top height above sea level. And square buildings: x from, x to, z from, z to, top.
  // Each region keeps its own, on its own chart.
  const hit = (x, y, z) => { const g = regions[cur]; return !!g && (g.blocks.some(o => y < o[4] && x > o[0] && x < o[1] && z > o[2] && z < o[3]) || g.obstacles.some(o => y < o[3] && (x - o[0]) ** 2 + (z - o[1]) ** 2 < o[2] ** 2)); };

  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

  return { SIZE, N, CELL, HALF, H, R, fields, regions, charts, lands, dir, latlon, toGlobe, toChart, onFace, faceOf, FINE, land, found: out, tint, farm: farm3, f3, ground, settle, across, carry, spin, north, course, here, place, region, local, fieldDist, height, slope, onRunway, hit, canyons, sights, along, span, noise, fbm, clamp, smooth, rnd,
    get chart() { return cur; }, use(c) { cur = c; } };
})();
if (typeof module !== 'undefined') module.exports = World;
