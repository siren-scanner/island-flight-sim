// Dogfight: the computer pilot, guns and damage. No drawing here, so it can be tested on its own.
const Dogfight = (() => {
  const Fl = typeof Flight !== 'undefined' ? Flight : require('./flight.js'), Hangar = typeof Craft !== 'undefined' ? Craft : require('./craft.js');
  const { clamp, rot, mul } = Fl, SHOT = 850, LIFE = 1.15, wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = a => Math.hypot(...a), unit = a => { const l = len(a) || 1; return a.map(v => v / l); };

  // Every manoeuvre stays inside these limits. turn, roll: share of the aircraft's turn and roll it may use. steep: steepest climb or dive (radians).
  // react: seconds before it breaks away. spread: how loosely it shoots (radians).
  // rest: seconds between bursts. dream: how much of the time it flies along without fighting. hurts/takes: damage per hit, given and taken.
  // surge: chance that a long stalemate ends with it slowing to tighten its turn rather than making a mistake.
  // cone: how near the target you must point before your shots are guided to it. wide: the same for the computer. worth: share of the full 1000 points.
  const LEVELS = {
    easy: { about: 'Easy: wide, lazy turns and slow rolls. Rarely climbs or dives.', name: 'Easy', turn: 0.36, roll: 0.3, steep: 0.14, pace: .88, react: 2.6, spread: .03, rest: 3.4, dream: 0.4, hurts: 3, takes: 4.5, surge: 0, wide: 0.09, cone: .14, worth: .4 },
    medium: { about: 'Medium: moderate turns, and it will try to shake you off.', name: 'Medium', turn: 0.58, roll: 0.5, steep: 0.24, pace: .94, react: 1.5, spread: .02, rest: 2.2, dream: 0.25, hurts: 5, takes: 4.2, surge: 0.35, wide: 0.13, cone: .11, worth: .6 },
    hard: { about: 'Hard: tight turns, quick to break away, shoots well.', name: 'Hard', turn: 0.78, roll: 0.75, steep: 0.36, pace: 1, react: .8, spread: .013, rest: 1.4, dream: 0.1, hurts: 7, takes: 3.7, surge: 0.65, wide: 0.17, cone: .085, worth: .8 },
    ace: { about: 'Ace: flies the aircraft to its limits.', name: 'Ace', turn: 0.96, roll: 1, steep: 0.48, pace: 1.05, react: .35, spread: .009, rest: .8, dream: 0.04, hurts: 9, takes: 3.2, surge: 0.9, wide: 0.2, cone: .065, worth: 1 }
  };
  const SIZE = { trainer: 6, biplane: 5, airliner: 13, f22: 9, seaplane: 6, boat: 13, jumbo: 26, superjumbo: 32, sr71: 15, shuttle: 18 };
  const pace = K => Math.min(K.cruise, K.vref * 1.55); // fighting speed: slower than cruise in a jet, so turns stay tight
  const reach = K => clamp(K.cruise * 11, 620, 1100); // useful gun range for this aircraft's speed

  function create(craft, level, at, hdg, rnd = Math.random) {
    const K = Hangar[craft], h = hdg * Math.PI / 180, foe = Fl.create(...at, hdg, pace(K), K.air, craft); foe.gear = K.vGear || K.floats ? 0 : 1;
    return { craft, level, rnd, foe, me: 100, him: 100, t: 0, shots: [], gun: 0, foeGun: 0, burst: 0, rest: 3, line: h, climb: 0, bank: 0, speed: pace(K), quiet: 0, push: 0, clear: 0, out: 1, lift: 0, threat: 0, dodge: 0, side: 1, dream: 0, think: 0, fell: 0, fired: 0, hits: 0 };
  }

  // Direction to shoot from a so that the round meets b, allowing for both aircraft moving
  function lead(a, b) {
    let d = sub(b.p, a.p), t = len(d) / SHOT, u; const dv = sub(b.v, a.v);
    for (let i = 0; i < 3; i++) { u = [d[0] + dv[0] * t, d[1] + dv[1] * t, d[2] + dv[2] * t]; t = len(u) / SHOT; }
    return { dir: unit(u), t, d: len(d) };
  }
  const nose = s => rot(s.q, [0, 0, -1]);

  function shoot(F, from, dir, spread, mine) {
    const r = () => (F.rnd() + F.rnd() - 1) * spread, u = unit([dir[0] + r(), dir[1] + r(), dir[2] + r()]), n = nose(from), w = Hangar[F.craft].cam * .3;
    F.shots.push({ p: from.p.map((v, i) => v + n[i] * w), v: u.map((x, i) => x * SHOT + from.v[i]), u, life: LIFE, mine });
    if (F.shots.length > 90) F.shots.shift();
  }

  function fly(F, s, dt, env) { // the computer pilot
    const K = Hangar[F.craft], L = LEVELS[F.level], f = F.foe, to = sub(s.p, f.p), d = len(to), R = reach(K), n = nose(s), me = nose(f), P = pace(K);
    // Is the player behind and pointing at us?
    const back = to.map(v => -v / d), chased = d < R * 1.15 && dot(n, back) > .93 && dot(me, back) > .2;
    F.threat = chased ? F.threat + dt : Math.max(0, F.threat - dt * 2);
    if (F.threat > L.react && F.dodge <= 0 && !(F.push > 0)) { F.dodge = 2.5 + F.rnd() * 2.5; F.side = F.rnd() < .7 ? Math.sign(wrap(Math.atan2(to[0], -to[2]) - F.line)) || 1 : (F.rnd() < .5 ? -1 : 1); F.up = (F.rnd() - .45) * .5; F.threat = 0; }
    if ((F.think -= dt) < 0) { F.think = 4 + F.rnd() * 3; F.dream = F.rnd() < L.dream ? 1 : 0; F.err = [(F.rnd() - .5) * L.spread * 5, (F.rnd() - .5) * L.spread * 5]; }
    const aim = lead(f, s).dir; let wantLine = Math.atan2(aim[0], -aim[2]) + F.err[0], wantClimb = Math.asin(clamp(aim[1], -1, 1)) + F.err[1], cap = L.turn;
    // Nobody has had a shot for a while: somebody has to give
    if ((F.quiet += dt) > 13) { F.quiet = 0; if (F.rnd() < L.surge) { F.push = 10; F.dodge = 0; } else { F.dream = 1; F.think = 6; } }
    if ((F.dodge -= dt) > 0) { wantLine = F.line + F.side * 1.6; wantClimb = F.up; }
    else if (F.dream) { wantLine = F.line + .25 * Math.sin(F.t * .5); wantClimb = 0; }
    // Too close: pick one way out and stick to it, rather than twitching from side to side
    if ((F.clear -= dt) <= 0 && d < P * 2 && dot(sub(s.v, f.v), to) < 0) { const across = to[0] * Math.cos(F.line) + to[2] * Math.sin(F.line); F.clear = 1.4; F.out = -(Math.sign(across) || 1); F.lift = f.p[1] > s.p[1] ? .3 : -.2; }
    if (F.clear > 0) { wantLine = F.line + F.out * .9; wantClimb = F.lift; }
    wantClimb = clamp(wantClimb, -L.steep, L.steep);
    // Stay clear of the ground and out of the thin air
    let floor = -1e9; for (const q of [0, 2, 5, 9]) floor = Math.max(floor, env.height(f.p[0] + f.v[0] * q, f.p[2] + f.v[2] * q)); floor = Math.max(floor, 0) + 130 + P;
    if (f.p[1] < floor + 260 && F.him > 0) wantClimb = Math.max(wantClimb, -.05); if (f.p[1] < floor + 120) wantClimb = Math.max(wantClimb, clamp((floor - f.p[1]) / 120 + .02, -.1, .5)); if (f.p[1] > 2600) wantClimb = Math.min(wantClimb, 0);

    const V = F.speed, bmax = Math.atan(Math.tan(K.foeBank || K.hand.bank) * cap), wantBank = clamp(wrap(wantLine - F.line) * 2.6, -bmax, bmax);
    F.bank += clamp((wantBank - F.bank) * 3, -K.hand.p * L.roll, K.hand.p * L.roll) * dt;
    F.line = wrap(F.line + 9.81 * Math.tan(F.bank) / V * dt);
    const pull = 12 * cap / V, was = F.climb; F.climb += clamp((clamp(wantClimb, -.5, .45) - F.climb) * 1.6, -pull, pull) * dt;
    const wantV = P * L.pace * ((F.push -= dt) > 0 ? .74 : 1) * (d > R * 1.6 ? 1.15 : d < R * .35 ? .86 : 1) - F.climb * P * .25; F.speed += clamp(wantV - V, -K.cruise * .06, K.cruise * .05) * dt;
    const c = Math.cos(F.climb); f.v = [Math.sin(F.line) * c * F.speed, Math.sin(F.climb) * F.speed, -Math.cos(F.line) * c * F.speed]; f.p = f.p.map((v, i) => v + f.v[i] * dt);
    pose(F, F.climb + .03 + Math.abs(F.bank) * .05); f.ctl.x += (clamp((wantBank - F.bank) * 1.5, -1, 1) - f.ctl.x) * Math.min(1, dt * 8); f.ctl.y = clamp((F.climb - was) / dt / pull, -1, 1) * .4; f.rpm = clamp(K.air + (wantV > V ? .3 : 0), 0, 1); f.ias = F.speed;

    // Guns: short bursts when the sums work out
    const g = lead(f, s), on = g.d < R * .95 && dot(nose(f), g.dir) > Math.cos(L.wide) && F.dodge <= 0 && !F.dream;
    F.rest -= dt; F.foeGun -= dt;
    if (F.burst > 0) { F.burst -= dt; if (F.foeGun <= 0 && on) { F.foeGun = .1; shoot(F, f, g.dir, L.spread, false); return true; } if (F.burst <= 0) F.rest = L.rest * (.7 + F.rnd() * .6); }
    else if (on && F.rest <= 0) F.burst = .9;
    if (on) F.quiet = 0;
  }
  function pose(F, pitch) { // heading, then pitch, then roll
    const h = -F.line / 2, p = pitch / 2, b = -F.bank / 2;
    F.foe.q = mul(mul([0, Math.sin(h), 0, Math.cos(h)], [Math.sin(p), 0, 0, Math.cos(p)]), [0, 0, Math.sin(b), Math.cos(b)]); F.foe.hdg = F.line; F.foe.bank = F.bank; F.foe.pitch = pitch;
  }

  // One frame. fire: is the trigger held. Returns what happened, for sound and smoke.
  function step(F, s, fire, dt, env) {
    const ev = { shot: false, foeShot: false, hit: null, hurt: null, won: false, lost: null }, K = Hangar[F.craft], L = LEVELS[F.level], f = F.foe; F.t += dt;
    if (F.him > 0) { ev.foeShot = !!fly(F, s, dt, env); }
    else { F.fell += dt; F.bank += dt * 2.2; F.climb = Math.max(F.climb - dt * .35, -1.1); f.v = [Math.sin(F.line) * Math.cos(F.climb) * F.speed, Math.sin(F.climb) * F.speed, -Math.cos(F.line) * Math.cos(F.climb) * F.speed]; f.p = f.p.map((v, i) => v + f.v[i] * dt); pose(F, F.climb); if (f.p[1] < Math.max(env.height(f.p[0], f.p[2]), 0)) f.crashed = 'ground'; }
    F.gun -= dt; F.guide = false;
    if (F.him > 0 && !s.crashed) {
      const g = lead(s, f), n = nose(s); F.guide = g.d < SHOT * LIFE && dot(n, g.dir) > Math.cos(L.cone); F.range = g.d;
      if (F.guide && g.d < reach(K)) F.quiet = 0;
      if (fire && F.gun <= 0) { F.gun = .085; F.fired++; shoot(F, s, F.guide ? g.dir : n, F.guide ? .006 : .004, true); ev.shot = true; }
      if (g.d < SIZE[F.craft] * 1.2) { ev.lost = 'collide'; F.me = F.him = 0; f.crashed = 'collide'; }
    }
    const size = SIZE[F.craft];
    F.shots = F.shots.filter(b => {
      const tgt = b.mine ? f : s, rel = sub(b.p, tgt.p), rv = sub(b.v, tgt.v), t = clamp(-dot(rel, rv) / dot(rv, rv), 0, dt), miss = Math.hypot(...rel.map((x, i) => x + rv[i] * t));
      b.p = b.p.map((v, i) => v + b.v[i] * dt); b.life -= dt;
      if (miss < size && (b.mine ? F.him > 0 : F.me > 0 && F.him > 0)) {
        const soft = dot(nose(tgt), b.u) < -.5 ? .3 : 1; // shots from the front do little, so getting behind is what counts
        if (b.mine) { F.hits++; F.him = Math.max(0, F.him - L.takes * soft); ev.hit = tgt.p; if (F.him < .5) { F.him = 0; ev.won = true; F.time = F.t; } } else { F.me = Math.max(0, F.me - L.hurts * soft); ev.hurt = tgt.p; if (F.me < .5) ev.lost = 'shot'; }
        return false;
      }
      return b.life > 0;
    });
    return ev;
  }
  // Where the fight starts: behind an easy opponent, side by side with the rest
  function setup(craft, level, x, z, ground, rnd) {
    const v = pace(Hangar[craft]), y = ground + 550 + v * 2, easy = level === 'easy';
    return { me: [x, y, z], F: create(craft, level, easy ? [x + v * 2, y + 20, z - v * 17] : [x + v * 11, y + 40, z - v * 2], 0, rnd) };
  }
  const points = F => Math.round(LEVELS[F.level].worth * (500 + F.me * 3 + 200 * Math.exp(-F.time / 80)));
  return { LEVELS, create, step, lead, nose, points, reach, pace, setup, SHOT, SIZE };
})();
if (typeof module !== 'undefined') module.exports = Dogfight;
