// The autopilot holds a height, a heading (or the way to a waypoint) and an airspeed, by working the same stick and throttle as the pilot.
// Headings are compass headings in radians; heights in metres; speeds are what the airspeed dial shows, in m/s.
const Autopilot = (() => {
  const G = 9.81, FT = .3048, KT = .514444, clamp = (v, a, b) => v < a ? a : v > b ? b : v, wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
  const E = typeof Flight !== 'undefined' ? Flight : require('./flight.js');
  const thinner = s => s.ias / Math.max(s.tas, 1), round = (v, unit) => Math.round(v / unit) * unit;
  const slowest = K => Math.max(K.hand.slow * 1.22, K.vref * .95), quickest = K => (K.dial ? K.dial.amber[0] * KT : 1e3);
  const tops = K => Math.floor(K.ceil * .985 / FT / 100) * 100 * FT;

  function create(s, K) {
    return { alt: clamp(round(s.p[1] + clamp(s.vs, -40, 40) * 4, 100 * FT), 300 * FT, tops(K)), spd: clamp(round(s.ias, 5 * KT), slowest(K), quickest(K)), hdg: null, nav: false, auto: true, // auto: the throttle too
      climb: Math.max(0, Math.asin(clamp(s.vs / Math.max(s.tas, 1), -1, 1))), vc: 0, path: Math.asin(clamp(s.vs / Math.max(s.tas, 1), -1, 1)), last: s.ias, gain: 0, look: 0, high: -1e9, x: 0, over: false, slow: false, wall: false };
  }
  // what: alt, hdg or spd. n: how many steps up or down
  function nudge(ap, K, what, n) {
    if (what === 'alt') { const u = (K.ceil > 15000 ? 1000 : 500) * FT; ap.alt = clamp((n > 0 ? Math.floor(ap.alt / u + .01) : Math.ceil(ap.alt / u - .01)) * u + n * u, u, tops(K)); }
    if (what === 'spd') { const u = 10 * KT; ap.spd = clamp((n > 0 ? Math.floor(ap.spd / u + .01) : Math.ceil(ap.spd / u - .01)) * u + n * u, slowest(K), quickest(K)); ap.auto = true; }
    if (what === 'hdg' && ap.hdg != null) { const u = 5 * Math.PI / 180; ap.hdg = (n > 0 ? Math.floor(ap.hdg / u + .01) : Math.ceil(ap.hdg / u - .01)) * u + n * u; ap.nav = false; }
  }

  // world: height(x, z), north (which way north lies here), goal { hdg, d } to the waypoint or null. Sets inp.x, s.hold and s.thr.
  function step(ap, s, K, inp, dt, world) {
    const V = Math.max(s.tas, 25), Ve = s.ias, path = Math.asin(clamp(s.v[1] / V, -1, 1)), here = s.hdg - world.north;
    ap.gain += (clamp((Ve - ap.last) / dt, -15, 15) - ap.gain) * Math.min(1, dt * 1.5); ap.last = Ve;

    // Which way to turn
    if (ap.hdg == null && Math.abs(s.bank) < .08) ap.hdg = round(here, Math.PI / 180);
    const quick = K.mach && V > 350, most = Math.min(quick ? .8 : .52, K.hand.bank * .92); let bank = 0;
    if (ap.nav && world.goal) {
      const err = wrap(world.goal.hdg - (Math.atan2(s.v[0], -s.v[2]) - world.north)), R = V * V / (G * Math.tan(most));
      // Too close to turn onto: fly on, then come round. A very fast jet needs a turn as wide as a continent, so it slows down first
      const wide = Math.abs(err) > .1 && world.goal.d < 2.3 * R * Math.abs(Math.sin(err)); ap.slow = quick && Math.abs(err) > .12 && (wide || ap.slow);
      ap.hdg = here; if (!wide || ap.slow && Ve > Math.max(slowest(K), 330 * thinner(s)) * 1.2) bank = err; // start turning while still slowing
    } else { ap.slow = false; if (ap.nav) { ap.nav = false; ap.hdg = round(here, Math.PI / 180); } if (ap.hdg != null) bank = wrap(ap.hdg - here); }
    bank = clamp(Math.atan(V * bank / (Math.max(5, V / 28) * G)), -most, most);
    ap.x += clamp(bank / K.hand.bank - ap.x, -dt * .7, dt * .7); inp.x = ap.x;

    // High ground ahead: look along the path and climb in time to pass over it. `wall`: this aircraft can no longer climb that fast
    if ((ap.look -= dt) <= 0) {
      ap.look = .4; ap.high = 0; ap.wall = false; const reach = clamp(V * 150, 6000, 14000), ux = s.v[0] / V, uz = s.v[2] / V, easy = K.jet ? .12 : .04, best = K.jet ? .3 : .11;
      for (let i = 0; i <= 45; i++) for (const w of i ? [0, -.08, .08] : [0]) {
        const d = reach * i / 45, h = Math.max(world.height(s.p[0] + (ux - uz * w) * d, s.p[2] + (uz + ux * w) * d), 0) + 180;
        if (d < V * 60 || h - s.p[1] > (d - V * 20) * easy) ap.high = Math.max(ap.high, h);
        if (!w && d < V * 40 && h - 150 - s.p[1] > d * best) ap.wall = true;
      }
    }
    ap.over = ap.high > ap.alt + 5; const goal = Math.min(Math.max(ap.alt, ap.high), K.ceil * .99), off = goal - s.p[1];

    // The climb: as steep as the engine can hold this speed. If the air is too thin for that speed, settle for a slower one
    const steep = Math.min(K.hand.up * .7, .35), soft = Math.min(Math.abs(off) / (V * 6), Math.sqrt(.3 * G * Math.abs(off)) / V), want = clamp(Math.sign(off) * soft, -Math.min(.16, steep), steep);
    const sky = E.air(s.p[1]), thick = V / Math.max(Ve, 1), top = (K.mach ? K.mach - .12 : .8) * sky.sound / thick, spd = ap.slow ? Math.max(slowest(K), Math.min(ap.spd, 330 * thinner(s))) : Math.min(ap.spd, top), full = want > ap.climb + .004 && off > 25; // top: stay clear of the speed where the air piles up
    const easy = K.jet ? spd : Math.max(slowest(K), Math.min(spd, K.vref * 1.35)); // propeller aircraft climb best well below cruising speed
    if (!ap.vc || want < ap.climb) ap.vc = easy; ap.vc = Math.min(ap.vc, easy);
    const need = ap.auto ? ap.vc : Math.max(slowest(K), Math.min(ap.vc, Ve));
    ap.climb = clamp(ap.climb + dt * (clamp((Ve - need) / need, -.12, .12) * .22 + ap.gain * thick / G * .35 + (s.thr < .9 ? .03 : 0)), Ve < slowest(K) ? -.05 : 0, Math.max(want, 0) + .02);
    if (ap.climb < .005 && want > ap.climb && Ve < need && s.rpm > .95) ap.vc = Math.max(Math.min(easy, K.vref * (K.jet ? 1.35 : 1.15)), ap.vc - dt * .008 * ap.vc);
    const bend = (ap.path < -.2 || s.vs < 0 && s.agl < -s.vs * 12 ? 2 : ap.over ? .7 : .25) * G / V * dt, aim = Math.min(want, want > 0 || Ve < slowest(K) ? ap.climb : want); // gently, a quarter of a g, unless it was handed a dive
    ap.path = clamp(aim, ap.path - bend, ap.path + bend); s.hold = ap.path; inp.y = 0;

    // The throttle: full while the climb wants more than the engine has, otherwise just enough for the speed
    if (ap.auto) {
      const push = E.thrust(K, 1, V, sky) || 1, rate = full ? .35 : clamp((clamp((spd - Ve) * .12, -2.5, 2.5) - ap.gain) * thick * K.M / push * .7, -.35, .35);
      s.thr = clamp(s.thr + rate * dt, 0, 1);
    }
  }
  return { create, step, nudge, FT, KT };
})();
if (typeof module !== 'undefined') module.exports = Autopilot;
