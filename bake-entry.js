// Flies the shuttle home once with the real flight model and prints the path for js/entry.js: [metres to go, height, true airspeed].
// Run it again after changing how the shuttle flies: node bake-entry.js
const F = require('./js/flight.js'), K = require('./js/craft.js').shuttle, { clamp } = F, G = 9.81, R = 200000;
const env = { height: () => 0, runway: () => ({ id: 1 }), hit: () => false, wind: [0, 0, 0], assist: true }, inp = { x: 0, y: 0, r: 0, steer: 0, brake: 0 };
const s = F.create(0, 62000, 0, 0, 1350, 0, 'shuttle'), dt = 1 / 240, log = []; s.v[1] = -130; s.q = F.mul(s.q, [Math.sin(.28), 0, 0, Math.cos(.28)]);
const lerp = (T, x) => { let i = 0; while (i < T.length - 2 && x > T[i + 1][0]) i++; const [a, b] = [T[i], T[i + 1]]; return a[1] + (b[1] - a[1]) * clamp((x - a[0]) / (b[0] - a[0]), 0, 1); };
const NOSE = [[.9, .15], [1.2, .19], [1.6, .3], [2, .4], [2.4, .46], [2.8, .5], [3.3, .52], [3.8, .53]]; // how far the nose is held up at each Mach number
function level(V) { // the height at which the wings just carry the weight
  let lo = 5000, hi = 80000; for (let i = 0; i < 40; i++) { const h = (lo + hi) / 2, a = F.air(h), al = lerp(NOSE, V / a.sound), cl = K.top * Math.tanh((K.lift[0] + K.lift[1] * al) / K.top), W = G - V * V / (R + h); if (.5 * a.rho * V * V * K.S * cl > K.M * Math.max(W, .3)) lo = h; else hi = h; } return lo;
}
let t = 0, mode = 0, td = 0, was = level(1350), sl = 0;
while (t < 1500 && !s.crashed) {
  const V = Math.max(s.tas, 1), path = Math.asin(clamp(s.v[1] / V, -1, 1)), h = s.p[1];
  if (Math.round(t * 240) % 24 === 0) { const l = level(V); sl += ((l - was) / .1 - sl) * .02; was = l; }
  if (mode === 0) { s.hold = clamp((sl + (level(V) - h) / 20) / V, -.42, .02); s.thr = V < 1000 ? .4 : 0; if (s.mach < 1.05 && h < 30000) mode = 1; }
  if (mode === 1) { s.thr = .35; s.hold = clamp(-.38 + (s.ias - 156) * .004, Math.max(-.43, path - .06), -.15); if (h < 480) mode = 2; }
  if (mode === 2) { s.thr = 0; const want = h - K.h > 14 ? -Math.max(.035, (h - 25) / 900) : -.02; s.hold = Math.min(want, 0); s.hold = clamp(want, path - .1, path + .2); if (h < 250) s.gearDown = true; if (s.ground) { td = -s.p[2]; break; } }
  if (Math.round(t * 240) % 120 === 0) log.push([-s.p[2], h, V, t, s.ias * 1.944, s.mach, s.alpha * 57.3, s.vs, s.g]);
  F.step(s, inp, dt, env); t += dt;
}
if (process.argv[2]) { for (let i = 0; i < log.length; i += +process.argv[2]) console.log(log[i].map((v, k) => (k < 3 ? v / 1000 : v).toFixed(2)).join('\t')); console.log(s.crashed, 'touch', s.touch, 'time', t.toFixed(0), 'dist', td / 1000); }
else { const T = []; let last = -1e9; for (const l of log) { const d = td - l[0]; if (last === -1e9 || last - d > Math.max(150, d * .035)) { T.push([Math.round(d), Math.round(l[1]), Math.round(l[2])]); last = d; } } console.log(JSON.stringify(T)); }
