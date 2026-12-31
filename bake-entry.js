// Flies the shuttle home with the real flight model, along the real curved way in over the round planet, and prints the path for js/entry.js:
// [metres to go, height, true airspeed]. Run it again after changing how the shuttle flies: node bake-entry.js   (node bake-entry.js 20 prints the flight instead)
const F = require('./js/flight.js'), W = require('./js/terrain.js'), E = require('./js/entry.js'), K = require('./js/craft.js').shuttle, { clamp } = F, G = 9.81, R = 200000, dt = 1 / 240;
const lerp = (T, x) => { let i = 0; while (i < T.length - 2 && x > T[i + 1][0]) i++; const [a, b] = [T[i], T[i + 1]]; return a[1] + (b[1] - a[1]) * clamp((x - a[0]) / (b[0] - a[0]), 0, 1); };
const NOSE = [[.9, .15], [1.2, .19], [1.6, .3], [2, .4], [2.4, .46], [2.8, .5], [3.3, .52], [3.8, .53]]; // how far the nose is held up at each Mach number
function level(V) { // the height at which the wings just carry the weight
  let lo = 5000, hi = 80000; for (let i = 0; i < 40; i++) { const h = (lo + hi) / 2, a = F.air(h), al = lerp(NOSE, V / a.sound), cl = K.top * Math.tanh((K.lift[0] + K.lift[1] * al) / K.top), W = G - V * V / (R + h); if (.5 * a.rho * V * V * K.S * cl > K.M * Math.max(W, .3)) lo = h; else hi = h; } return lo;
}
function fly(f, top) {
  W.use(f.c); const o = E.begin(f, top), s = F.create(o.x, o.y, o.z, o.hdg, 1350, 0, 'shuttle'), log = [], ap = E.create(), inp = { x: 0, y: 0, r: 0, steer: 0, brake: 0 }, p = -.096, q = p + .6;
  s.p[1] = f.elev + 62000; s.v = [s.v[0] * Math.cos(p), 1350 * Math.sin(p), s.v[2] * Math.cos(p)]; s.hold = p; s.mach = 4.3; s.q = F.mul([0, Math.sin(-s.line / 2), 0, Math.cos(s.line / 2)], [Math.sin(q / 2), 0, 0, Math.cos(q / 2)]);
  const env = { height: W.height, runway: W.onRunway, hit: W.hit, wind: [0, 0, 0], assist: true }; let mode = 0, was = level(1350), sl = 0, n = 0;
  for (; n < 1500 * 60 && !s.crashed; n++) {
    const V = Math.max(s.tas, 1), path = Math.asin(clamp(s.v[1] / V, -1, 1)), h = s.p[1] - f.elev, D = E.where(s, f).before;
    if (n % 30 === 0) log.push([E.where(s, f).D * Math.sign(D), h, V, n / 60, s.ias * 1.944, s.mach, s.alpha * 57.3, s.vs, s.g]);
    if (s.ground) break; E.step(ap, s, K, inp, 1 / 60, f);
    if (n % 6 === 0) { const l = level(V); sl += ((l - was) / .1 - sl) * .02; was = l; }
    if (mode === 0) { s.hold = clamp((sl + (level(V) - h) / 20) / V, -.42, .02); s.thr = .38; if (s.mach < 1.05 && h < 30000) mode = 1; }
    if (mode === 1) { s.thr = .35; s.hold = clamp(-.38 + (s.ias - 156) * .004, Math.max(-.43, path - .06), -.15); if (h < 480) mode = 2; }
    if (mode === 2) { s.thr = 0; const want = h - K.h > 14 ? -Math.max(.035, (h - 25) / 900) : -.02; s.hold = clamp(want, path - .1, path + .2); if (h < 250) s.gearDown = true; }
    for (let i = 0; i < 4; i++) F.step(s, inp, dt, env);
    const to = W.settle(s.p[0], s.p[2]); if (to !== W.chart) { const t = W.carry(s, W.chart, to); s.line += t; s.hdg += t; W.use(to); }
  }
  return { log, s, miss: E.where(s, f).before };
}
const f = W.fields.find(f => f.id === 'intl'); let top = 320000, run; // find where to begin so that it ends on the runway
for (let i = 0; i < 9; i++) { run = fly(f, top); if (Math.abs(run.miss) < 3) break; top -= run.miss; }
const { log, s, miss } = run;
if (process.argv[2]) { for (let i = 0; i < log.length; i += +process.argv[2]) console.log(log[i].map((v, k) => (k < 3 ? v / 1000 : v).toFixed(2)).join('\t')); console.log(s.crashed, 'touch', s.touch?.vs, 'misses by', miss, 'from', top); }
else { const T = []; let last = -1e9; for (const l of log) { const d = l[0] - miss; if (last === -1e9 || last - d > Math.max(150, d * .035)) { T.push([Math.round(d), Math.round(l[1]), Math.round(l[2])]); last = d; } } console.log(JSON.stringify(T)); }
