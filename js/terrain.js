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
    [-8600, -6900, 1500, 420], [1700, -8600, 1100, 260], [-2400, 7300, 900, 150], [9800, 200, 900, 190]
  ];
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
    let y = m > 0 ? 3 + Math.min(m * 90, 10) + Math.max(h, 0) * smooth(0, .2, m) + fbm(x / 420, z / 420, 4) * 14 * smooth(.05, .3, m) : m * 190 + 3;
    for (const f of fields) {
      const w = 1 - smooth(0, 620, fieldDist(f, x, z));
      if (f.water) y += Math.min(0, -14 - y) * w; else y += (f.elev - y) * w;
    }
    return y;
  }

  const H = new Float32Array((N + 1) * (N + 1));
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) H[j * (N + 1) + i] = raw(i * CELL - HALF, j * CELL - HALF);

  // Exact height of the drawn triangle, so wheels meet the ground you see.
  function height(x, z) {
    const gx = (x + HALF) / CELL, gz = (z + HALF) / CELL;
    if (!(gx >= 0 && gz >= 0 && gx < N && gz < N)) return -100;
    const i = gx | 0, j = gz | 0, a = gx - i, b = gz - j, k = j * (N + 1) + i;
    const p = H[k], q = H[k + 1], r = H[k + N + 1], s = H[k + N + 2];
    return a + b <= 1 ? p + a * (q - p) + b * (r - p) : s + (1 - a) * (r - s) + (1 - b) * (q - s);
  }
  const slope = (x, z) => Math.hypot(height(x + 25, z) - height(x - 25, z), height(x, z + 25) - height(x, z - 25)) / 50;
  const onRunway = (x, z) => fields.find(f => {
    const l = local(f, x, z);
    return Math.abs(l.along) < f.len / 2 && Math.abs(l.across) < f.wid / 2;
  });

  // Upright cylinders the aircraft can fly into: x, z, radius, top height above sea level.
  const obstacles = [];
  const blocks = []; // and square buildings: x from, x to, z from, z to, top
  const hit = (x, y, z) => blocks.some(o => y < o[4] && x > o[0] && x < o[1] && z > o[2] && z < o[3]) || obstacles.some(o => y < o[3] && (x - o[0]) ** 2 + (z - o[1]) ** 2 < o[2] ** 2);

  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

  return { SIZE, N, CELL, HALF, H, fields, local, fieldDist, height, slope, onRunway, obstacles, blocks, hit, noise, fbm, clamp, smooth, rnd };
})();
if (typeof module !== 'undefined') module.exports = World;
